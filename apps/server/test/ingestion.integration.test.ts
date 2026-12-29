import { randomUUID } from "node:crypto";
import {
  MAX_BATCH_BYTES,
  paths,
  type IngestRequest,
  type RunEvent,
} from "@matka/protocol";
import type { DatabaseHandle } from "@matka/db";
import { and, eq, schema } from "@matka/db/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  buildHarness,
  disposableDatabase,
  postgresReady,
} from "./helpers/harness.ts";

const ready = await postgresReady();
const at = (seconds: number) =>
  new Date(Date.UTC(2026, 0, 1, 0, 0, seconds)).toISOString();

type Body = RunEvent["event"];
const bodies: Body[] = [
  { type: "tracking.started" },
  { type: "prompt.submitted" },
  { type: "tool.started", category: "shell" },
  { type: "tool.finished", category: "shell" },
  { type: "turn.completed" },
];
const statuses = ["idle", "working", "working", "working", "idle"] as const;

function newRun(count = 5): IngestRequest {
  return {
    v: 1,
    run: {
      id: randomUUID(),
      agent: "claude_code",
      agentSessionId: randomUUID(),
      startedAt: at(0),
    },
    events: Array.from({ length: count }, (_, index) => event(index + 1)),
  };
}
function event(seq: number, changes: Partial<RunEvent> = {}): RunEvent {
  const index = seq === 1 ? 0 : 1 + ((seq - 2) % 4);
  return {
    id: randomUUID(),
    seq: String(seq),
    occurredAt: at(seq),
    ...(seq > 1 ? { hook: "PreToolUse" as const } : {}),
    status: statuses[index] ?? "idle",
    event: bodies[index] ?? { type: "turn.completed" },
    ...changes,
  };
}
const part = (request: IngestRequest, from: number, to?: number) => ({
  ...request,
  events: request.events.slice(from, to),
});

