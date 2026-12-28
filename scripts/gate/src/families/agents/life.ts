import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AgentKind } from "@matka/protocol";
import fc from "fast-check";
import { check, same, type Family } from "../../family.ts";
import { agents, command, hookOf, say, terminalOf, title } from "./speech.ts";

// The compiled CLI, exactly as it is installed.
const dist = (path: string) =>
  new URL(`../../../../../apps/cli/dist/${path}`, import.meta.url).href;
const { handleHook } = (await import(
  dist("local/hook.js")
)) as typeof import("../../../../../apps/cli/src/local/hook.ts");
const { startDaemon } = (await import(
  dist("local/daemon.js")
)) as typeof import("../../../../../apps/cli/src/local/daemon.ts");
const { createDaemonClient } = (await import(
  dist("local/client.js")
)) as typeof import("../../../../../apps/cli/src/local/client.ts");
const { Runs } = (await import(
  dist("runtime/runs.js")
)) as typeof import("../../../../../apps/cli/src/runtime/runs.ts");

/** Every agent uses the same two, so only the agent tells them apart. */
const ids = [
  "00000000-0000-4000-8000-00000000000a",
  "00000000-0000-4000-8000-00000000000b",
] as const;
/** Higher than any process can have. */
const GONE = 2 ** 30;
const some = <T extends string>(...values: T[]) => fc.constantFrom(...values);
const who = { agent: fc.nat({ max: 2 }), id: fc.nat({ max: 1 }) };
const moment = some(
  ...["start", "start", "resume", "clear", "prompt", "prompt", "prompt"],
  ...["tool", "tool", "tooled", "failed", "asked", "done", "done", "end"],
  // Only Antigravity shows this one.
  "allowed",
);
const step = fc.oneof(
  {
    weight: 12,
    arbitrary: fc.record({
      ...{ do: some("say"), ...who, moment },
      /** The run that started its terminal, if Matka did. */
      run: fc.option(fc.nat({ max: 2 }), { freq: 2 }),
    }),
  },
  {
    weight: 3,
    arbitrary: fc.record({
      ...{ do: some("command"), ...who },
      action: some("start", "start", "stop", "status"),
    }),
  },
  { weight: 1, arbitrary: fc.record({ do: some("again") }) },
  {
    weight: 2,
    arbitrary: fc.record({ do: some("track", "untrack", "remote"), ...who }),
  },
  { weight: 1, arbitrary: fc.record({ do: some("leave"), ...who }) },
);
const scenario = fc.record({
  kind: some("sessions side by side"),
  agents: fc.uniqueArray(fc.nat({ max: agents.length - 1 }), {
    ...{ minLength: 3, maxLength: 3 },
  }),
  steps: fc.array(step, { minLength: 6, maxLength: 28 }),
});
type Of<T> = T extends fc.Arbitrary<infer U> ? U : never;

type Model = {
  status: string;
  tracked: boolean;
  /** What was kept while it was tracked, until somebody stops that. */
  events: string[] | undefined;
  /** The same of before it was opened again, until somebody goes on with it. */
  past: string[] | undefined;
};
const goOn = (one: Model) => {
  one.tracked = true;
  one.events ??= one.past ?? [];
  one.past = undefined;
};
const forget = { tracked: false, events: undefined, past: undefined };
const typeOf: Record<string, string> = {
  ...{ start: "session.started", resume: "session.started" },
  ...{ clear: "session.started", prompt: "prompt.submitted" },
  ...{ tool: "tool.started", tooled: "tool.finished" },
  ...{ failed: "tool.finished", asked: "permission.requested" },
  ...{ done: "turn.completed", end: "session.ended" },
};
const statusOf: Record<string, string> = {
  ...{ start: "idle", resume: "idle", clear: "idle", prompt: "working" },
  ...{ tool: "working" },
  ...{ asked: "waiting_for_input", done: "idle", end: "ended" },
};

