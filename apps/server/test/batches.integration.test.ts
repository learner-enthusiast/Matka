import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectDatabase, type DatabaseHandle } from "@matka/db";
import { eq, schema } from "@matka/db/testing";
import {
  isSafeTerminalText,
  type Batch,
  type BatchReply,
  type BatchRequest,
  type IngestRequest,
} from "@matka/protocol";
import { BatchWorkers } from "@matka/queue";
import {
  BatchService,
  TerminalService,
  type DevicePrincipal,
} from "@matka/services/auth";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import type { BatchLink } from "../../cli/src/logs/delivery.ts";
import {
  batchOf,
  batchWorld,
  cuttable,
  redisUrl,
  terminalStream,
} from "./helpers/batches.ts";
import {
  buildHarness,
  disposableDatabase,
  postgresReady,
} from "./helpers/harness.ts";
import { machine } from "./helpers/machine.ts";

// Tests use the CLI and the worker as they are built.
const { LogDelivery } = (await import(
  new URL("../../cli/dist/logs/delivery.js", import.meta.url).href
)) as typeof import("../../cli/src/logs/delivery.ts");
const { Runs } = (await import(
  new URL("../../cli/dist/runtime/runs.js", import.meta.url).href
)) as typeof import("../../cli/src/runtime/runs.ts");
const { LogStore, logAccount } = (await import(
  new URL("../../cli/dist/logs/store.js", import.meta.url).href
)) as typeof import("../../cli/src/logs/store.ts");

const ready = (await postgresReady()) && redisUrl !== undefined;
const soon = { timeout: 10_000, interval: 10 };

