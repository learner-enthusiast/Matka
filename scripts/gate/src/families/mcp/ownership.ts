import fc from "fast-check";
import { check, same, type Family } from "../../family.ts";
import {
  device,
  failure,
  nothing,
  world,
  type Access,
  type Device,
} from "./world.ts";

const SESSIONS = 9;
const grant = fc.record({
  all: fc.constantFrom(false, false, false, false, true),
  /** For each machine: not assigned, what is there, or later ones as well. */
  machines: fc.array(fc.constantFrom("no", "no", "now", "later"), {
    ...{ minLength: 2, maxLength: 2 },
  }),
  sessions: fc.uniqueArray(fc.nat({ max: SESSIONS - 1 }), { maxLength: 4 }),
});
const reading = fc.record({
  kind: fc.constant("reading"),
  grant,
  /** The access is replaced by this one, with a new session in between. */
  then: fc.option(grant, { nil: undefined }),
  target: fc.nat({ max: SESSIONS + 3 }),
  limit: fc.integer({ min: 1, max: 100 }),
});
const writing = fc.record({
  kind: fc.constant("writing"),
  grant,
  tool: fc.constantFrom(
    ...["approve_input", "deny_input", "escalate_to_human", "send_message"],
    ...["receive_messages", "reply_to_input", "send_prompt", "run_command"],
  ),
  target: fc.nat({ max: SESSIONS + 3 }),
  /** The question of one session, named together with another session. */
  mismatch: fc.boolean(),
});
const assigning = fc.record({
  kind: fc.constant("assigning"),
  what: fc.constantFrom("device", "session", "both", "unknown", "connection"),
  mixed: fc.boolean(),
  change: fc.boolean(),
  all: fc.boolean(),
  own: fc.nat({ max: SESSIONS - 1 }),
});
type Grant = {
  all: boolean;
  machines: string[];
  sessions: number[];
};
type Run = {
  id: string;
  /** Position of its machine, or -1 for another person's. */
  machine: number;
  input: string;
  /** Order in which things happened, by which later runs are told apart. */
  born: number;
};
const UNKNOWN = "6b0c4a52-7a5d-4b0e-9c62-000000000001";

