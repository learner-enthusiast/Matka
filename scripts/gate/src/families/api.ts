import { randomUUID } from "node:crypto";
import { schema, eq } from "@matka/db/testing";
import { paths, type SessionSummary } from "@matka/protocol";
import fc from "fast-check";
import {
  device,
  permission,
} from "../../../../apps/server/test/helpers/device.ts";
import {
  buildHarness,
  disposableDatabase,
} from "../../../../apps/server/test/helpers/harness.ts";
import { check, same, type Family } from "../family.ts";

const CANARY = "canary-7f3a-private";
const actors = [
  "alice",
  "bob",
  "nobody",
  "alice-machine",
  "alice-second-machine",
  "bob-machine",
  "revoked-machine",
  "garbage",
  "none",
] as const;
type Actor = (typeof actors)[number];
const reads = [
  "sessions.get",
  "sessions.events",
  "interventions.get",
  "sessions.list",
  "interventions.list",
  "interventions.audit",
  "devices.list",
] as const;
const writes = ["interventions.decide", "devices.revoke"] as const;
const machine = [
  "events",
  "endRun",
  "register",
  "report",
  "remote",
  "me",
] as const;

const access = fc.record({
  kind: fc.constant("access"),
  actor: fc.constantFrom<Actor>(...actors),
  call: fc.constantFrom(...reads, ...writes, ...machine),
  target: fc.constantFrom("alice", "bob", "unknown"),
  limit: fc.integer({ min: 1, max: 100 }),
  scope: fc.constantFrom("open", "all"),
  scheme: fc.constantFrom(
    "Bearer",
    "Bearer",
    "Bearer",
    "bearer",
    "Basic",
    "Token",
  ),
});
/** Everything a machine may report between its first and last event. */
const reported = [
  ...["startup", "resume", "clear", "compact", "fork"].map((source) => ({
    ...{ type: "session.started", source },
  })),
  { type: "prompt.submitted" },
  { type: "tool.started", category: "shell" },
  { type: "tool.started", category: "agent", subagent: true },
  { type: "tool.finished", category: "edit" },
  { type: "tool.finished", category: "mcp", subagent: true, failed: true },
  { type: "permission.requested", category: "web" },
  ...["subagent.started", "subagent.finished", "turn.completed"].map(
    (type) => ({ type }),
  ),
  ...["turn.failed", "turn.interrupted", "permission.answered"].map((type) => ({
    type,
  })),
];
const ingest = fc.record({
  kind: fc.constant("ingest"),
  /** Each batch: where it starts relative to what is stored, and its size. */
  batches: fc.array(
    fc.record({
      shift: fc.constantFrom(0, 0, 0, -1, -2, 1),
      size: fc.integer({ min: 1, max: 6 }),
      tamper: fc.constantFrom("no", "no", "no", "no", "type", "agent"),
      ends: fc.boolean(),
      twice: fc.boolean(),
    }),
    { minLength: 1, maxLength: 6 },
  ),
  /** What the events say, by position. */
  events: fc.array(fc.nat({ max: reported.length - 1 }), {
    minLength: 1,
    maxLength: 8,
  }),
});
const listing = fc.record({
  kind: fc.constant("listing"),
  limit: fc.integer({ min: 1, max: 30 }),
  status: fc.option(
    fc.uniqueArray(
      fc.constantFrom("working", "waiting_for_input", "idle", "ended"),
      { minLength: 1 },
    ),
    { nil: undefined },
  ),
  agent: fc.option(fc.constantFrom("claude_code", "codex"), { nil: undefined }),
  tracking: fc.constantFrom("active", "all"),
  search: fc.option(
    fc.oneof(
      fc.constantFrom(
        "WORK",
        "station",
        "%",
        "_",
        "\\",
        "'; DROP TABLE sessions; --",
      ),
      fc.string({
        unit: fc.constantFrom(..."0123456789abcdef-"),
        minLength: 1,
        maxLength: 4,
      }),
    ),
    { nil: undefined },
  ),
});
const malformed = fc.record({
  kind: fc.constant("malformed"),
  path: fc.constantFrom(
    paths.events,
    paths.endRun,
    paths.interventions,
    paths.report,
    paths.remote,
    "/trpc/interventions.decide",
    "/trpc/sessions.list",
  ),
  body: fc.oneof(
    fc.json({ maxDepth: 3 }),
    fc.string({ unit: "binary", maxLength: 60 }),
    fc
      .record({
        v: fc.constantFrom(1, 2, "1", null),
        id: fc.oneof(fc.uuid(), fc.string()),
        note: fc.constant(CANARY),
      })
      .map((value) => JSON.stringify(value)),
  ),
  type: fc.constantFrom(
    "application/json",
    "application/json",
    "text/plain",
    "application/x-www-form-urlencoded",
  ),
});
const decide = fc.record({
  kind: fc.constant("decide"),
  allowed: fc.constantFrom("both", "deny"),
  before: fc.constantFrom(
    "nothing",
    "nothing",
    "remote-off",
    "run-ended",
    "closed",
    "expired",
    "revoked",
  ),
  answers: fc.array(
    fc.record({
      action: fc.constantFrom("approve", "deny"),
      by: fc.constantFrom("alice", "alice", "bob"),
      session: fc.constantFrom("right", "right", "right", "other"),
    }),
    { minLength: 1, maxLength: 5 },
  ),
  together: fc.boolean(),
});