async function run({ agents: chosen, steps }: Of<typeof scenario>) {
  const home = mkdtempSync(join(tmpdir(), "matka-life-"));
  const daemon = await startDaemon({ home, idleMs: 5_000, link: false });
  const runs = new Runs(home);
  const client = createDaemonClient(home);
  const names = chosen.map((index) => agents[index] ?? "codex");
  try {
    const started = names.map((agent) => {
      const { id } = runs.create(agent);
      runs.running(id);
      return {
        id,
        agent,
        session: undefined as string | undefined,
        open: false,
      };
    });
    const model = new Map<string, Model>();
    let calls = 0;
    let last:
      | { agent: AgentKind; event: string; payload: object; id: string }
      | undefined;
    const send = async (
      agent: AgentKind,
      event: string,
      payload: object,
      managedRun?: string,
      pid = process.pid,
    ) => {
      const output = await handleHook(
        ...([agent, event] as const),
        (async function* () {
          yield await Promise.resolve(Buffer.from(JSON.stringify(payload)));
        })(),
        client,
        {
          ...{ home, managedRun, env: { ...terminalOf[agent] } },
          findAgent: () => Promise.resolve(pid),
        },
      );
      return output?.text;
    };
    const failure = (action: Promise<unknown>) =>
      action.then(
        () => "done",
        (error: unknown) => (error as { code: string }).code,
      );
    const begin = (key: string, before?: Model) => {
      const one: Model = {
        ...forget,
        status: "unknown",
        past: before?.events ?? before?.past,
      };
      model.set(key, one);
      return one;
    };
    /** Sessions whose prompt may have overtaken the report of their start. */
    const prompted = new Set<string>();
    /** The documented rules, for one report of one session. */
    const expect = (
      agent: AgentKind,
      id: string,
      moment: string,
      claim: (typeof started)[number] | undefined,
    ) => {
      const key = `${agent} ${id}`;
      let one = model.get(key);
      const starts = ["start", "resume", "clear"].includes(moment);
      // These two report the start and the first prompt in any order.
      if (["copilot", "antigravity"].includes(agent)) {
        if (starts && prompted.delete(key)) return;
        if (moment === "end") prompted.delete(key);
        if (moment === "prompt") {
          prompted.delete(key);
          if (claim?.agent === agent && !claim.session)
            expect(agent, id, "start", claim);
          prompted.add(key);
          one = model.get(key);
        }
      }
      // Cursor's subagents are not marked, so only these two open a session.
      if (!one && agent === "cursor" && !starts && moment !== "prompt") return;
      const reopened =
        ["resume", "clear"].includes(moment) ||
        (one?.status === "ended" && moment !== "end");
      if (!one || reopened) one = begin(key, one);
      if (one.status === "ended") return;
      // A tool that ends late does not begin the turn again.
      const isLate = !["waiting_for_input", "unknown"].includes(one.status);
      if (!["tooled", "failed"].includes(moment))
        one.status = statusOf[moment] ?? "";
      else if (!isLate) one.status = "working";
      if (one.tracked) one.events?.push(typeOf[moment] ?? "");
      if (one.status === "ended") one.tracked = false;

      // A session belongs to the run in whose terminal it began.
      const shared = agent === "codex";
      const own = shared
        ? started.find(
            (run) => run.agent === agent && run.open && run.session === id,
          )
        : undefined;
      const run = own ?? claim;
      if (run?.agent !== agent) return;
      if (run.session === id && (run.open || !starts)) {
        if (moment === "end") run.open = false;
        return;
      }
      // Only Codex and Antigravity do not say that another one took its place.
      const replaces =
        ["codex", "antigravity"].includes(agent) &&
        ["resume", "clear"].includes(moment);
      if (!starts || (run.open && !replaces)) return;
      const before = run.open
        ? model.get(`${agent} ${String(run.session)}`)
        : undefined;
      Object.assign(run, { session: id, open: true });
      if (before && before.status !== "ended") {
        if (before.tracked) before.events?.push("session.ended");
        Object.assign(before, { status: "ended", tracked: false });
      }
      goOn(one);
    };
    const compare = async (what: string) => {
      const { sessions } = await client.request("sessions", {});
      same(
        sessions
          .map(({ agent, sessionId, status, tracking }) => [
            ...[`${agent} ${sessionId}`, status, tracking?.active ?? false],
          ])
          .sort(),
        [...model]
          .map(([key, { status, tracked }]) => [key, status, tracked])
          .sort(),
        what,
      );
    };

    for (const [index, action] of steps.entries()) {
      // A later moment, also for a clock that only counts milliseconds.
      await new Promise((done) => setTimeout(done, 2));
      const what = `Step ${String(index + 1)}, ${JSON.stringify(action)}`;
      if (action.do === "again") {
        // Delivered twice, which only a tool call can show.
        if (!last) continue;
        await send(last.agent, last.event, last.payload);
        // Gemini has no ID for a call, so there it is another one.
        if (last.agent === "gemini")
          expect(last.agent, last.id, "tool", undefined);
        await compare(what);
        continue;
      }
      if (!("agent" in action)) continue;
      const agent = names[action.agent] ?? "codex";
      const id = ids[action.id] ?? ids[0];
      const key = `${agent} ${id}`;
      const selector = { agent, id };
      if (action.do === "say" && "moment" in action) {
        const { moment } = action;
        if (
          agent === "antigravity" &&
          (moment === "asked" || moment === "allowed")
        ) {
          // It shows this again and again, and each change counts once.
          for (let times = 0; times < 2; times += 1) {
            const { event, payload } = title(id, moment);
            same(await send(agent, event, payload), undefined, "Shows nothing");
          }
          const one = model.get(key);
          const isOpen = one?.status === "waiting_for_input";
          if (
            one &&
            one.status !== "ended" &&
            isOpen !== (moment === "asked")
          ) {
            const isAsked = moment === "asked";
            one.status = isAsked ? "waiting_for_input" : "working";
            if (one.tracked)
              one.events?.push(
                isAsked ? "permission.requested" : "permission.answered",
              );
          }
          last = undefined;
          await compare(what);
          continue;
        }
        if (!hookOf[agent][moment]) continue;
        const claim =
          action.run === null ? undefined : started[action.run ?? 0];
        const { event, payload } = say(agent, moment, {
          ...{ session: id, prompt: "work", tool: "Shell" },
          call: `call-${String(++calls)}`,
        });
        same(
          (await send(agent, event, payload, claim?.id)) ?? null,
          null,
          "A hook that only reports says nothing",
        );
        expect(agent, id, moment, claim);
        last =
          moment === "tool" && model.get(key)?.status === "working"
            ? { agent, event, payload, id }
            : undefined;
      } else if (action.do === "command" && "action" in action) {
        last = undefined;
        // Claude Code has its own command for it, which other tests cover.
        if (agent === "claude_code") continue;
        const { event, payload } = say(agent, "prompt", {
          ...{ session: id, prompt: command(action.action) },
        });
        const before = model.get(key);
        const one =
          !before || before.status === "ended" ? begin(key, before) : before;
        const reply = (await send(agent, event, payload)) ?? "";
        if (["copilot", "antigravity"].includes(agent)) prompted.add(key);
        if (action.action === "stop") Object.assign(one, forget);
        if (action.action === "start") goOn(one);
        const expected = {
          start: /(?:now )?tracking /u,
          stop: /stopped tracking|was not tracked/u,
          status: one.tracked ? /tracking / : /is not tracked/u,
        }[action.action];
        check(expected?.test(reply), `${what}: said ${reply}`);
        JSON.parse(reply);
      } else if (action.do === "track" || action.do === "untrack") {
        const one = model.get(key);
        const done = await failure(client.request(action.do, { selector }));
        const isOver = one?.status === "ended" && action.do === "track";
        same(
          done,
          !one ? "not_found" : isOver && !one.tracked ? "not_live" : "done",
          what,
        );
        if (one && done === "done") {
          if (action.do === "track") goOn(one);
          else Object.assign(one, forget);
        }
      } else if (action.do === "remote") {
        const destination = {
          ...{ server: "http://127.0.0.1:9", deviceId: ids[0] },
        };
        const answer = await failure(
          client.request("remote", { selector, destination }),
        );
        if (!model.has(key)) same(answer, "not_found", what);
        else if (!["claude_code", "codex"].includes(agent))
          same(answer, "unavailable", `${what}: nobody could answer it`);
        else check(answer !== "done", `${what}: it is not even shared`);
      } else if (action.do === "leave") {
        // Its program is gone. Only for Antigravity does the hook tell which.
        const one = model.get(key);
        if (agent !== "antigravity" || !one || one.status === "ended") continue;
        const { event, payload } = say(agent, "done", { session: id });
        await send(agent, event, payload, undefined, GONE);
        if (one.tracked) one.events?.push("turn.completed", "session.ended");
        Object.assign(one, { status: "ended", tracked: false });
        prompted.delete(key);
        for (const run of started)
          if (run.agent === agent && run.session === id) run.open = false;
        last = undefined;
      }
      await compare(what);
    }
    for (const [key, { events }] of model) {
      const [agent = "", id = ""] = key.split(" ");
      const selector = { agent: agent as AgentKind, id };
      if (!events) {
        same(
          await failure(client.request("events", { selector, limit: 100 })),
          "not_tracked",
          `Nothing is kept of ${key}`,
        );
        continue;
      }
      const kept = await client.request("events", { selector, limit: 100 });
      same(
        kept.events.map(({ event }) => event.type),
        events,
        `The events of ${key}`,
      );
      same(
        kept.events.map(({ seq }) => seq),
        events.map((_, index) => String(index + 1)),
        "In order, without a gap",
      );
    }
  } finally {
    runs.close();
    await daemon.close();
    rmSync(home, { recursive: true, force: true });
  }
}

export const agentLife: Family = {
  id: "agent-life",
  title: "Sessions of three agents at a time with the same IDs, in one daemon",
  minimum: 4_000,
  environment:
    "Compiled hook handler, daemon, socket and run store. The agents are played by what they really sent.",
  database: false,
  open: () => ({
    scenarios: scenario,
    run: (one) => run(one as never),
    close: () => undefined,
  }),
};