describe.runIf(ready)("event ingestion with PostgreSQL", () => {
  let database: DatabaseHandle;
  let cleanup: () => Promise<void>;
  let api: ReturnType<typeof buildHarness>;
  beforeAll(async () => {
    ({ database, cleanup } = await disposableDatabase());
    api = buildHarness(database);
  });
  afterAll(() => cleanup());

  // Code attempts are limited per person, so each device gets its own owner.
  let owners = 0;
  async function device(name = `owner${String(owners++)}`, machineId?: string) {
    const { token, body } = await api.pair(name, machineId);
    return { token, name, id: (body["device"] as { id: string }).id };
  }
  async function call(path: string, token: string, body: unknown) {
    const response = await api.post(path, body, api.bearer(token));
    return {
      http: response.status,
      body: (await response.json()) as Record<string, unknown>,
    };
  }
  const send = (token: string, body: unknown) =>
    call(paths.events, token, body);
  const end = (token: string, runId: string, reason = "unshared") =>
    call(paths.endRun, token, { v: 1, runId, endedAt: at(90), reason });
  const stored = (runId: string) =>
    database.db
      .select()
      .from(schema.events)
      .where(eq(schema.events.sessionId, runId))
      .orderBy(schema.events.seq);
  async function session(runId: string) {
    const [row] = await database.db
      .select()
      .from(schema.sessions)
      .where(eq(schema.sessions.id, runId));
    return row;
  }

  it("counts a machine as seen when it sends events", async () => {
    const [own, other] = [await device(), await device()];
    const seen = async ({ id }: { id: string }) => {
      const [row] = await database.db
        .select({ at: schema.devices.lastSeenAt })
        .from(schema.devices)
        .where(eq(schema.devices.id, id));
      return row?.at ?? null;
    };
    const before = [await seen(own), await seen(other)];
    const request = newRun();
    await send(own.token, request);
    const first = Number(await seen(own));
    expect(first).toBeGreaterThan(Number(before[0]));
    expect(Date.now() - first).toBeLessThan(60_000);
    await end(own.token, request.run.id);
    expect(Number(await seen(own))).toBeGreaterThan(first);
    expect(await seen(other)).toEqual(before[1]);
  });

  it("takes an event again in more detail than an older version stored", async () => {
    const { token } = await device();
    const request = newRun(1);
    const child = event(2, { event: { type: "subagent.started" } });
    const again = (body: Body) =>
      send(token, { ...request, events: [{ ...child, event: body }] });
    await send(token, request);
    expect((await again(child.event)).body).toMatchObject({ accepted: 1 });
    const type = "subagent.started" as const;
    expect((await again({ type, id: "a1", kind: "Plan" })).body).toMatchObject({
      ...{ status: "committed", accepted: 0, duplicates: 1 },
    });
    // Something else under the same number is still refused.
    expect((await again({ type: "turn.completed" })).body).toMatchObject({
      status: "conflict",
    });
    // What was stored in detail does not lose it to a shorter repetition.
    const full = { type, id: "a1" };
    const next = event(3, { event: full });
    await send(token, { ...request, events: [next] });
    const [, , row] = await stored(request.run.id);
    expect(row?.payload.data).toMatchObject({ id: "a1" });
  });

  it("commits a run in order, with its projection and provenance", async () => {
    const { token, id } = await device();
    const request = newRun();
    expect(await send(token, request)).toEqual({
      http: 200,
      body: {
        status: "committed",
        committedSeq: "5",
        accepted: 5,
        duplicates: 0,
      },
    });
    const rows = await stored(request.run.id);
    expect(rows.map(({ seq }) => seq)).toEqual([1n, 2n, 3n, 4n, 5n]);
    expect(rows.map((row) => row.id)).toEqual(
      request.events.map((item) => item.id),
    );
    expect(rows[2]).toMatchObject({
      type: "tool.started",
      schemaVersion: 1,
      payload: {
        kind: "tool.started",
        data: { category: "shell", status: "working", source: "PreToolUse" },
      },
      occurredAt: new Date(at(3)),
    });
    expect(rows[0]?.payload.data["source"]).toBe("matka");
    // The server's clock, not the machine's.
    expect(Date.now() - Number(rows[0]?.receivedAt)).toBeLessThan(60_000);
    expect(await session(request.run.id)).toMatchObject({
      ...{ deviceId: id, status: "idle", agent: "claude_code" },
      agentSessionId: request.run.agentSessionId,
      ...{ startedAt: new Date(at(0)), lastEventAt: new Date(at(5)) },
      ...{ endedAt: null, trackingEndedAt: null, endReason: null },
      ...{ projectPath: null, title: null, model: null },
    });
  });

  it("repeats, overlaps and concurrent retries store each event once", async () => {
    const { token } = await device();
    const request = newRun(8);
    const answers = await Promise.all(
      Array.from({ length: 6 }, () => send(token, part(request, 0, 5))),
    );
    expect(answers.map(({ http }) => http)).toEqual(Array(6).fill(200));
    const accepted = answers.map(({ body }) => Number(body["accepted"]));
    expect(accepted.sort()).toEqual([0, 0, 0, 0, 0, 5]);
    expect((await send(token, part(request, 3))).body).toMatchObject({
      ...{ committedSeq: "8", accepted: 3, duplicates: 2 },
    });
    expect(await stored(request.run.id)).toHaveLength(8);
  });

  it("asks for missing events and stores nothing after a gap", async () => {
    const { token } = await device();
    const request = newRun(6);
    expect(await send(token, part(request, 2))).toEqual({
      http: 409,
      body: { status: "gap", expectedSeq: "1" },
    });
    expect(await session(request.run.id)).toBeUndefined();
    await send(token, part(request, 0, 2));
    expect((await send(token, part(request, 4))).body).toEqual({
      ...{ status: "gap", expectedSeq: "3" },
    });
    expect(await stored(request.run.id)).toHaveLength(2);
  });

  it("refuses changed content and leaves the original alone", async () => {
    const { token } = await device();
    const request = newRun();
    await send(token, request);
    const [first, second, ...rest] = request.events;
    if (!first || !second) throw new Error("no events");
    const changed: RunEvent[] = [
      { ...second, status: "idle" },
      { ...second, occurredAt: at(50) },
      { ...second, event: { type: "turn.failed" } },
      // Same position, other event.
      { ...second, id: randomUUID() },
    ];
    for (const item of changed)
      expect(
        await send(token, { ...request, events: [first, item, ...rest] }),
      ).toEqual({
        http: 409,
        body: { status: "conflict", reason: "event_mismatch" },
      });
    // An ID that another run already used rolls the whole batch back.
    const other = newRun(3);
    const stolen = { ...other.events[2], id: second.id } as RunEvent;
    const mixed = [...other.events.slice(0, 2), stolen];
    expect(
      (await send(token, { ...other, events: mixed })).body["reason"],
    ).toBe("event_mismatch");
    expect(await session(other.run.id)).toBeUndefined();
    expect(await stored(request.run.id)).toHaveLength(5);
  });

  it("never lets one device touch or discover another's run", async () => {
    const alice = await device("alice");
    const second = await device("alice");
    const mallory = await device("mallory");
    const request = newRun();
    await send(alice.token, request);
    const before = await session(request.run.id);
    for (const { token } of [second, mallory]) {
      expect(await send(token, request)).toEqual({
        http: 409,
        body: { status: "conflict", reason: "run_mismatch" },
      });
      // A foreign run and one that never existed look the same.
      const foreign = await send(token, part(request, 1));
      const missing = await send(token, part(newRun(), 1));
      expect(foreign).toEqual(missing);
      expect((await end(token, request.run.id)).body).toEqual({
        status: "unknown",
      });
    }
    expect(await session(request.run.id)).toEqual(before);
  });

  it("keeps the identity of a run fixed", async () => {
    const { token } = await device();
    const request = newRun();
    await send(token, request);
    for (const change of [
      { agent: "codex" as const },
      { agentSessionId: randomUUID() },
      { startedAt: at(1) },
    ])
      expect(
        (await send(token, { ...request, run: { ...request.run, ...change } }))
          .body["reason"],
      ).toBe("run_mismatch");
    // The same conversation may be shared again, as another run.
    const again = newRun();
    again.run.agentSessionId = request.run.agentSessionId;
    expect((await send(token, again)).http).toBe(200);
  });

  it("separates the agent's end from the end of tracking", async () => {
    const { token } = await device();
    const request = newRun(2);
    const ended = event(3, {
      ...{ hook: "SessionEnd", status: "ended" },
      event: { type: "session.ended" },
    });
    const after = event(4);
    expect(
      (
        await send(token, {
          ...request,
          events: [...request.events, ended, after],
        })
      ).body["reason"],
    ).toBe("run_closed");
    request.events.push(ended);
    await send(token, request);
    const native = await session(request.run.id);
    expect(native).toMatchObject({
      ...{ status: "ended", endedAt: new Date(at(3)), trackingEndedAt: null },
    });
    expect(
      (await send(token, { ...request, events: [after] })).body["reason"],
    ).toBe("run_closed");

    // Ending is idempotent and keeps the first reason.
    expect((await end(token, request.run.id, "session_ended")).body).toEqual({
      status: "ended",
    });
    await end(token, request.run.id, "expired");
    expect(await session(request.run.id)).toMatchObject({
      ...{ trackingEndedAt: new Date(at(90)), endReason: "session_ended" },
    });
    // Old deliveries stay safe after the end.
    expect((await send(token, request)).body).toMatchObject({
      ...{ status: "committed", duplicates: 3, accepted: 0 },
    });

    const open = newRun(2);
    await send(token, open);
    await end(token, open.run.id, "untracked");
    // Nothing claims that the agent stopped.
    expect(await session(open.run.id)).toMatchObject({
      ...{ status: "working", endedAt: null, endReason: "untracked" },
    });
    expect(
      (await send(token, { ...open, events: [event(3)] })).body["reason"],
    ).toBe("run_closed");
  });

  it("projects late times and states that the database does not have", async () => {
    const { token } = await device();
    const request = newRun(2);
    request.events.push(event(3, { status: "interrupted", occurredAt: at(1) }));
    await send(token, request);
    const row = await session(request.run.id);
    expect(row).toMatchObject({
      ...{ status: "idle", lastEventAt: new Date(at(2)) },
    });
    const rows = await stored(request.run.id);
    expect(rows[2]?.payload.data["status"]).toBe("interrupted");
  });

  it("stores sequences beyond JavaScript's safe integers exactly", async () => {
    const { token } = await device();
    const request = newRun(1);
    await send(token, request);
    const high = 9007199254740993n;
    await database.db.insert(schema.events).values({
      ...{ id: randomUUID(), sessionId: request.run.id, seq: high },
      ...{ type: "turn.completed", payload: { kind: "x", data: {} } },
      occurredAt: new Date(),
    });
    expect((await send(token, { ...request, events: [event(3)] })).http).toBe(
      409,
    );
    const next = event(5, { seq: String(high + 1n) });
    expect((await send(token, { ...request, events: [next] })).body).toEqual({
      ...{ status: "committed", committedSeq: "9007199254740994" },
      ...{ accepted: 1, duplicates: 0 },
    });
    const rows = await stored(request.run.id);
    expect(rows.at(-1)?.seq).toBe(high + 1n);
  });

  it("rejects malformed input without storing or repeating it", async () => {
    const { token } = await device();
    const request = newRun(3);
    const [first, second, third] = request.events;
    const secret = "SECRET-CANARY";
    const invalid: unknown[] = [
      { ...request, v: 2 },
      { ...request, extra: secret },
      { ...request, deviceId: randomUUID() },
      { ...request, run: { ...request.run, projectPath: secret } },
      { ...request, run: { ...request.run, id: "not-a-uuid" } },
      { ...request, events: [] },
      { ...request, events: [first, third] },
      { ...request, events: [first, second, second] },
      { ...request, events: [event(1, { event: { type: "turn.completed" } })] },
      ...[
        { prompt: secret },
        { seq: 2 },
        { seq: "02" },
        { seq: "0" },
        { seq: "-2" },
        { seq: "9223372036854775808" },
        { occurredAt: "yesterday" },
        { occurredAt: "9999-01-01T00:00:00.000Z" },
        { occurredAt: "2026-13-01T00:00:00.000Z" },
        { status: "ended" },
        { status: secret },
        { hook: secret },
        { event: { type: secret } },
        { event: { type: "tool.started", category: "shell", command: secret } },
        { event: { type: "tool.started", category: secret } },
        { event: { type: "tool.started", category: { nested: secret } } },
        { event: { type: "tracking.started" } },
      ].map((change) => ({
        ...request,
        events: [first, { ...second, ...change }],
      })),
      {
        ...request,
        events: Array.from({ length: 101 }, (_, i) => event(i + 1)),
      },
    ];
    for (const body of invalid) {
      const answer = await send(token, body);
      expect([JSON.stringify(body).slice(0, 400), answer]).toEqual([
        JSON.stringify(body).slice(0, 400),
        { http: 400, body: { error: "invalid_request" } },
      ]);
    }
    expect(await session(request.run.id)).toBeUndefined();
    expect(
      await send(token, { ...request, pad: "x".repeat(MAX_BATCH_BYTES) }),
    ).toEqual({ http: 413, body: { error: "payload_too_large" } });
    expect(api.logs.lines.join("")).not.toContain(secret);
    // Only the batch route accepts large bodies.
    expect(
      (await call(paths.endRun, token, { pad: "x".repeat(5000) })).http,
    ).toBe(413);
    expect((await call(paths.endRun, token, { v: 1, runId: "x" })).http).toBe(
      400,
    );
  });

  it("accepts device credentials only, and checks them before the body", async () => {
    const { token } = await device();
    for (const other of ["human.alice", "matka_dev_" + "x".repeat(43), ""])
      for (const path of [paths.events, paths.endRun])
        expect(await call(path, other, "not even an object")).toEqual({
          http: 401,
          body: { error: "unauthorized" },
        });
    await api.logout(token);
    expect((await send(token, newRun())).http).toBe(401);
  });

  it("ends open runs when access ends, and re-pairing cannot continue them", async () => {
    const machineId = randomUUID();
    const first = await device("alice", machineId);
    const [open, closed] = [newRun(2), newRun(2)];
    await send(first.token, open);
    await send(first.token, closed);
    await end(first.token, closed.run.id, "untracked");
    await api.logout(first.token);
    expect(await session(open.run.id)).toMatchObject({
      ...{ endReason: "access_revoked", status: "working", endedAt: null },
      trackingEndedAt: expect.any(Date) as Date,
    });
    expect((await session(closed.run.id))?.endReason).toBe("untracked");

    const again = await device("alice", machineId);
    expect(again.id).toBe(first.id);
    expect(
      (await send(again.token, { ...open, events: [event(3)] })).body["reason"],
    ).toBe("run_closed");

    // Pairing over a credential that was never revoked also ends its runs.
    const live = newRun(2);
    await send(again.token, live);
    await device("alice", machineId);
    expect((await session(live.run.id))?.endReason).toBe("paired_again");
    expect((await send(again.token, live)).http).toBe(401);
  });

  it("revocation racing with writes leaves no open run and no late event", async () => {
    for (let round = 0; round < 8; round++) {
      const { token, id, name } = await device();
      const runs = Array.from({ length: 6 }, () => newRun());
      const writes = runs.map((run) => send(token, run));
      const revoke = api.human(name).devices.revoke.mutate({ deviceId: id });
      const answers = await Promise.all(writes);
      await revoke;
      for (const [index, { http }] of answers.entries()) {
        expect([200, 401]).toContain(http);
        const row = await session(runs[index]?.run.id ?? "");
        // Acknowledged means stored, and refused means not stored.
        expect(Boolean(row)).toBe(http === 200);
        if (row) expect(row.endReason).toBe("access_revoked");
      }
    }
  });

  it("waits for a revocation that is already in progress", async () => {
    const { token, id } = await device();
    const client = await database.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT 1 FROM devices WHERE id=$1 FOR UPDATE", [id]);
      const request = newRun();
      const pending = send(token, request);
      await new Promise((resolve) => setTimeout(resolve, 100));
      await client.query(
        "UPDATE device_credentials SET revoked_at=clock_timestamp() WHERE device_id=$1",
        [id],
      );
      await client.query("COMMIT");
      expect((await pending).http).toBe(401);
      expect(await session(request.run.id)).toBeUndefined();
    } finally {
      client.release();
    }
  });

  it("two devices creating the same run ID get one winner", async () => {
    const devices = await Promise.all([device("alice"), device("bob")]);
    for (let round = 0; round < 5; round++) {
      const request = newRun();
      const answers = await Promise.all(
        devices.map(({ token }) =>
          send(token, {
            ...request,
            events: request.events.map((item) => ({
              ...item,
              id: randomUUID(),
            })),
          }),
        ),
      );
      expect(answers.map(({ http }) => http).sort()).toEqual([200, 409]);
      expect(await stored(request.run.id)).toHaveLength(5);
    }
  });

  it("a database failure stores nothing and is safe to retry", async () => {
    const { token } = await device();
    const request = newRun();
    const id = request.run.id;
    await database.pool.query(
      `ALTER TABLE events ADD CONSTRAINT lab CHECK (session_id <> '${id}' OR seq < 5)`,
    );
    const failed = await send(token, request);
    expect(failed).toEqual({
      http: 500,
      body: { error: "Internal server error" },
    });
    expect(await session(id)).toBeUndefined();
    await database.pool.query("ALTER TABLE events DROP CONSTRAINT lab");
    expect((await send(token, request)).body["accepted"]).toBe(5);
  });

  it("limits each device, and logs outcomes without content", async () => {
    const { token } = await device();
    const other = await device();
    const request = newRun(1);
    await send(token, request);
    const [record] = api.logs
      .records("events ingested")
      .filter((item) => item["runId"] === request.run.id);
    expect(record).toMatchObject({
      ...{ outcome: "committed", accepted: 1, duplicates: 0 },
      requestId: expect.stringMatching(/^[\da-f-]{36}$/u) as string,
    });
    expect(JSON.stringify(record)).not.toContain(request.run.agentSessionId);

    let last = 200;
    for (let count = 0; count < 260 && last === 200; count++)
      last = (await send(token, request)).http;
    expect(last).toBe(429);
    const limited = await api.post(paths.events, request, api.bearer(token));
    expect(Number(limited.headers.get("retry-after"))).toBeGreaterThan(0);
    expect((await send(other.token, newRun())).http).toBe(200);
  });

  it("finds rows by owner only through the verified device", async () => {
    const { token, id } = await device("carol");
    const request = newRun();
    await send(token, request);
    const [owner] = await database.db
      .select({ clerk: schema.users.clerkUserId })
      .from(schema.sessions)
      .innerJoin(
        schema.devices,
        eq(schema.sessions.deviceId, schema.devices.id),
      )
      .innerJoin(schema.users, eq(schema.devices.userId, schema.users.id))
      .where(
        and(eq(schema.sessions.id, request.run.id), eq(schema.devices.id, id)),
      );
    expect(owner?.clerk).toBe("carol");
  });

  describe("a conversation that goes on", () => {
    const resumed = (seq: number, since: number, changes = {}) => {
      const body = { type: "tracking.resumed" as const, since: at(since) };
      const made = event(seq, {
        event: { ...body, after: "session_ended" },
        ...{ status: "idle", occurredAt: at(100 + seq), ...changes },
      });
      delete made.hook;
      return made;
    };
    const over = (seq: number, seconds = seq) =>
      event(seq, {
        ...{ status: "ended", occurredAt: at(seconds) },
        event: { type: "session.ended" },
      });
    const at0 = (seconds: number) => new Date(at(seconds));
    async function machine() {
      const own = await device();
      const principal = await api.auth.devices.authenticate(own.token);
      const ask = (request: IngestRequest, runId?: string) =>
        api.auth.ingestion.continueRun(principal, {
          ...{ v: 1, agent: request.run.agent },
          agentSessionId: request.run.agentSessionId,
          ...(runId ? { runId } : {}),
        });
      return { ...own, principal, ask };
    }

    it("keeps its run, its start and its order", async () => {
      const { token } = await machine();
      const request = newRun(2);
      request.events.push(over(3));
      await send(token, request);
      await end(token, request.run.id, "session_ended");
      const before = await session(request.run.id);

      const more = {
        ...request,
        events: [
          resumed(4, 3),
          event(5, { occurredAt: at(105), status: "working" }),
        ],
      };
      // Sent twice at once, as after a lost answer.
      const answers = await Promise.all([send(token, more), send(token, more)]);
      expect(
        answers.map(({ body }) => [body["status"], body["accepted"]]).sort(),
      ).toEqual([
        ["committed", 0],
        ["committed", 2],
      ]);
      const after = await session(request.run.id);
      expect(after).toMatchObject({
        ...{ status: "working", endedAt: null },
        ...{ trackingEndedAt: null, endReason: null },
        ...{ startedAt: before?.startedAt, id: before?.id },
      });
      const rows = await stored(request.run.id);
      expect(rows.map(({ seq }) => seq)).toEqual([1n, 2n, 3n, 4n, 5n]);

      // The report of the earlier end took very long. It changes nothing.
      expect((await end(token, request.run.id, "expired")).body).toEqual({
        status: "ended",
      });
      expect((await session(request.run.id))?.trackingEndedAt).toBeNull();
      await send(token, request);
      expect((await session(request.run.id))?.status).toBe("working");
      // The next real end counts again.
      await call(paths.endRun, token, {
        ...{ v: 1, runId: request.run.id, endedAt: at(200) },
        reason: "daemon_stopped",
      });
      expect(await session(request.run.id)).toMatchObject({
        ...{ endReason: "daemon_stopped", trackingEndedAt: at0(200) },
      });
    });

    it("may end and go on in one delivery, and never without the marker", async () => {
      const { token } = await machine();
      const request = newRun(2);
      request.events.push(over(3), resumed(4, 3), event(5), over(6, 200));
      expect((await send(token, request)).body).toMatchObject({ accepted: 6 });
      expect(await session(request.run.id)).toMatchObject({
        ...{ status: "ended", endedAt: at0(200) },
      });
      for (const next of [event(7), over(7), { ...resumed(7, 6), seq: "8" }])
        expect((await send(token, { ...request, events: [next] })).http).toBe(
          409,
        );
      // Nobody begins a history with a resumption.
      const strange = newRun(1);
      strange.events = [{ ...resumed(1, 0) }];
      expect((await send(token, strange)).http).toBe(400);
      const forged = { ...resumed(7, 6), hook: "SessionStart" };
      expect((await send(token, { ...request, events: [forged] })).http).toBe(
        400,
      );
    });

    it("is found by its machine only, and then closed for what was under way", async () => {
      const [own, other] = [await machine(), await machine()];
      const request = newRun(3);
      expect(await own.ask(request)).toEqual({ status: "none" });
      await send(own.token, part(request, 0, 2));
      expect(await other.ask(request)).toEqual({ status: "none" });
      expect(await other.ask(request, request.run.id)).toEqual({
        status: "none",
      });
      expect((await session(request.run.id))?.trackingEndedAt).toBeNull();

      const found = await own.ask(request);
      expect(found).toEqual({
        ...{ status: "found", runId: request.run.id, startedAt: at(0) },
        ...{ lastSeq: "2", lastEventAt: at(2), endReason: "resumed" },
      });
      expect(await own.ask(request)).toEqual(found);
      expect((await send(own.token, request)).body["reason"]).toBe(
        "run_closed",
      );
      expect(
        (await send(own.token, { ...request, events: [resumed(3, 2)] })).body,
      ).toMatchObject({ status: "committed", committedSeq: "3" });
      expect(
        await own.ask({ ...request, run: { ...request.run, agent: "codex" } }),
      ).toEqual({ status: "none" });
    });

    it("is not guessed when older versions made several runs of it", async () => {
      const { token, ask } = await machine();
      const [one, two] = [newRun(1), newRun(2)];
      two.run.agentSessionId = one.run.agentSessionId;
      for (const request of [one, two]) await send(token, request);
      const answer = await ask(one);
      expect(answer).toMatchObject({ status: "several" });
      const ids = answer.status === "several" ? answer.runs : [];
      expect(new Set(ids.map(({ runId }) => runId))).toEqual(
        new Set([one.run.id, two.run.id]),
      );
      // Asking changes nothing before somebody has chosen.
      for (const { run } of [one, two])
        expect((await session(run.id))?.trackingEndedAt).toBeNull();
      expect(await ask(one, two.run.id)).toMatchObject({
        ...{ status: "found", runId: two.run.id, lastSeq: "2" },
      });
      expect((await session(one.run.id))?.trackingEndedAt).toBeNull();
      expect(await ask(one, randomUUID())).toEqual({ status: "none" });
    });
  });
});