const uuids = (id: string) => `6b0c4a52-7a5d-4b0e-9c62-${id.padStart(12, "0")}`;

export const api: Family = {
  id: "api",
  title:
    "Ownership, authentication, ingestion, listing and decisions over HTTP",
  minimum: 2_500,
  environment:
    "The server app over real HTTP with its own PostgreSQL database. Clerk is replaced by a test identity.",
  database: true,
  async open() {
    const { database, cleanup } = await disposableDatabase();
    const harness = buildHarness(database);
    const server = await harness.listen();
    const { origin } = server;
    // Each run of the family owns different people, so nothing is shared.
    const [alice, second, bob, revoked] = await Promise.all(
      ["alice", "alice", "bob", "alice"].map((name) => device(harness, name)),
    );
    if (!alice || !second || !bob || !revoked) throw new Error("No machines");
    await Promise.all([alice, bob].map((one) => one.remote(true)));
    await harness.logout(revoked.token);
    const targets = {
      alice: {
        ...(await alice.ask({ ttlSeconds: 3_600 })),
        deviceId: alice.deviceId,
      },
      bob: {
        ...(await bob.ask({ ttlSeconds: 3_600 })),
        deviceId: bob.deviceId,
      },
      unknown: { id: uuids("1"), runId: uuids("2"), deviceId: uuids("3") },
    };
    const tokens: Record<Actor, string | undefined> = {
      ...{ alice: "human.alice", bob: "human.bob", nobody: "human.nobody" },
      ...{ "alice-machine": alice.token, "alice-second-machine": second.token },
      ...{ "bob-machine": bob.token, "revoked-machine": revoked.token },
      ...{ garbage: "x".repeat(40), none: undefined },
    };
    // Sessions of one person with every state, for lists.
    const lister = await device(harness, "lister");
    const states = [
      "working",
      "idle",
      "waiting_for_input",
      "failed",
      "ended",
    ] as const;
    const listed: string[] = [];
    for (let index = 0; index < 23; index++) {
      const id = randomUUID();
      listed.push(id);
      const status = states[index % states.length] ?? "idle";
      // Some happen at the same moment, so order must not depend on time alone.
      const at = new Date(
        Date.now() - 60_000 * Math.floor(index / 3),
      ).toISOString();
      const result = await lister.call(paths.events, {
        v: 1,
        run: {
          id,
          agent: index % 2 ? "codex" : "claude_code",
          agentSessionId: randomUUID(),
          startedAt: at,
        },
        events: [
          {
            id: randomUUID(),
            seq: "1",
            occurredAt: at,
            status: "idle",
            event: { type: "tracking.started" },
          },
          {
            id: randomUUID(),
            seq: "2",
            occurredAt: at,
            status,
            event: {
              type: status === "ended" ? "session.ended" : "prompt.submitted",
            },
          },
        ],
      });
      same(result.http, 200, "Preparing a list");
      if (index % 4 === 0) await lister.end(id);
    }
    // Pairing is limited for each person, so everyone here pairs only once.
    let people = 0;
    let owner = "pool0";
    let pool = await device(harness, owner);
    await pool.remote(true);
    let used = 0;
    /** Machines have their own rate limits, so they are changed regularly. */
    const worker = async () => {
      if (++used % 25 === 0) {
        owner = `pool${String(++people)}`;
        pool = await device(harness, owner);
        await pool.remote(true);
      }
      return pool;
    };

    const request = async (
      path: string,
      body: string | undefined,
      headers: Record<string, string>,
    ) => {
      const response = await fetch(origin + path, {
        method: body === undefined ? "GET" : "POST",
        headers,
        ...(body === undefined ? {} : { body }),
      });
      return { status: response.status, text: await response.text() };
    };
    const trpc = (
      call: string,
      input: unknown,
      headers: Record<string, string>,
    ) =>
      (writes as readonly string[]).includes(call)
        ? request(`/trpc/${call}`, JSON.stringify(input), {
            ...headers,
            "content-type": "application/json",
          })
        : request(
            `/trpc/${call}?input=${encodeURIComponent(JSON.stringify(input))}`,
            undefined,
            headers,
          );

    const oracles: Record<string, (input: never) => Promise<void>> = {
      async access({
        actor,
        call,
        target,
        limit,
        scope,
        scheme,
      }: Record<"actor" | "call" | "target" | "scope" | "scheme", string> & {
        limit: number;
      }) {
        const token = tokens[actor as Actor];
        const headers: Record<string, string> = token
          ? { authorization: `${scheme} ${token}` }
          : {};
        const { id, runId, deviceId } = targets[target as keyof typeof targets];
        const usable = scheme.toLowerCase() === "bearer";
        const human = usable && ["alice", "bob", "nobody"].includes(actor);
        const live =
          usable &&
          ["alice-machine", "alice-second-machine", "bob-machine"].includes(
            actor,
          );
        const before = await database.db
          .select()
          .from(schema.pendingInputs)
          .where(eq(schema.pendingInputs.id, id));
        if ((machine as readonly string[]).includes(call)) {
          const owns = `${target}-machine` === actor;
          const at = new Date().toISOString();
          const bodies: Record<string, [string, object | undefined, number]> = {
            me: [paths.me, undefined, 200],
            // Turning on what is on already, or on another machine of one's own.
            remote: [paths.remote, { v: 1, enabled: true }, 200],
            register: [
              paths.interventions,
              {
                v: 1,
                id: randomUUID(),
                runId: owns ? targets.unknown.runId : runId,
                request: permission,
                ttlSeconds: 60,
              },
              409,
            ],
            report: [
              paths.report,
              {
                v: 1,
                id: owns ? targets.unknown.id : id,
                outcome: "closed",
                reason: "timed_out",
              },
              200,
            ],
            endRun: [
              paths.endRun,
              {
                v: 1,
                runId: owns ? targets.unknown.runId : runId,
                endedAt: at,
                reason: "unshared",
              },
              200,
            ],
            events: [
              paths.events,
              {
                v: 1,
                run: {
                  id: runId,
                  agent: "codex",
                  agentSessionId: "foreign-session",
                  startedAt: at,
                },
                events: [
                  {
                    id: randomUUID(),
                    seq: "1",
                    occurredAt: at,
                    status: "idle",
                    event: { type: "tracking.started" },
                  },
                ],
              },
              409,
            ],
          };
          const [path, body, expected] = bodies[call] ?? [];
          if (!path) throw new Error("No path");
          if (target === "unknown" && call === "events") return;
          const result = await request(path, body && JSON.stringify(body), {
            ...headers,
            "content-type": "application/json",
          });
          same(
            result.status,
            live ? expected : 401,
            `${actor} ${call} ${target}`,
          );
          if (live && (call === "report" || call === "endRun"))
            check(
              result.text.includes("unknown"),
              "A foreign resource was changed",
            );
        } else {
          const own = human && target === actor;
          const inputs: Record<string, [object | undefined, boolean]> = {
            "sessions.get": [{ sessionId: runId }, true],
            "sessions.events": [{ sessionId: runId, limit }, true],
            "interventions.get": [{ id }, true],
            "sessions.list": [{ limit, deviceId }, false],
            "interventions.list": [{ limit, scope, sessionId: runId }, false],
            "interventions.audit": [{ limit }, false],
            "devices.list": [undefined, false],
            // For the owner, only ways that must fail.
            "interventions.decide": [
              {
                id,
                sessionId: own ? targets.unknown.runId : runId,
                decision: { kind: "permission", action: "approve" },
              },
              true,
            ],
            "devices.revoke": [
              { deviceId: own ? targets.unknown.deviceId : deviceId },
              true,
            ],
          };
          const [input, named] = inputs[call] ?? [];
          const write = (writes as readonly string[]).includes(call);
          const result = await trpc(call, input, headers);
          const expected = !human ? 401 : named && (!own || write) ? 404 : 200;
          same(result.status, expected, `${actor} ${call} ${target}`);
          if (!own && target !== "unknown")
            for (const secret of [runId, id, deviceId])
              if (!(human && actor === target))
                check(!result.text.includes(secret), "A foreign ID was shown");
        }
        const after = await database.db
          .select()
          .from(schema.pendingInputs)
          .where(eq(schema.pendingInputs.id, id));
        same(
          after.map(({ status }) => status),
          before.map(({ status }) => status),
          "The question changed",
        );
      },

      async ingest({
        batches,
        events: kinds,
      }: {
        events: number[];
        batches: {
          shift: number;
          size: number;
          tamper: string;
          ends: boolean;
          twice: boolean;
        }[];
      }) {
        const mine = await worker();
        const run = {
          id: randomUUID(),
          agent: "codex",
          agentSessionId: randomUUID(),
          startedAt: new Date().toISOString(),
        };
        const model: {
          id: string;
          seq: string;
          occurredAt: string;
          status: string;
          event: object;
        }[] = [];
        let ended = false;
        for (const { shift, size, tamper, ends, twice } of batches) {
          const from = Math.max(0, model.length + shift);
          const events = Array.from({ length: size }, (_, offset) => {
            const known = model[from + offset];
            const last = ends && offset === size - 1 && from + offset > 0;
            return (
              known ?? {
                id: randomUUID(),
                seq: String(from + offset + 1),
                occurredAt: new Date().toISOString(),
                status: last ? "ended" : "working",
                event:
                  from + offset === 0
                    ? { type: "tracking.started" }
                    : last
                      ? { type: "session.ended" }
                      : (reported[kinds[(from + offset) % kinds.length] ?? 0] ??
                        {}),
              }
            );
          });
          const overlaps = from < model.length;
          let sent = events;
          if (tamper === "type" && overlaps)
            sent = events.map((event, index) =>
              index ? event : { ...event, id: randomUUID() },
            );
          const other = tamper === "agent" && model.length > 0;
          const body = {
            v: 1,
            run: other ? { ...run, agent: "claude_code" } : run,
            events: sent,
          };
          const fresh = events.slice(Math.max(0, model.length - from));
          const expected =
            other || (tamper === "type" && overlaps)
              ? "conflict"
              : from > model.length
                ? "gap"
                : fresh.length && ended
                  ? "conflict"
                  : "committed";
          const answers = twice
            ? await Promise.all([
                mine.call(paths.events, body),
                mine.call(paths.events, body),
              ])
            : [await mine.call(paths.events, body)];
          for (const { http, body: answer } of answers) {
            same(answer["status"], expected, "Answer");
            same(http, expected === "committed" ? 200 : 409, "Status code");
          }
          if (expected === "committed") {
            const accepted = answers.reduce(
              (sum, { body: answer }) => sum + Number(answer["accepted"]),
              0,
            );
            same(accepted, fresh.length, "Newly stored");
            model.push(...fresh);
            ended ||= model.at(-1)?.status === "ended";
          }
        }
        const rows = await database.db
          .select()
          .from(schema.events)
          .where(eq(schema.events.sessionId, run.id))
          .orderBy(schema.events.seq);
        same(
          rows.map(({ id, seq }) => [id, String(seq)]),
          model.map(({ id, seq }) => [id, seq]),
          "Stored events",
        );
        if (!model.length) return;
        // What the owner reads is what the machine said.
        const { items } = await harness
          .human(owner)
          .sessions.events.query({ sessionId: run.id, limit: 100 });
        same(
          items.reverse().map(({ seq, status, event }) => [seq, status, event]),
          model.map(({ seq, status, event }) => [seq, status, event]),
          "Events as the owner reads them",
        );
      },

      async listing({
        limit,
        status,
        agent,
        tracking,
        search,
      }: {
        limit: number;
        status?: string[];
        agent?: string;
        tracking: string;
        search?: string;
      }) {
        const client = harness.human("lister").sessions.list;
        const everything = async (input: object) => {
          const items: SessionSummary[] = [];
          let cursor: string | undefined;
          for (let page = 0; page < 40; page++) {
            const result = await client.query({ ...input, cursor });
            check(
              result.items.length <= limit || !("limit" in input),
              "Too many",
            );
            items.push(...result.items);
            if (!result.nextCursor) return items;
            cursor = result.nextCursor;
          }
          throw new Error("Endless pages");
        };
        const all = await everything({});
        same(all.map(({ id }) => id).sort(), [...listed].sort(), "Everything");
        const text = search?.trim().toLowerCase();
        if (search !== undefined && !text) return;
        const expected = all.filter(
          (one) =>
            (!status || status.includes(one.status)) &&
            (!agent || one.agent === agent) &&
            (tracking === "all" || one.tracking === "active") &&
            (!text ||
              one.machine.name.toLowerCase().includes(text) ||
              one.agentSessionId.toLowerCase().includes(text)),
        );
        const found = await everything({
          limit,
          tracking,
          ...(status ? { status } : {}),
          ...(agent ? { agent } : {}),
          ...(text ? { search } : {}),
        });
        same(
          found.map(({ id }) => id),
          expected.map(({ id }) => id),
          "Filtered pages",
        );
      },

      async malformed({
        path,
        body,
        type,
      }: Record<"path" | "body" | "type", string>) {
        const human = path.startsWith("/trpc");
        const mine = human ? undefined : await worker();
        const result = await request(path, body, {
          "content-type": type,
          authorization: `Bearer ${mine?.token ?? "human.alice"}`,
        });
        check(
          result.status >= 400 && result.status < 500,
          `Status ${String(result.status)}`,
        );
        check(!result.text.includes(CANARY), "The input was repeated");
        check(
          !/zod|postgres|select |at .*\.js|stack/iu.test(result.text),
          "Internals were shown",
        );
      },

      async decide({
        allowed,
        before,
        answers,
        together,
      }: {
        allowed: string;
        before: string;
        answers: { action: "approve" | "deny"; by: string; session: string }[];
        together: boolean;
      }) {
        const alone = before === "revoked" || before === "remote-off";
        const name = `solo${String(++people)}`;
        const own = alone ? await device(harness, name) : await worker();
        const asker = alone ? name : owner;
        await own.remote(true);
        const { id, runId } = await own.ask({
          request: {
            ...permission,
            allowed: allowed === "both" ? ["approve", "deny"] : ["deny"],
          },
        });
        if (before === "remote-off") await own.remote(false);
        if (before === "run-ended") await own.end(runId);
        if (before === "closed")
          await own.report({
            id,
            outcome: "closed",
            reason: "answered_locally",
          });
        if (before === "revoked") await harness.logout(own.token);
        if (before === "expired")
          await database.db
            .update(schema.pendingInputs)
            .set({
              createdAt: new Date(Date.now() - 60_000),
              expiresAt: new Date(Date.now() - 1_000),
            })
            .where(eq(schema.pendingInputs.id, id));
        const send = async ({
          action,
          by,
          session,
        }: (typeof answers)[number]) => {
          const person = by === "alice" ? asker : by;
          const { status, text } = await trpc(
            "interventions.decide",
            {
              id,
              sessionId: session === "right" ? runId : targets.unknown.runId,
              decision: { kind: "permission", action },
            },
            { authorization: `Bearer human.${person}` },
          );
          const allowedTo = by === "alice" && session === "right";
          const word =
            status === 200
              ? (JSON.parse(text) as { result: { data: { status: string } } })
                  .result.data.status
              : String(status);
          if (!allowedTo)
            same(word, "404", "Somebody else's or the wrong session");
          return { allowedTo, action, word };
        };
        const results = together ? await Promise.all(answers.map(send)) : [];
        if (!together)
          for (const answer of answers) results.push(await send(answer));
        const mine = results.filter(({ allowedTo }) => allowedTo);
        const recorded = mine.filter(({ word }) => word === "recorded");
        const fits = mine.filter(
          ({ action }) => action === "deny" || allowed === "both",
        );
        same(
          recorded.length,
          before === "nothing" && fits.length ? 1 : 0,
          "Recorded answers",
        );
        const [row] = await database.db
          .select()
          .from(schema.pendingInputs)
          .where(eq(schema.pendingInputs.id, id));
        if (recorded[0])
          same(row?.answer?.decision, recorded[0].action, "The stored answer");
        else same(row?.answer ?? null, null, "An answer without a decision");
        for (const { action, word } of mine)
          if (
            before === "nothing" &&
            recorded[0] &&
            word !== "recorded" &&
            word !== "400"
          )
            same(
              word,
              action === recorded[0].action ? "repeated" : "already_answered",
              "A later answer",
            );
        const audit = await database.db
          .select()
          .from(schema.approvalAudit)
          .where(eq(schema.approvalAudit.pendingInputId, id));
        same(
          audit.filter(({ action }) => action === "answered").length,
          recorded.length,
          "Audit",
        );
      },
    };
    return {
      scenarios: fc.oneof(
        { weight: 4, arbitrary: access },
        { weight: 3, arbitrary: ingest },
        { weight: 1, arbitrary: listing },
        { weight: 3, arbitrary: malformed },
        { weight: 3, arbitrary: decide },
      ),
      async run(scenario) {
        const oracle = oracles[scenario.kind];
        if (!oracle) throw new Error("No oracle");
        await oracle(scenario as unknown as never);
      },
      async close() {
        await server.close();
        const text = JSON.stringify(harness.logs.records());
        await cleanup();
        check(
          !text.includes(CANARY) && !text.includes("matka_dev_"),
          "Something private was logged",
        );
      },
    };
  },
};