export const mcpOwnership: Family = {
  id: "mcp-ownership",
  title: "What a connection reaches, compared with the dashboard",
  minimum: 2_500,
  environment:
    "The official MCP client over real HTTP, the dashboard's own client, the shared services and PostgreSQL. Two people, three machines. The identity provider is a stand-in.",
  database: true,
  async open() {
    const the = await world();
    const { harness } = the;
    const stranger = await device(harness, "stranger");
    await stranger.remote(true);
    const foreign: Run[] = [];
    for (let n = 0; n < 2; n++) {
      const { id, runId } = await stranger.ask({ ttlSeconds: 3_600 });
      foreign.push({ id: runId, machine: -1, input: id, born: 0 });
    }
    await harness.human("stranger").messages.setConsent.mutate({
      ...{ sessionId: foreign[0]?.id ?? "", enabled: true },
    });
    let clock = 0;
    const prepared = new Map<string, Run[]>();
    const add = async (machines: Device[], n: number): Promise<Run> => {
      const { id, runId } = await (machines[n] ?? stranger).ask({
        ttlSeconds: 3_600,
      });
      return { id: runId, machine: n, input: id, born: ++clock };
    };
    const place = async () => {
      const { owner, machines } = the.person();
      let runs = prepared.get(owner);
      if (!runs) {
        runs = [];
        for (let n = 0; n < SESSIONS; n++)
          runs.push(await add(machines, n % 2));
        prepared.set(owner, runs);
      }
      return { owner, machines, runs, api: harness.human(owner) };
    };
    const accessOf = (
      { all, machines: levels, sessions }: Grant,
      machines: Device[],
      runs: Run[],
    ): Access => ({
      allDevices: all,
      devices: machines.flatMap(({ deviceId }, n) =>
        ["now", "later"].includes(levels[n] ?? "")
          ? [{ deviceId, futureRuns: levels[n] === "later" }]
          : [],
      ),
      sessionIds: sessions.flatMap((n) => runs[n]?.id ?? []),
    });
    /** The rule in its plainest form. `since` is when it was assigned. */
    const reaches = (
      { all, machines: levels, sessions }: Grant,
      run: Run,
      runs: Run[],
      since: (machine: number) => number,
    ) =>
      run.machine >= 0 &&
      (all ||
        sessions.some((n) => runs[n]?.id === run.id) ||
        levels[run.machine] === "later" ||
        (levels[run.machine] === "now" && run.born <= since(run.machine)));
    const at = (index: number, runs: Run[]): Run =>
      runs[index] ??
      foreign[index - SESSIONS] ?? {
        ...{ id: UNKNOWN, input: UNKNOWN, machine: -1, born: 0 },
      };
    type Items<T = { id: string }> = { items: T[]; nextCursor?: string | null };

    const oracles: Record<string, (input: never) => Promise<void>> = {
      async reading({
        grant: first,
        then,
        target,
        limit,
      }: {
        grant: Grant;
        then?: Grant;
        target: number;
        limit: number;
      }) {
        const { owner, machines, runs, api } = await place();
        const base = runs.slice(0, SESSIONS);
        const agent = await the.agent(owner, {
          access: accessOf(first, machines, base),
        });
        const born = ++clock;
        const verify = async (now: Grant, since: (n: number) => number) => {
          const visible = runs.filter((run) => reaches(now, run, base, since));
          const ids = visible.map(({ id }) => id).sort();
          const all: string[] = [];
          let cursor: string | null | undefined;
          do {
            const { data } = await agent.call<Items>("list_sessions", {
              ...{ limit, ...(cursor ? { cursor } : {}) },
            });
            all.push(...(data?.items.map(({ id }) => id) ?? []));
            cursor = data?.nextCursor;
          } while (cursor);
          same([...all].sort(), ids, "Sessions");
          const inputs = await agent.call<Items>("list_pending_inputs", {
            limit: 100,
          });
          same(
            inputs.data?.items.map(({ id }) => id).sort(),
            visible.map(({ input }) => input).sort(),
            "Questions",
          );
          const seen = machines
            .filter(
              (_, n) =>
                now.all ||
                now.machines[n] !== "no" ||
                now.sessions.some((s) => base[s]?.machine === n),
            )
            .map(({ deviceId }) => deviceId);
          const devices = await agent.call<Items>("list_devices");
          same(
            devices.data?.items.map(({ id }) => id).sort(),
            [...seen].sort(),
            "Machines",
          );
          const run = at(target, runs);
          const expected = visible.includes(run) ? undefined : "NOT_FOUND";
          const sessionId = run.id;
          const direct = {
            get_session: { sessionId },
            get_session_summary: { sessionId },
            list_session_events: { sessionId },
            get_session_log: { sessionId },
            list_subagents: { sessionId },
            get_session_controls: { sessionId },
            list_messages: { sessionId },
            get_pending_input: { inputId: run.input },
            get_device: {
              deviceId: machines[run.machine]?.deviceId ?? stranger.deviceId,
            },
          };
          for (const [tool, input] of Object.entries(direct)) {
            const { data, error } = await agent.call(tool, input);
            const mayFind =
              tool === "get_device"
                ? run.machine >= 0 &&
                  seen.includes(machines[run.machine]?.deviceId ?? "")
                : !expected;
            same(error, mayFind ? undefined : "NOT_FOUND", tool);
            if (!mayFind) continue;
            // The same facts as the dashboard, from the same service.
            if (tool === "get_session")
              same(data, await api.sessions.get.query({ sessionId }), tool);
            if (tool === "list_session_events")
              same(data, await api.sessions.events.query({ sessionId }), tool);
            if (tool === "get_pending_input")
              same(
                { ...data, now: "" },
                {
                  ...(await api.interventions.get.query({ id: run.input })),
                  now: "",
                },
                tool,
              );
          }
          const filtered = await agent.call<Items>("list_pending_inputs", {
            sessionId,
          });
          same(
            filtered.data?.items.map(({ id }) => id) ?? [],
            expected ? [] : [run.input],
            "Questions of one session",
          );
        };
        await verify(first, () => born);
        if (!then) return;
        // One more session starts, and then the owner thinks again.
        if (runs.length < SESSIONS + 6) {
          runs.push(await add(machines, target % 2));
          await verify(first, () => born);
        }
        await api.connections.update.mutate({
          connectionId: agent.connection.id,
          scopes: agent.connection.scopes,
          access: accessOf(then, machines, base),
        });
        const changed = ++clock;
        // An assignment that stays keeps its time.
        await verify(then, (n) =>
          first.machines[n] === then.machines[n] ? born : changed,
        );
      },

      async writing({
        grant: own,
        tool,
        target,
        mismatch,
      }: {
        grant: Grant;
        tool: string;
        target: number;
        mismatch: boolean;
      }) {
        const { owner, machines, runs, api } = await place();
        const base = runs.slice(0, SESSIONS);
        const agent = await the.agent(owner, {
          access: accessOf(own, machines, base),
        });
        const born = ++clock;
        const run = at(target, runs);
        const visible = reaches(own, run, base, () => born);
        const other = runs.find(({ id }) => id !== run.id);
        const usesInput = /_input$|^esc|^send_prompt$|^run_/u.test(tool);
        const wrong = usesInput && mismatch;
        const input = {
          sessionId: wrong ? (other?.id ?? UNKNOWN) : run.id,
          ...(usesInput ? { inputId: run.input } : {}),
          ...(tool === "reply_to_input" ? { answers: ["x"] } : {}),
          ...(tool === "send_prompt" ? { text: "approve" } : {}),
          ...(tool === "run_command" ? { command: "compact" } : {}),
          ...(tool === "send_message"
            ? { text: "hello", idempotencyKey: "k" }
            : {}),
        };
        const { error, data } = await agent.call(tool, input);
        const found = visible && !wrong;
        const expected = !found
          ? "NOT_FOUND"
          : tool === "send_message"
            ? // Nobody allowed messages for these sessions.
              "CONFLICT"
            : ["reply_to_input", "send_prompt", "run_command"].includes(tool)
              ? // They ask for permission, which text or a command cannot give.
                "VALIDATION_ERROR"
              : undefined;
        same(error, expected, tool);
        if (tool === "receive_messages" && found)
          same(data, { messages: [], more: false }, "Messages");
        // What the target looks like afterwards, asked by its real owner.
        if (run.id !== UNKNOWN) {
          const theirs = run.machine < 0 ? harness.human("stranger") : api;
          const { state, escalated } = await theirs.interventions.get.query({
            id: run.input,
          });
          const answered =
            found && (tool === "approve_input" || tool === "deny_input");
          same(state, answered ? "submitted" : "waiting", "The question");
          if (tool === "escalate_to_human" && found)
            same(escalated, true, "The mark");
          if (run.machine < 0) same(escalated, undefined, "A foreign mark");
          if (answered) {
            // Another one in its place, so that all stay open.
            const index = runs.indexOf(run);
            const again = await machines[run.machine]?.ask({
              ...{ runId: run.id, ttlSeconds: 3_600 },
            });
            if (again && index >= 0) run.input = again.id;
          }
        }
        // Refusals are recorded without naming what the caller must not know.
        const { items } = await api.connections.audit.query({ limit: 1 });
        const [last] = items;
        if (tool !== "receive_messages" || !found) {
          same(last?.connection.id, agent.connection.id, "Who is recorded");
          if (error)
            same(
              [last?.outcome, last?.sessionId, last?.interventionId],
              [error.toLowerCase(), null, null],
              "A refusal in the record",
            );
        }
      },

      async assigning({
        what,
        mixed,
        change,
        all,
        own,
      }: {
        what: string;
        mixed: boolean;
        change: boolean;
        all: boolean;
        own: number;
      }) {
        const { owner, machines, runs, api } = await place();
        const mine = runs[own];
        const access: Access = {
          allDevices: all,
          devices: [
            ...(mixed && machines[0]
              ? [{ deviceId: machines[0].deviceId, futureRuns: true }]
              : []),
            ...(["device", "both"].includes(what)
              ? [{ deviceId: stranger.deviceId, futureRuns: true }]
              : []),
          ],
          sessionIds: [
            ...(mixed && mine ? [mine.id] : []),
            ...(["session", "both"].includes(what)
              ? [foreign[0]?.id ?? ""]
              : []),
            ...(what === "unknown" ? [UNKNOWN] : []),
          ],
        };
        const before = harness.oauth.applications.size;
        const list = async () =>
          (await api.connections.list.query()).items.filter(
            ({ state }) => state === "active",
          );
        const existing = change
          ? await the.create(what === "connection" ? "stranger" : owner, {
              access: nothing,
            })
          : undefined;
        const count = (await list()).length;
        const code = await failure(
          existing
            ? api.connections.update.mutate({
                connectionId: existing.id,
                ...{ scopes: existing.scopes, access },
              })
            : the.create(owner, { access }),
        );
        const refused = what !== "connection" || change;
        same(code, refused ? "NOT_FOUND" : undefined, "Assigning");
        const now = await list();
        same(now.length, count + (refused ? 0 : 1), "Connections");
        if (existing && what !== "connection")
          same(
            now.find(({ id }) => id === existing.id)?.access,
            nothing,
            "The access is unchanged",
          );
        if (refused && !change)
          same(
            harness.oauth.applications.size,
            before,
            "Clients left at the provider",
          );
        if (existing && what === "connection") {
          same(
            await failure(
              api.connections.revoke.mutate({ connectionId: existing.id }),
            ),
            "NOT_FOUND",
            "Revoking a foreign one",
          );
          const theirs = harness.human("stranger");
          const { items } = await theirs.connections.list.query();
          check(
            items.some(
              ({ id, state }) => id === existing.id && state === "active",
            ),
            "It stopped working",
          );
          await theirs.connections.revoke.mutate({ connectionId: existing.id });
        }
      },
    };
    return {
      scenarios: fc.oneof(
        { weight: 5, arbitrary: reading },
        { weight: 4, arbitrary: writing },
        { weight: 1, arbitrary: assigning },
      ),
      async run(scenario) {
        const { owner } = await the.advance(2, 15);
        await oracles[scenario.kind]?.(scenario as never);
        await the.tidy(owner);
      },
      close: () => the.close(),
    };
  },
};