describe.runIf(ready)("batches with Redis and PostgreSQL", () => {
  let database: DatabaseHandle;
  let connectionString: string;
  let cleanup: () => Promise<void>;
  let api: ReturnType<typeof buildHarness>;
  const open: { close: () => unknown }[] = [];
  beforeAll(async () => {
    ({ database, cleanup, connectionString } = await disposableDatabase());
    api = buildHarness(database);
  });
  afterEach(async () => {
    for (const one of open.splice(0).reverse()) await one.close();
  });
  afterAll(() => cleanup());

  type WorldOptions = Partial<Parameters<typeof batchWorld>[0]>;
  async function world(options: WorldOptions = {}) {
    const made = batchWorld({ database, connectionString, ...options });
    open.push(made);
    await made.listening;
    // The first command would otherwise find Redis not connected yet.
    await vi.waitFor(() => made.producer.counts(), soon);
    return made;
  }

  let people = 0;
  /** Someone with a paired machine, who accepts terminal output or not. */
  async function person(accepts = true) {
    const name = `batcher${String(people++)}`;
    const { token } = await api.pair(name);
    const principal = await api.auth.devices.authenticate(token);
    if (accepts)
      await api.human(name).sessions.setLogSettings.mutate({
        ...{ terminalOutput: true, retentionDays: 30 },
      });
    return { ...{ name, token, principal }, client: api.human(name) };
  }
  function events(runId = randomUUID(), count = 3): IngestRequest {
    const at = new Date(Date.UTC(2026, 0, 1)).toISOString();
    return {
      v: 1,
      run: {
        ...{ id: runId, agent: "codex", agentSessionId: randomUUID() },
        startedAt: at,
      },
      events: Array.from({ length: count }, (_, index) => ({
        ...{ id: randomUUID(), seq: String(index + 1), occurredAt: at },
        status: "working" as const,
        event: {
          type: index ? ("prompt.submitted" as const) : "tracking.started",
        },
      })),
    };
  }
  /** A shared run, stored the way it is today. */
  async function sharedRun(principal: DevicePrincipal) {
    const request = events();
    await api.auth.ingestion.ingest(principal, request);
    return request.run.id;
  }
  const rows = (runId: string) =>
    database.db
      .select()
      .from(schema.transcriptEntries)
      .where(eq(schema.transcriptEntries.sessionId, runId))
      .orderBy(schema.transcriptEntries.seq);

  it("stores terminal output and events, and says so after the commit", async () => {
    const { client, principal } = await person();
    const runId = await sharedRun(principal);
    const made = await world();
    await made.worker();
    const machine = made.connect(principal);
    const stream = terminalStream(runId);
    const batch = stream.batch(
      { text: "SENT-MARK \u001b[1mbold\r\n" },
      { gap: 7 },
    );
    expect(await machine.say(batch)).toBe("batch_accepted");
    await vi.waitFor(() => {
      expect(machine.about(batch.id)).toEqual([
        ...["batch_accepted", "batch_persisted"],
      ]);
    }, soon);
    const page = await client.sessions.terminal.query({ sessionId: runId });
    expect(page).toMatchObject({ more: false, collecting: true });
    expect(page.items).toMatchObject([
      {
        streamId: stream.stream.id,
        records: [
          { kind: "output", text: "SENT-MARK \u001b[1mbold\r\n" },
          { kind: "gap", bytes: 7 },
        ],
      },
    ]);
    // Events use the same way, and keep their own table.
    const request = events();
    const second = batchOf("events", request);
    await machine.say(second);
    await vi.waitFor(() => {
      expect(machine.about(second.id)).toContain("batch_persisted");
    }, soon);
    const { items } = await client.sessions.events.query({
      ...{ sessionId: request.run.id, limit: 10 },
    });
    expect(items).toHaveLength(3);
    // Neither the logs nor the queue keep what was printed.
    expect(made.logs.lines.join("")).toContain("batch processed");
    expect(made.logs.lines.join("")).not.toContain("SENT-MARK");
    expect(await made.producer.counts()).toMatchObject({
      terminal: { bytes: 0, waiting: 0, failed: 0 },
      events: { bytes: 0 },
    });
  });

  it("repeats change nothing, and other content under the same ID is refused", async () => {
    const { principal } = await person();
    const runId = await sharedRun(principal);
    const made = await world();
    const machine = made.connect(principal);
    const stream = terminalStream(runId);
    const batch = stream.batch({ text: "once" });
    const forged: Batch = {
      ...batchOf("terminal", terminalStream(runId).content({ text: "other" })),
      id: batch.id,
    };
    const status = stream.status(batch);
    expect(await machine.say(status)).toBe("batch_unknown");
    // No worker runs yet, so it stays in the queue.
    expect(await machine.say(batch)).toBe("batch_accepted");
    expect(await machine.say(batch)).toBe("batch_accepted");
    expect(await machine.say(status)).toBe("batch_accepted");
    expect(await machine.say(forged)).toBe("batch_rejected:conflict");
    expect(await machine.say({ ...status, digest: forged.digest })).toBe(
      "batch_rejected:conflict",
    );
    expect((await made.producer.counts())["terminal"]).toMatchObject({
      waiting: 1,
    });
    await made.worker();
    await vi.waitFor(async () => {
      expect(await machine.say(status)).toBe("batch_persisted");
    }, soon);
    // The queue has forgotten it. PostgreSQL has not.
    const isEmpty = async () => {
      expect((await made.producer.counts())["terminal"]).toMatchObject({
        ...{ waiting: 0, active: 0, delayed: 0 },
      });
    };
    await vi.waitFor(isEmpty, soon);
    await machine.say(batch);
    await vi.waitFor(isEmpty, soon);
    await machine.say(forged);
    await vi.waitFor(() => {
      expect(machine.about(batch.id).at(-1)).toBe("batch_rejected:conflict");
    }, soon);
    // The refused copy stays in the queue, but does not decide about this one.
    expect(await machine.say(batch)).toBe("batch_persisted");
    expect(await rows(runId)).toHaveLength(1);
    expect(await machine.receive({ type: "batch" })).toBe(false);
    expect(await machine.say({ ...batch, body: batch.body + " " })).toBe(
      "batch_rejected:digest_mismatch",
    );
    expect(await machine.say(batchOf("terminal", { v: 1 }))).toBe(
      "batch_rejected:invalid",
    );
    const unsafe = terminalStream(runId).batch({
      text: "\u001b]52;c;eA==\u0007",
    });
    expect(await machine.say(unsafe)).toBe("batch_rejected:invalid");
  });

  it("belongs to one person and one machine", async () => {
    const [alice, mallory] = [await person(), await person()];
    const runId = await sharedRun(alice.principal);
    const made = await world({ queue: { attempts: 1 } });
    await made.worker();
    const [hers, theirs] = [
      made.connect(alice.principal),
      made.connect(mallory.principal),
    ];
    const stream = terminalStream(runId);
    const batch = stream.batch({ text: "private" });
    await hers.say(batch);
    await vi.waitFor(() => {
      expect(hers.about(batch.id)).toContain("batch_persisted");
    }, soon);
    // The very same message from another machine finds and changes nothing.
    expect(await theirs.say(stream.status(batch))).toBe("batch_unknown");
    // The same as for a run that does not exist, and nothing is queued.
    const unknown = terminalStream(randomUUID()).batch({ text: "x" });
    const foreign = terminalStream(runId).batch({ text: "injected" });
    for (const one of [batch, unknown, foreign])
      expect(await theirs.say(one)).toBe("batch_retry:unknown_run");
    // The worker checks it again, for whatever got into the queue.
    const { deviceId, credentialId, userId } = mallory.principal;
    for (const { id, digest, kind, body } of [batch, foreign])
      await made.producer.enqueue({
        ...{ v: 1, device: { deviceId, credentialId, userId } },
        ...{ id, digest, kind, runId, body },
      });
    await vi.waitFor(async () => {
      expect((await made.producer.counts())["terminal"]).toMatchObject({
        failed: 2,
      });
    }, soon);
    expect(theirs.about(foreign.id)).toEqual(["batch_retry:unknown_run"]);
    expect(theirs.about(batch.id)).not.toContain("batch_persisted");
    expect(hers.replies).toHaveLength(2);
    expect(await rows(runId)).toHaveLength(1);
    const { items } = await alice.client.sessions.terminal.query({
      sessionId: runId,
    });
    for (const input of [
      { sessionId: runId },
      { sessionId: runId, before: items[0]?.cursor },
      { sessionId: randomUUID() },
    ])
      await expect(
        mallory.client.sessions.terminal.query(input),
      ).rejects.toMatchObject({ data: { code: "NOT_FOUND" } });
    await expect(
      mallory.client.sessions.removeTerminal.mutate({ sessionId: runId }),
    ).rejects.toMatchObject({ data: { code: "NOT_FOUND" } });
    // Nor can one machine use up the ID of another's batch.
    const own = await sharedRun(mallory.principal);
    const same = {
      ...terminalStream(own).batch({ text: "x" }),
      id: foreign.id,
    };
    const service = new BatchService(database.db);
    for (const [who, one] of [
      [mallory, same],
      [alice, stream.batch({ text: "next" })],
    ] as const)
      expect(
        await service.store(who.principal, { ...one, id: foreign.id }),
      ).toEqual({ status: "persisted" });
    // A cursor holds a position only, so it opens nothing in another run.
    expect(
      await mallory.client.sessions.terminal.query({
        ...{ sessionId: own, after: items[0]?.cursor },
      }),
    ).toMatchObject({ items: [], more: false });
  });

  it("needs consent when it arrives and again when it is stored", async () => {
    const { client, principal, token } = await person(false);
    const runId = await sharedRun(principal);
    const made = await world();
    const machine = made.connect(principal);
    const stream = terminalStream(runId);
    const first = stream.batch({ text: "too early" });
    expect(await machine.say(first)).toBe("batch_rejected:not_allowed");

    const settings = { terminalOutput: true, retentionDays: 7 };
    await client.sessions.setLogSettings.mutate(settings);
    expect(await client.sessions.logSettings.query()).toEqual(settings);
    const batch = terminalStream(runId).batch({ text: "CHANGED-MIND" });
    expect(await machine.say(batch)).toBe("batch_accepted");
    await client.sessions.setLogSettings.mutate({
      ...{ ...settings, terminalOutput: false },
    });
    await made.worker();
    await vi.waitFor(() => {
      expect(machine.about(batch.id).at(-1)).toBe("batch_rejected:not_allowed");
    }, soon);
    // A refusal is remembered, but its content is not.
    await vi.waitFor(async () => {
      expect(await made.producer.counts()).toMatchObject({
        terminal: { failed: 1, bytes: 0 },
      });
    }, soon);
    expect(await machine.say(stream.status(batch))).toBe(
      "batch_rejected:not_allowed",
    );

    // Withdrawn for this run only, while it was still on its way.
    await client.sessions.setLogSettings.mutate(settings);
    await api.auth.ingestion.endRun(principal, {
      ...{ v: 1, runId, endedAt: "2026-01-01T01:00:00.000Z" },
      reason: "unshared",
    });
    const late = terminalStream(runId).batch({ text: "late" });
    await machine.say(late);
    await vi.waitFor(() => {
      expect(machine.about(late.id).at(-1)).toBe("batch_rejected:not_allowed");
    }, soon);

    const other = terminalStream(await sharedRun(principal));
    await api.logout(token);
    const revoked = other.batch({ text: "revoked" });
    expect(await machine.say(revoked)).toBe("batch_rejected:unauthorized");
    expect(await rows(runId)).toEqual([]);
  });

  it("goes on without bringing back what was withdrawn", async () => {
    const { principal } = await person();
    const service = new BatchService(database.db);
    const store = (batch: Batch) => service.store(principal, batch);
    const refused = { status: "rejected", reason: "not_allowed" };
    const outcomes = [];
    for (const reason of ["session_ended", "unshared"] as const) {
      const request = events();
      const { id: runId } = request.run;
      await api.auth.ingestion.ingest(principal, request);
      // Printed before the end, and still under way when it goes on.
      const before = terminalStream(runId).batch({ text: "before" });
      const endedAt = "2026-01-01T01:00:00.000Z";
      await api.auth.ingestion.endRun(principal, {
        ...{ v: 1, runId, endedAt, reason },
      });
      const occurredAt = "2026-01-01T02:00:00.000Z";
      await api.auth.ingestion.ingest(principal, {
        ...request,
        events: [
          {
            ...{ id: randomUUID(), seq: "4", occurredAt, status: "idle" },
            event: { type: "tracking.resumed", since: endedAt, after: reason },
          },
        ],
      });
      const next = terminalStream(runId, 2);
      next.stream.startedAt = "2026-01-01T03:00:00.000Z";
      outcomes.push([
        await store(before),
        await store(next.batch({ text: "after" })),
      ]);
    }
    const persisted = { status: "persisted" };
    expect(outcomes).toEqual([
      [persisted, persisted],
      [refused, persisted],
    ]);
  });

  it("accepts a stream in order only", async () => {
    const { principal } = await person();
    const runId = await sharedRun(principal);
    const service = new BatchService(database.db);
    const stream = terminalStream(runId);
    const [one, two, three] = [
      stream.batch({ text: "größe" }),
      stream.batch({ text: "two" }),
      stream.batch({ text: "three" }, { end: true }),
    ];
    const store = (batch: Batch) => service.store(principal, batch);
    const refused = (reason: string) => ({ status: "rejected", reason });
    expect(await store(two)).toEqual(refused("gap"));
    expect(await store(one)).toEqual({ status: "persisted" });
    expect(await store(three)).toEqual(refused("gap"));
    // Both want to be the next one at the same moment.
    const rival = batchOf(
      "terminal",
      JSON.parse(two.body.replace("two", "2!!")),
    );
    const outcomes = await Promise.all([store(two), store(rival), store(two)]);
    expect(outcomes.filter(({ status }) => status === "rejected").length).toBe(
      outcomes[1]?.status === "rejected" ? 1 : 2,
    );
    const wrongOffset = JSON.parse(three.body) as {
      records: { offset: number }[];
    };
    for (const record of wrongOffset.records) record.offset += 1;
    expect(await store(batchOf("terminal", wrongOffset))).toEqual(
      refused("conflict"),
    );
    const stale = JSON.parse(three.body) as { stream: { generation: number } };
    stale.stream.generation = 2;
    expect(await store(batchOf("terminal", stale))).toEqual(
      refused("conflict"),
    );
    expect(await store(three)).toEqual({ status: "persisted" });
    expect(await store(stream.batch({ text: "after the end" }))).toEqual(
      refused("run_closed"),
    );
    expect(await rows(runId)).toHaveLength(3);
    // A run that the server has not heard of yet may still arrive.
    expect(
      await store(terminalStream(randomUUID()).batch({ text: "x" })),
    ).toEqual({ status: "later", reason: "unknown_run" });
  });

  it("waits for a run that arrives later on another way", async () => {
    const { principal } = await person();
    const request = events();
    const made = await world();
    await made.worker();
    const machine = made.connect(principal);
    const batch = terminalStream(request.run.id).batch({ text: "early" });
    // The machine tries again soon, instead of the worker much later.
    expect(await machine.say(batch)).toBe("batch_retry:unknown_run");
    const { deviceId, credentialId, userId } = principal;
    // One that got into the queue all the same waits there.
    const { id, digest, kind, body } = batch;
    await made.producer.enqueue({
      ...{ v: 1, device: { deviceId, credentialId, userId } },
      ...{ id, digest, kind, runId: request.run.id, body },
    });
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(machine.about(batch.id)).toEqual(["batch_retry:unknown_run"]);
    await api.auth.ingestion.ingest(principal, request);
    await vi.waitFor(() => {
      expect(machine.about(batch.id)).toContain("batch_persisted");
    }, soon);
  });

  it("a full queue, a flood and a missing Redis leave it with the machine", async () => {
    const { principal } = await person();
    const runId = await sharedRun(principal);
    const redis = await cuttable(redisUrl ?? "");
    open.push(redis);
    const made = await world({
      ...{ redis: redis.url, queue: { pendingBytes: { terminal: 3_000 } } },
      ingress: { bytesPerSecond: 1_000, burstBytes: 8_000 },
    });
    const machine = made.connect(principal);
    const batches = [1, 2, 3].map(() =>
      terminalStream(runId).batch({ text: "x".repeat(1_000) }),
    );
    const said = [];
    for (const batch of batches) said.push(await machine.say(batch));
    expect(said).toEqual([
      ...["batch_accepted", "batch_accepted", "batch_retry:queue_full"],
    ]);
    const large = terminalStream(runId).batch({ text: "x".repeat(6_000) });
    expect(await machine.say(large)).toBe("batch_retry:rate_limited");
    const { retryAfterMs } = machine.replies.at(-1) as { retryAfterMs: number };
    expect(retryAfterMs).toBeGreaterThan(1_000);
    expect(retryAfterMs).toBeLessThan(8_000);

    const { principal: second } = await person();
    const other = made.connect(second);
    const own = await sharedRun(second);
    redis.cut();
    expect(await other.say(terminalStream(own).batch({ text: "x" }))).toBe(
      "batch_retry:unavailable",
    );
    redis.restore();
    await made.worker();
    // Both that Redis had are stored, and their space is free again.
    await vi.waitFor(async () => {
      expect(await made.producer.counts()).toMatchObject({
        terminal: { bytes: 0, waiting: 0 },
      });
      expect(await rows(runId)).toHaveLength(2);
    }, soon);
  });

  it("answers too many messages at once without queueing them", async () => {
    const { principal } = await person();
    const runId = await sharedRun(principal);
    const made = await world({ ingress: { inFlight: 2 } });
    const machine = made.connect(principal);
    const batches = Array.from({ length: 5 }, () =>
      terminalStream(runId).batch({ text: "x" }),
    );
    await Promise.all(batches.map((batch) => machine.receive(batch)));
    const said = batches.flatMap(({ id }) => machine.about(id));
    expect(said.filter((one) => one === "batch_retry:too_many")).toHaveLength(
      3,
    );
    expect(said.filter((one) => one === "batch_accepted")).toHaveLength(2);
  });

  it("an outage of PostgreSQL delays, and loses nothing", async () => {
    const { principal } = await person();
    const runId = await sharedRun(principal);
    const postgres = await cuttable(connectionString);
    open.push(postgres);
    const weak = await connectDatabase({
      ...{ connectionString: postgres.url, maxRetries: 1, retryDelayMs: 0 },
    });
    open.push(weak);
    const made = await world();
    const worker = await made.worker(weak.db);
    const machine = made.connect(principal);
    const batch = terminalStream(runId).batch({ text: "patient" });
    postgres.cut();
    expect(await machine.say(batch)).toBe("batch_accepted");
    await vi.waitFor(() => {
      expect(made.logs.lines.join("")).toContain("batch failed");
    }, soon);
    expect(await rows(runId)).toEqual([]);
    postgres.restore();
    await vi.waitFor(async () => {
      expect(await rows(runId)).toHaveLength(1);
      expect(machine.about(batch.id)).toContain("batch_persisted");
    }, soon);
    await worker.close();
  });

  it("a job that gave up is tried again when the machine asks", async () => {
    const { principal } = await person();
    const runId = randomUUID();
    const made = await world({ queue: { attempts: 1 } });
    await made.worker();
    const machine = made.connect(principal);
    const stream = terminalStream(runId);
    const batch = stream.batch({ text: "second chance" });
    await machine.say(batch);
    await vi.waitFor(async () => {
      expect(await machine.say(stream.status(batch))).toBe("batch_unknown");
    }, soon);
    const request = events(runId);
    await api.auth.ingestion.ingest(principal, request);
    expect(await machine.say(batch)).toBe("batch_accepted");
    await vi.waitFor(() => {
      expect(machine.about(batch.id)).toContain("batch_persisted");
    }, soon);
  });

  it("a worker that dies after the commit causes no second copy", async () => {
    const { principal } = await person();
    const runId = await sharedRun(principal);
    const made = await world();
    const machine = made.connect(principal);
    const service = new BatchService(database.db);
    let stored: () => void = () => undefined;
    const committed = new Promise<void>((resolve) => (stored = resolve));
    const dying = new BatchWorkers({
      ...{ url: redisUrl ?? "", prefix: made.prefix, stalledMs: 1_000 },
      concurrency: { critical: 1, events: 1, terminal: 1 },
      process: async ({ device, ...batch }) => {
        await service.store({ kind: "device", ...device }, batch);
        stored();
        // Killed here: committed, but nobody was told.
        return new Promise(() => undefined);
      },
    });
    const stream = terminalStream(runId);
    const batch = stream.batch({ text: "exactly once" });
    await machine.say(batch);
    await committed;
    await dying.close(true);
    expect(machine.about(batch.id)).toEqual(["batch_accepted"]);
    // Even before another worker looks at it, the receipt is there.
    expect(await machine.say(stream.status(batch))).toBe("batch_persisted");
    await made.worker(database.db, 1_000);
    await vi.waitFor(async () => {
      expect((await made.producer.counts())["terminal"]).toMatchObject({
        ...{ active: 0, waiting: 0, bytes: 0 },
      });
    }, soon);
    expect(await rows(runId)).toHaveLength(1);
  });

  it("the built worker survives a kill and stops when asked", async () => {
    const { principal } = await person();
    const runId = await sharedRun(principal);
    // The process uses the names of production, on this disposable Redis.
    const made = await world({ queue: { prefix: "matka" } });
    const machine = made.connect(principal);
    const start = async () => {
      const child = spawn(
        process.execPath,
        [new URL("../../worker/dist/main.js", import.meta.url).pathname],
        {
          env: {
            PATH: process.env["PATH"],
            ...{ DATABASE_URL: connectionString, REDIS_URL: redisUrl },
          },
          stdio: ["ignore", "pipe", "pipe"],
        },
      );
      let output = "";
      for (const stream of [child.stdout, child.stderr])
        stream.on("data", (part: Buffer) => (output += part.toString()));
      open.push({ close: () => child.kill("SIGKILL") });
      await vi.waitFor(() => {
        expect(output).toContain("worker ready");
      }, soon);
      return { child, text: () => output };
    };
    const first = await start();
    const stream = terminalStream(runId);
    const one = stream.batch({ text: "CHILD-MARK" });
    await machine.say(one);
    await vi.waitFor(() => {
      expect(machine.about(one.id)).toContain("batch_persisted");
    }, soon);
    first.child.kill("SIGKILL");
    await once(first.child, "exit");
    const two = stream.batch({ text: "while it was gone" });
    expect(await machine.say(two)).toBe("batch_accepted");
    const second = await start();
    await vi.waitFor(() => {
      expect(machine.about(two.id)).toContain("batch_persisted");
    }, soon);
    second.child.kill("SIGTERM");
    expect(await once(second.child, "exit")).toEqual([0, null]);
    const output = first.text() + second.text();
    for (const secret of ["CHILD-MARK", "matka-test"])
      expect(output).not.toContain(secret);
    expect(await rows(runId)).toHaveLength(2);
  });

  it("the machine brings back what Redis forgot", async () => {
    const { principal } = await person();
    const runId = await sharedRun(principal);
    // Another prefix is like a Redis that came back empty.
    const [before, after] = [await world(), await world()];
    const stream = terminalStream(runId);
    const batch = stream.batch({ text: "again" });
    expect(await before.connect(principal).say(batch)).toBe("batch_accepted");
    await after.worker();
    const machine = after.connect(principal);
    expect(await machine.say(stream.status(batch))).toBe("batch_unknown");
    await machine.say(batch);
    await vi.waitFor(() => {
      expect(machine.about(batch.id)).toContain("batch_persisted");
    }, soon);
    // The old queue comes back after all.
    await before.worker();
    await vi.waitFor(async () => {
      expect((await before.producer.counts())["terminal"]).toMatchObject({
        ...{ waiting: 0, active: 0 },
      });
    }, soon);
    expect(await rows(runId)).toHaveLength(1);
  });

  it("reads page by page, and forgets when it should", async () => {
    const { client, principal } = await person();
    const runId = await sharedRun(principal);
    const service = new BatchService(database.db);
    const stream = terminalStream(runId);
    const batches = [1, 2, 3, 4, 5].map((n) =>
      stream.batch({ text: `part-${String(n)}` }),
    );
    for (const batch of batches) await service.store(principal, batch);
    const read = async (input: object = {}) => {
      const page = await client.sessions.terminal.query({
        ...{ sessionId: runId, limit: 2, ...input },
      });
      const texts = page.items.flatMap(({ records }) =>
        records.map((one) => (one.kind === "output" ? one.text : one.kind)),
      );
      return { ...page, texts };
    };
    const newest = await read();
    expect([newest.texts, newest.more]).toEqual([["part-4", "part-5"], true]);
    const older = await read({ before: newest.items[0]?.cursor });
    expect(older.texts).toEqual(["part-2", "part-3"]);
    const next = await read({ after: older.items[1]?.cursor });
    expect([next.texts, next.more]).toEqual([["part-4", "part-5"], false]);
    await expect(
      read({ before: newest.items[0]?.cursor, after: older.items[0]?.cursor }),
    ).rejects.toMatchObject({ data: { code: "BAD_REQUEST" } });

    // Only what is older than this person's own choice.
    const old = new Date(Date.now() - 31 * 24 * 3_600_000);
    const entries = await rows(runId);
    for (const { id } of entries.slice(0, 2))
      await database.db
        .update(schema.transcriptEntries)
        .set({ receivedAt: old })
        .where(eq(schema.transcriptEntries.id, id));
    expect(await new TerminalService(database.db).expireDue()).toBe(2);
    expect((await rows(runId)).map(({ seq }) => seq)).toEqual([3n, 4n, 5n]);

    await client.sessions.removeTerminal.mutate({ sessionId: runId });
    const [left, ...none] = (await read()).items;
    expect(none).toEqual([]);
    expect(left).toMatchObject({ removed: true, records: [] });
    expect(
      JSON.stringify(await rows(runId), (_, value: unknown) =>
        typeof value === "bigint" ? String(value) : value,
      ),
    ).not.toContain("part-");
    // A late repeat neither fails nor brings the text back.
    for (const batch of batches)
      expect(await service.store(principal, batch)).toEqual({
        status: "persisted",
      });
    expect(await rows(runId)).toHaveLength(1);
    const more = stream.batch({ text: "goes on" });
    expect(await service.store(principal, more)).toEqual({
      status: "persisted",
    });
  });

  it("one shared run is sent, and only as long as its person agrees", async () => {
    const server = await api.listen();
    open.push(server);
    const made = await world();
    await made.worker();
    let deliver: ((reply: BatchReply) => void) | undefined;
    let sent = "";
    const mine = await machine(api, server.origin, "printer", {
      logs: (destination) => ({
        delivery: { acceptMs: 200, persistMs: 400, baseMs: 10, maxMs: 50 },
        link: {
          ...{ account: logAccount(destination), open: true },
          send(message) {
            sent += JSON.stringify(message);
            void connection.receive(message);
            return Promise.resolve(true);
          },
          listen(next) {
            deliver = (reply) => {
              next.reply(reply);
            };
            return () => (deliver = undefined);
          },
        },
      }),
    });
    open.push({ close: () => mine.stop() });
    const connection = made.ingress.connect(
      await api.auth.devices.authenticate(mine.token),
      (reply) => deliver?.(reply),
    );
    const client = api.human("printer");
    await client.sessions.setLogSettings.mutate({
      ...{ terminalOutput: true, retentionDays: 30 },
    });

    // Two agents run at once, as `matka-cli run --keep-output` starts them.
    const [runs, kept] = [new Runs(mine.home), new LogStore(mine.home)];
    open.push(runs, kept);
    const begin = async () => {
      const { id } = runs.create("claude_code");
      runs.running(id);
      kept.keep(id, { columns: 80, rows: 24 });
      kept.claim(id, "r", process.pid);
      const session = randomUUID();
      const hook = (name: string, changes = {}) =>
        mine.hook("claude_code", name, session, changes, id);
      await hook("SessionStart", { source: "startup" });
      await mine.client.request("share", {
        selector: { agent: "claude_code", id: session },
        destination: mine.destination,
      });
      const print = (text: string) =>
        kept.append(id, "r", { text, received: 0, generation: 1 });
      const shared = (await mine.runId(session)) ?? "";
      return { id, session, hook, print, shared };
    };
    const [a, b] = [await begin(), await begin()];
    const upload = (run: string) =>
      mine.client.request("upload", { run, destination: mine.destination });
    const read = async (sessionId: string) =>
      JSON.stringify(await client.sessions.terminal.query({ sessionId }));

    a.print("BEFORE-CONSENT\r\n");
    await upload(a.id);
    for (const [run, mark] of [
      [a, "MARK-A"],
      [b, "MARK-B"],
    ] as const) {
      run.print(`${mark}\r\n`);
      await mine.client.request("logged", {});
      await run.hook("UserPromptSubmit");
    }
    await vi.waitFor(async () => {
      expect(await read(a.shared)).toContain("MARK-A");
    }, soon);
    // Hooks go their own way, each to its own session.
    for (const { shared, session } of [a, b])
      await vi.waitFor(async () => {
        const { items } = await client.sessions.events.query({
          ...{ sessionId: shared, limit: 10 },
        });
        expect(items.length, session).toBeGreaterThan(1);
        expect(JSON.stringify(items)).not.toContain("MARK-");
      }, soon);
    expect(await read(b.shared)).toContain('"items":[]');
    await vi.waitFor(async () => {
      expect((await mine.status()).logs).toMatchObject({
        ...{ state: "ready", records: 0 },
      });
    }, soon);

    await mine.client.request("unupload", { run: a.id });
    a.print("AFTER-WITHDRAWAL\r\n");
    await upload(b.id);
    b.print("LATER-B\r\n");
    await mine.client.request("logged", {});
    await vi.waitFor(async () => {
      expect(await read(b.shared)).toContain("LATER-B");
    }, soon);
    // To stop sharing a session stops its output too.
    await mine.client.request("unshare", {
      selector: { agent: "claude_code", id: b.session },
    });
    b.print("AFTER-UNSHARE\r\n");
    await mine.client.request("logged", {});
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(sent).toContain("MARK-A");
    for (const secret of ["BEFORE-CONSENT", "MARK-B", "AFTER-"])
      expect(sent, secret).not.toContain(secret);
    // What was only kept here is still here.
    const local = JSON.stringify(kept.read(b.id, 0, 100));
    expect(local).toContain("MARK-B");
    expect(local).toContain("AFTER-UNSHARE");
  });

  it("a real machine store delivers everything over a very bad connection", async () => {
    const { client, principal } = await person();
    const made = await world();
    await made.worker();
    const home = mkdtempSync(join(tmpdir(), "matka-batches-"));
    const store = new LogStore(home, Date.now, { gatherMs: 5 });
    let state = 7;
    const chance = (percent: number) => {
      state = (Math.imul(state, 1_103_515_245) + 12_345) & 0x7fffffff;
      return (state >>> 8) % 100 < percent;
    };
    let listener: Parameters<BatchLink["listen"]>[0] | undefined;
    const lost = { sent: 0, replies: 0, repeated: 0 };
    const connection = made.ingress.connect(principal, (reply: BatchReply) => {
      // Both kinds of confirmation get lost, or arrive twice or late.
      if (chance(35)) lost.replies += 1;
      else {
        if (chance(20)) {
          lost.repeated += 1;
          setTimeout(() => listener?.reply(reply), 60);
        }
        setImmediate(() => listener?.reply(reply));
      }
    });
    const link: BatchLink = {
      ...{ account: "a", open: true },
      send(message: BatchRequest) {
        if (chance(20)) lost.sent += 1;
        else void connection.receive(message);
        return Promise.resolve(true);
      },
      listen(next) {
        listener = next;
        return () => (listener = undefined);
      },
    };
    const options = { acceptMs: 60, persistMs: 120, baseMs: 5, maxMs: 40 };
    const delivery = new LogDelivery({ store, link, options });
    const runs = await Promise.all(
      Array.from({ length: 6 }, async () => {
        const shared = await sharedRun(principal);
        const run = randomUUID();
        store.keep(run, { columns: 80, rows: 24 });
        store.claim(run, "r", process.pid);
        store.agree({ run, generation: 1, shared, account: "a" });
        return { run, shared, text: "" };
      }),
    );
    for (let round = 0; round < 25; round++) {
      for (const one of runs) {
        const text = `${one.run} ${String(round)} 日本語\r\n`;
        one.text += text;
        store.append(one.run, "r", { text, received: 0, generation: 1 });
      }
      delivery.wake();
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    for (const { run } of runs) store.finish(run);
    delivery.wake();
    await vi.waitFor(
      () => {
        expect(store.totals()).toMatchObject({ records: 0, streams: 0 });
      },
      { timeout: 15_000, interval: 20 },
    );
    delivery.stop();
    store.close();
    rmSync(home, { recursive: true, force: true });
    for (const { shared, text } of runs) {
      let result = "";
      let kinds: string[] = [];
      let after: string | undefined;
      for (;;) {
        const page = await client.sessions.terminal.query({
          ...{ sessionId: shared, limit: 8 },
          // From the beginning: position zero comes before every entry.
          after: after ?? Buffer.from('"0"').toString("base64url"),
        });
        for (const { records, cursor } of page.items) {
          after = cursor;
          kinds = [...kinds, ...records.map(({ kind }) => kind)];
          for (const record of records)
            if (record.kind === "output") result += record.text;
        }
        if (!page.more) break;
      }
      // Complete, in order, nothing twice, and never another run's output.
      expect(result).toBe(text);
      expect(isSafeTerminalText(result)).toBe(true);
      expect([kinds[0], kinds.at(-1)]).toEqual(["resize", "end"]);
    }
    expect(Math.min(lost.sent, lost.replies, lost.repeated)).toBeGreaterThan(0);
  });
});
