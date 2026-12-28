import { randomUUID } from "node:crypto";
import type { DatabaseHandle } from "@matka/db";
import { eq, schema } from "@matka/db/testing";
import {
  paths,
  remoteSupport,
  sessionAgentSchema,
  socketCloseCodes,
  type Signal,
} from "@matka/protocol";
import { errorCode } from "@matka/trpc/client";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import {
  connectSocket,
  device,
  permission,
  question,
  until,
} from "./helpers/device.ts";
import {
  buildHarness,
  disposableDatabase,
  postgresReady,
  WEB_ORIGIN,
} from "./helpers/harness.ts";

const ready = await postgresReady();
const approve = { kind: "permission", action: "approve" } as const;
const deny = { kind: "permission", action: "deny" } as const;

describe.runIf(ready)("remote answers with PostgreSQL", () => {
  let database: DatabaseHandle;
  let cleanup: () => Promise<void>;
  let harness: ReturnType<typeof buildHarness>;
  let server: Awaited<ReturnType<typeof harness.listen>>;
  let n = 0;
  /** A person and a paired machine that nobody else uses. */
  const setup = async (owner = `user${String(++n)}`) => {
    const machine = await device(harness, owner);
    await machine.remote(true);
    return { owner, machine, api: harness.human(owner) };
  };
  const actions = async (id: string) =>
    (
      await database.db
        .select()
        .from(schema.approvalAudit)
        .where(eq(schema.approvalAudit.pendingInputId, id))
        .orderBy(schema.approvalAudit.createdAt)
    ).map(({ action }) => action);
  const row = async (id: string) =>
    (
      await database.db
        .select()
        .from(schema.pendingInputs)
        .where(eq(schema.pendingInputs.id, id))
    )[0];
  const failure = (promise: Promise<unknown>) =>
    promise.then(() => undefined, errorCode);
  const cleanups: (() => void)[] = [];

  beforeAll(async () => {
    ({ database, cleanup } = await disposableDatabase());
    harness = buildHarness(database);
    server = await harness.listen();
  });
  afterEach(() => {
    for (const close of cleanups.splice(0)) close();
  });
  afterAll(async () => {
    await server.close();
    await cleanup();
  });
  const connect = async (token: string, headers = {}) => {
    const client = await connectSocket(server.origin, token, headers);
    cleanups.push(client.close);
    return client;
  };

  it("stores an answer before the machine hears of it, then tracks its way", async () => {
    const { machine, api } = await setup();
    const { id, runId } = await machine.ask();
    const [open] = (await api.interventions.list.query({})).items;
    expect(open).toMatchObject({
      ...{ id, sessionId: runId, state: "waiting", decision: null },
      request: permission,
    });
    const decide = { id, sessionId: runId, decision: approve };
    expect(await api.interventions.decide.mutate(decide)).toMatchObject({
      status: "recorded",
      intervention: { state: "submitted", decision: approve },
    });
    // Decided while the machine was not connected.
    const client = await connect(machine.token);
    client.sync([id]);
    await until(() => client.decisions().length);
    expect(client.decisions()[0]).toMatchObject({
      id,
      runId,
      decision: approve,
    });
    const state = async () => (await api.interventions.get.query({ id })).state;
    expect(await state()).toBe("sent");
    await machine.report({ id, outcome: "received" });
    expect(await state()).toBe("received");
    await machine.report({ id, outcome: "handed_off" });
    await machine.report({ id, outcome: "handed_off" });
    expect(await state()).toBe("handed_off");
    // What was handed over is never sent again.
    client.sync([id]);
    await machine.report({ id, outcome: "uncertain" });
    expect(await state()).toBe("handed_off");
    expect(client.decisions()).toHaveLength(1);
    expect(await actions(id)).toEqual([
      ...["requested", "answered", "delivery_attempted"],
      ...["received", "handed_off"],
    ]);
  });

  it("pushes to a connected machine, only for its own questions", async () => {
    const { machine, api, owner } = await setup();
    const other = await setup(owner);
    const mine = await connect(machine.token);
    const theirs = await connect(other.machine.token);
    const { id, runId } = await machine.ask({ request: question });
    const decision = { kind: "question" as const, answers: ["Blåé 🟦"] };
    await api.interventions.decide.mutate({ id, sessionId: runId, decision });
    await until(() => mine.decisions().length);
    expect(mine.decisions()).toMatchObject([{ id, decision }]);
    // Another machine of the same person cannot even ask for it.
    theirs.sync([id]);
    await until(() => theirs.frames.length > 1);
    expect(theirs.frames.slice(1)).toEqual([
      { v: 1, type: "closed", id, status: "unknown" },
    ]);
  });

  it("lets only the first answer count, also when they race", async () => {
    const { machine, api } = await setup();
    const { id, runId } = await machine.ask();
    const results = await Promise.all(
      [approve, deny, approve, deny, approve, deny].map((decision) =>
        api.interventions.decide.mutate({ id, sessionId: runId, decision }),
      ),
    );
    const words = results.map(({ status }) => status).sort();
    expect(words.filter((word) => word === "recorded")).toHaveLength(1);
    expect(words.filter((word) => word === "repeated")).toHaveLength(2);
    expect(words.filter((word) => word === "already_answered")).toHaveLength(3);
    const stored = new Set(
      results.map(({ intervention }) => JSON.stringify(intervention.decision)),
    );
    expect(stored.size).toBe(1);
    expect((await actions(id)).filter((a) => a === "answered")).toHaveLength(1);
  });

  it("refuses answers that do not fit, before anything is stored", async () => {
    const { machine, api } = await setup();
    const { id, runId } = await machine.ask({
      request: { ...permission, allowed: ["deny"] },
    });
    const attempt = (decision: object, sessionId = runId) =>
      failure(
        api.interventions.decide.mutate({
          ...{ id, sessionId },
          decision: decision as typeof approve,
        }),
      );
    expect(await attempt(approve)).toBe("BAD_REQUEST");
    expect(await attempt({ kind: "reply", text: "x" })).toBe("BAD_REQUEST");
    expect(await attempt({ kind: "reply", text: " $matka stop" })).toBe(
      "BAD_REQUEST",
    );
    expect(await attempt({ kind: "question", answers: [" "] })).toBe(
      "BAD_REQUEST",
    );
    // The session on the screen has to be the one that asked.
    expect(await attempt(deny, await machine.run())).toBe("NOT_FOUND");
    expect(await row(id)).toMatchObject({ status: "waiting", answer: null });
    expect(await attempt(deny)).toBeUndefined();
  });

  it("hides everything from other people and from machines", async () => {
    const { machine } = await setup();
    const { id, runId } = await machine.ask();
    const stranger = harness.human("stranger");
    const asMachine = harness.as(machine.token);
    for (const [client, code] of [
      [stranger, "NOT_FOUND"],
      [asMachine, "UNAUTHORIZED"],
      [harness.as(""), "UNAUTHORIZED"],
    ] as const) {
      const input = { id, sessionId: runId, decision: approve };
      const calls = await Promise.all([
        failure(client.interventions.decide.mutate(input)),
        failure(client.interventions.get.query({ id })),
        failure(client.sessions.get.query({ sessionId: runId })),
        failure(client.sessions.events.query({ sessionId: runId })),
      ]);
      expect(calls).toEqual([code, code, code, code]);
    }
    expect((await stranger.interventions.list.query({})).items).toEqual([]);
    expect(
      (await stranger.interventions.list.query({ sessionId: runId })).items,
    ).toEqual([]);
    expect((await stranger.interventions.audit.query({})).items).toEqual([]);
    expect((await stranger.sessions.list.query({})).items).toEqual([]);
    // The answers for an unknown and a foreign ID are the same.
    const unknown = { id: randomUUID(), sessionId: runId, decision: approve };
    expect(await failure(stranger.interventions.decide.mutate(unknown))).toBe(
      "NOT_FOUND",
    );
    // A person's token opens no machine endpoint.
    const human = "human.stranger";
    for (const path of [paths.interventions, paths.report, paths.remote])
      expect((await machine.call(path, {}, human)).http).toBe(401);
    expect(await row(id)).toMatchObject({ status: "waiting" });
  });

  it("shows sessions of every agent, but asks only for the proven ones", async () => {
    const { machine, api } = await setup();
    // The database and the contract have to name the same agents.
    expect(schema.agentEnum.enumValues).toEqual(sessionAgentSchema.options);
    for (const agent of sessionAgentSchema.options) {
      const runId = await machine.run(agent);
      const { items } = await api.sessions.list.query({});
      expect(items.find(({ id }) => id === runId)).toMatchObject({ agent });
      expect(await api.sessions.get.query({ sessionId: runId })).toMatchObject({
        agent,
      });
      const { http, body } = await machine.register(runId);
      if (remoteSupport[agent].permission) expect(http).toBe(200);
      else expect([http, body["reason"]]).toEqual([409, "conflict"]);
    }
    await expect(machine.run("invented" as "codex")).rejects.toThrow();
  });

  it("registers only for a live run of this machine that allows it", async () => {
    const { machine, owner, api } = await setup();
    const other = await setup(owner);
    const runId = await machine.run();
    const refusal = async (promise: ReturnType<typeof machine.register>) => {
      const { http, body } = await promise;
      return [http, body["reason"]];
    };
    expect(await refusal(machine.register(randomUUID()))).toEqual([
      409,
      "unknown_run",
    ]);
    expect(await refusal(other.machine.register(runId))).toEqual([
      409,
      "unknown_run",
    ]);
    const id = randomUUID();
    const first = await machine.register(runId, { id });
    expect(first.http).toBe(200);
    // The same request again keeps its deadline.
    expect(await machine.register(runId, { id })).toEqual(first);
    expect(
      await refusal(machine.register(runId, { id, request: question })),
    ).toEqual([409, "conflict"]);
    const foreign = await other.machine.run();
    expect(await refusal(other.machine.register(foreign, { id }))).toEqual([
      409,
      "conflict",
    ]);
    // Only what was proven to work for the agent.
    const reply = { request: { kind: "reply" as const } };
    expect(await refusal(machine.register(runId, reply))).toEqual([
      409,
      "conflict",
    ]);
    const codex = await machine.run("codex");
    expect((await machine.register(codex, reply)).http).toBe(200);
    // An offer to an idle session is not a question that needs an answer.
    const needed = async () =>
      (await api.sessions.get.query({ sessionId: codex })).waiting;
    expect(await needed()).toBe(0);
    expect((await machine.register(codex)).http).toBe(200);
    expect(await needed()).toBe(1);
    expect(
      await refusal(machine.register(codex, { request: question })),
    ).toEqual([409, "conflict"]);
    await machine.end(runId);
    expect(await refusal(machine.register(runId))).toEqual([409, "run_closed"]);
    await machine.remote(false);
    expect(await refusal(machine.register(codex))).toEqual([409, "disabled"]);
  });

  it("closes open questions when consent, sharing or access ends", async () => {
    const reasons: Record<string, unknown> = {};
    for (const [name, close] of Object.entries({
      remote_off: ({ machine }) => machine.remote(false),
      sharing_ended: ({ machine }, runId) => machine.end(runId),
      access_revoked: ({ machine }) => harness.logout(machine.token),
    } satisfies Record<
      string,
      (from: Awaited<ReturnType<typeof setup>>, runId: string) => unknown
    >)) {
      const from = await setup();
      const { id, runId } = await from.machine.ask();
      const client = await connect(from.machine.token);
      await close(from, runId);
      const view = await from.api.interventions.get.query({ id });
      expect(view.state).toBe("cancelled");
      reasons[name] = view.reason;
      const late = await from.api.interventions.decide.mutate({
        ...{ id, sessionId: runId, decision: approve },
      });
      expect(late.status).toBe("cancelled");
      expect(client.decisions()).toEqual([]);
      if (name === "access_revoked")
        await until(() => client.closed() === socketCloseCodes.unauthorized);
    }
    expect(reasons).toEqual({
      ...{ remote_off: "remote_off", sharing_ended: "sharing_ended" },
      access_revoked: "access_revoked",
    });
  });

  it("a resumed session brings back no question and no permission", async () => {
    const { machine, api } = await setup();
    const { id, runId } = await machine.ask();
    const allowed = async () =>
      (await api.messages.consent.query({ sessionId: runId })).enabled;
    await api.messages.setConsent.mutate({ sessionId: runId, enabled: true });
    expect(await allowed()).toBe(true);
    const client = await connect(machine.token);
    const since = new Date().toISOString();
    // Its machine was killed, so nobody ever reported an end.
    await machine.send(runId, [
      { type: "tracking.resumed", since, after: "daemon_stopped" },
    ]);
    const view = await api.interventions.get.query({ id });
    expect(view).toMatchObject({ state: "cancelled", reason: "session_ended" });
    const late = await api.interventions.decide.mutate({
      ...{ id, sessionId: runId, decision: approve },
    });
    expect(late.status).toBe("cancelled");
    expect(client.decisions()).toEqual([]);
    expect(await allowed()).toBe(false);
    // What is asked from now on works as before.
    const next = await machine.ask({ runId });
    expect(
      (
        await api.interventions.decide.mutate({
          ...{ id: next.id, sessionId: runId, decision: approve },
        })
      ).status,
    ).not.toBe("cancelled");
  });

  it("does not deliver an answer after consent ended", async () => {
    const { machine, api } = await setup();
    const { id, runId } = await machine.ask();
    await api.interventions.decide.mutate({
      ...{ id, sessionId: runId, decision: approve },
    });
    await machine.end(runId);
    const client = await connect(machine.token);
    client.sync([id]);
    await until(() => client.frames.length > 1);
    expect(client.frames[1]).toMatchObject({ type: "closed", id });
    const { state } = await api.interventions.get.query({ id });
    expect(state).toBe("not_delivered");
  });

  it("expires by the database's clock, once", async () => {
    const { machine, api } = await setup();
    const { id, runId } = await machine.ask({ ttlSeconds: 5 });
    await database.db
      .update(schema.pendingInputs)
      .set({
        createdAt: new Date(Date.now() - 60_000),
        expiresAt: new Date(Date.now() - 1_000),
      })
      .where(eq(schema.pendingInputs.id, id));
    // It counts as expired before anything recorded that.
    expect((await api.interventions.get.query({ id })).state).toBe("expired");
    expect((await api.interventions.list.query({})).items).toEqual([]);
    const decide = { id, sessionId: runId, decision: approve };
    const [late] = await Promise.all([
      api.interventions.decide.mutate(decide),
      harness.auth.interventions.expireDue(),
      harness.auth.interventions.expireDue(),
    ]);
    expect(late.status).toBe("expired");
    await harness.auth.interventions.expireDue();
    expect(await actions(id)).toEqual(["requested", "expired"]);
  });

  it("marks an unclear delivery and never sends it again", async () => {
    const { machine, api } = await setup();
    const { id, runId } = await machine.ask();
    await api.interventions.decide.mutate({
      ...{ id, sessionId: runId, decision: approve },
    });
    await machine.report({ id, outcome: "received" });
    await machine.report({ id, outcome: "uncertain" });
    await machine.report({ id, outcome: "closed", reason: "receiver_gone" });
    const client = await connect(machine.token);
    client.sync([id]);
    client.socket.ping();
    await new Promise((resolve) => client.socket.once("pong", resolve));
    const { state } = await api.interventions.get.query({ id });
    expect(state).toBe("uncertain");
    expect(client.decisions()).toEqual([]);
  });

  it("guards the socket", async () => {
    const { machine } = await setup();
    const refused = async (token: string, headers = {}) =>
      (await connect(token, headers)).refused();
    expect(await refused("matka_dev_" + "x".repeat(43))).toBe(401);
    expect(await refused("human.someone")).toBe(401);
    expect(await refused(machine.token, { origin: WEB_ORIGIN })).toBe(403);
    const first = await connect(machine.token);
    const second = await connect(machine.token);
    await until(() => first.closed() === socketCloseCodes.replaced);
    second.socket.send("{}");
    await until(() => second.closed() === socketCloseCodes.invalid);
    const third = await connect(machine.token);
    third.socket.send("x".repeat(20_000));
    await until(() => third.closed() === 1009);
    await until(() => server.sockets.size() === 0);
    // A token in the address does not help.
    const response = await fetch(
      `${server.origin}${paths.socket}?token=${machine.token}`,
    );
    expect(response.status).toBe(401);
  });

  it("streams signals to the owner only, without content", async () => {
    const { machine, api, owner } = await setup();
    const open = async (name: string) => {
      const abort = new AbortController();
      cleanups.push(() => {
        abort.abort();
      });
      const response = await fetch(server.origin + paths.stream, {
        headers: { ...harness.bearer(`human.${name}`), origin: WEB_ORIGIN },
        signal: abort.signal,
      });
      const signals: Signal[] = [];
      void (async () => {
        const decoder = new TextDecoder();
        for await (const chunk of response.body ?? [])
          for (const line of decoder.decode(chunk).split("\n"))
            if (line.startsWith("data: "))
              signals.push(JSON.parse(line.slice(6)) as Signal);
      })().catch(() => undefined);
      await until(() => signals.length);
      return { response, signals };
    };
    const mine = await open(owner);
    const other = await open("bystander");
    expect(mine.signals).toEqual([{ type: "ready" }]);
    const { id, runId } = await machine.ask();
    await api.interventions.decide.mutate({
      ...{ id, sessionId: runId, decision: deny },
    });
    await until(() => mine.signals.length >= 3);
    expect(mine.signals).toContainEqual({ type: "session", sessionId: runId });
    expect(mine.signals).toContainEqual({
      ...{ type: "intervention", sessionId: runId, id },
    });
    expect(other.signals).toEqual([{ type: "ready" }]);
    const status = async (headers: Record<string, string>) =>
      (await fetch(server.origin + paths.stream, { headers })).status;
    expect(await status({})).toBe(401);
    expect(await status(harness.bearer(machine.token))).toBe(401);
    expect(
      await status({
        ...harness.bearer(`human.${owner}`),
        origin: "https://evil.example",
      }),
    ).toBe(403);
  });

  it("pages sessions, events and history without gaps or repeats", async () => {
    const { machine, api } = await setup();
    const runs = [];
    for (let index = 0; index < 7; index++) runs.push(await machine.run());
    const collect = async <T extends { id: string }>(
      load: (cursor?: string) => Promise<{
        items: T[];
        nextCursor: string | null;
      }>,
    ) => {
      const all: T[] = [];
      for (let cursor: string | undefined; ;) {
        const page = await load(cursor);
        all.push(...page.items);
        if (!page.nextCursor) return all;
        cursor = page.nextCursor;
      }
    };
    const sessions = await collect((cursor) =>
      api.sessions.list.query({ limit: 2, cursor }),
    );
    expect(sessions.map(({ id }) => id).sort()).toEqual(runs.sort());
    const times = sessions.map(({ lastEventAt }) => lastEventAt);
    expect(times).toEqual([...times].sort().reverse());
    const [runId = ""] = runs;
    for (let index = 0; index < 5; index++) await machine.ask({ runId });
    const audit = await collect((cursor) =>
      api.interventions.audit.query({ limit: 2, cursor }),
    );
    expect(new Set(audit.map(({ id }) => id)).size).toBe(5);
    expect((await api.sessions.get.query({ sessionId: runId })).waiting).toBe(
      5,
    );
    for (const cursor of ["x", "e30", "W10", randomUUID()])
      expect(await failure(api.sessions.list.query({ cursor }))).toBe(
        "BAD_REQUEST",
      );
    // Wildcards in a search are ordinary characters.
    const found = (search: string) => api.sessions.list.query({ search });
    expect((await found("%")).items).toEqual([]);
    expect((await found("WORKstation")).items).toHaveLength(7);
  });

  it("reads back every kind of event exactly as it was sent", async () => {
    const { machine, api } = await setup();
    const runId = await machine.run("codex");
    const tool = { category: "shell", subagent: true } as const;
    const sent = [
      ...(["startup", "resume", "clear", "compact", "fork"] as const).map(
        (source) => ({ type: "session.started" as const, source }),
      ),
      { type: "prompt.submitted" as const },
      { type: "tool.started" as const, ...tool },
      { type: "tool.finished" as const, ...tool, failed: true as const },
      { type: "permission.requested" as const, category: "mcp" as const },
      ...(
        [
          ...["subagent.started", "subagent.finished", "turn.completed"],
          ...["turn.failed", "turn.interrupted", "session.ended"],
        ] as const
      ).map((type) => ({ type })),
    ];
    await machine.send(runId, sent);
    const read = async () =>
      (
        await api.sessions.events.query({ sessionId: runId, limit: 50 })
      ).items.reverse();
    const [first, ...rest] = await read();
    expect(first?.event).toEqual({ type: "tracking.started" });
    expect(rest.map(({ event }) => event)).toEqual(sent);
    expect(new Set(rest.map(({ source }) => source))).toEqual(
      new Set(["SessionStart"]),
    );
    // As versions before this test stored it: the start's source was lost.
    await database.pool.query(
      `UPDATE events SET payload = payload #- '{data,startSource}'
       WHERE session_id = $1 AND seq = 2`,
      [runId],
    );
    const damaged = await read();
    expect(damaged).toHaveLength(sent.length + 1);
    expect(damaged.filter(({ event }) => event === null)).toHaveLength(1);
  });

  it("keeps questions, answers and tokens out of the logs", () => {
    const text = JSON.stringify(harness.logs.records());
    for (const secret of ["touch made", "Which color", "Blåé", "matka_dev_"])
      expect(text).not.toContain(secret);
    expect(text).toContain("intervention registered");
  });
});
