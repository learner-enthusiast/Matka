import { randomUUID } from "node:crypto";
import type { DatabaseHandle } from "@matka/db";
import { eq, schema, sql } from "@matka/db/testing";
import type { CommandSubmission } from "@matka/protocol";
import { BatchProducer, CommandProducer } from "@matka/queue";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { listenToOthers } from "../src/realtime/notices.ts";
import { batchOf, cuttable, redisUrl } from "./helpers/batches.ts";
import { device, until } from "./helpers/device.ts";
import {
  buildHarness,
  disposableDatabase,
  postgresReady,
} from "./helpers/harness.ts";
import { linkSocket } from "./helpers/link.ts";
import { captureLogs } from "./helpers/logs.ts";
import { bash, machine, spoken } from "./helpers/machine.ts";

const { startWorker } = (await import(
  new URL("../../worker/dist/worker.js", import.meta.url).href
)) as typeof import("../../worker/src/worker.ts");

const { LogStore } = (await import(
  new URL("../../cli/dist/logs/store.js", import.meta.url).href
)) as typeof import("../../cli/src/logs/store.ts");
const { Runs } = (await import(
  new URL("../../cli/dist/runtime/runs.js", import.meta.url).href
)) as typeof import("../../cli/src/runtime/runs.ts");

const ready = (await postgresReady()) && redisUrl !== undefined;
const approve = { kind: "permission", action: "approve" } as const;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * The people's API and the machines' gateway run apart here, so the only way
 * from one to the other is PostgreSQL, the relay and the queue.
 */
describe.runIf(ready)("commands on their way to a machine", () => {
  let database: DatabaseHandle;
  let connectionString: string;
  let cleanup: () => Promise<void>;
  let api: ReturnType<typeof buildHarness>;
  const open: { close: () => unknown }[] = [];
  let people = 0;
  beforeAll(async () => {
    ({ database, cleanup, connectionString } = await disposableDatabase());
    api = buildHarness(database);
  });
  afterEach(async () => {
    for (const one of open.splice(0).reverse()) await one.close();
  });
  afterAll(() => cleanup());

  async function world(redis = redisUrl ?? "") {
    const prefix = `test-${randomUUID().slice(0, 8)}`;
    const batches = new BatchProducer({ url: redis, prefix });
    const producer = new CommandProducer({ url: redis, prefix });
    open.push(batches, producer);
    const logs = captureLogs();
    const worker = async (options = {}) => {
      const made = startWorker({
        ...{ db: database.db, logger: logs.logger, connectionString, prefix },
        ...{ redisUrl: redis, sweepMs: 100 },
        concurrency: { commands: 2, critical: 1, events: 1, terminal: 1 },
        ...options,
      });
      open.push({ close: () => made.close(true) });
      await made.ready();
      return made;
    };
    const gateway = async (options = {}, isDeaf = false) => {
      const other = buildHarness(database, {}, undefined, undefined, batches);
      // As if every notice of a change was lost. Only the relay is left.
      if (isDeaf) other.auth.signals.hear = () => undefined;
      const notices = listenToOthers(connectionString, other.auth);
      open.push(notices);
      await notices.ready();
      const server = await other.listen(options);
      open.push(server);
      return server;
    };
    await vi.waitFor(() => producer.counts(), { timeout: 10_000 });
    return { producer, worker, gateway, logs };
  }
  async function asking() {
    const owner = `commander${String(people++)}`;
    const mine = await device(api, owner);
    await mine.remote(true);
    const question = await mine.ask({ ttlSeconds: 600 });
    const person = api.human(owner);
    const input = {
      ...{ id: question.id, sessionId: question.runId, decision: approve },
    };
    const [row] = await database.db
      .select()
      .from(schema.devices)
      .where(eq(schema.devices.id, mine.deviceId));
    return {
      ...{ mine, question, person, input, userId: row?.userId ?? "" },
      decide: () => person.interventions.decide.mutate(input),
      state: async () =>
        (await person.interventions.get.query({ id: question.id })).state,
      /** As if the answer was given a while ago and its notice was lost. */
      age: () =>
        database.db
          .update(schema.pendingInputs)
          .set({
            createdAt: sql`now() - interval '2 minutes'`,
            answeredAt: sql`now() - interval '1 minute'`,
          })
          .where(eq(schema.pendingInputs.id, question.id)),
    };
  }
  async function connect(server: { origin: string }, token: string) {
    const socket = await linkSocket(server.origin, token);
    open.push(socket);
    return socket;
  }

  it("reach the connection in another process", async () => {
    const { worker, gateway } = await world();
    await worker();
    const { mine, question, decide, state } = await asking();
    const socket = await connect(await gateway(), mine.token);
    await decide();
    await until(() => socket.commands().length === 1);
    expect(socket.commands()[0]?.command.commandId).toBe(question.id);
    await socket.call("report", {
      ...{ v: 1, id: question.id, outcome: "received" },
    });
    expect(await state()).toBe("received");
    await pause(400);
    expect(socket.commands()).toHaveLength(1);
  });

  it("committed while no worker ran are found by the next one", async () => {
    const { worker, gateway } = await world();
    const { mine, decide, state, age } = await asking();
    const socket = await connect(await gateway({}, true), mine.token);
    await decide();
    await pause(200);
    expect(socket.commands()).toEqual([]);
    expect(await state()).toBe("submitted");
    await age();
    await worker();
    await until(() => socket.commands().length === 1);
  });

  it("survive an outage of Redis, in the database", async () => {
    const wire = await cuttable(redisUrl ?? "");
    open.push(wire);
    const { worker, gateway, producer } = await world(wire.url);
    await worker();
    const { mine, decide, age } = await asking();
    const socket = await connect(await gateway({}, true), mine.token);
    wire.cut();
    await until(
      async () =>
        !(await producer.deliver({
          ...{ deviceId: randomUUID(), commandId: randomUUID() },
        })),
    );
    // The person's answer is stored without Redis.
    expect((await decide()).status).toBe("recorded");
    await age();
    await pause(300);
    expect(socket.commands()).toEqual([]);
    wire.restore();
    await until(() => socket.commands().length === 1);
  });

  it("for a machine that is away occupy no worker, and wait for it", async () => {
    const { worker, gateway, producer } = await world();
    await worker();
    const server = await gateway();
    const away = await Promise.all(Array.from({ length: 6 }, () => asking()));
    for (const one of away) await one.decide();
    await until(async () => {
      const { delivery } = await producer.counts();
      return !delivery?.["waiting"] && !delivery?.["active"];
    });
    // Others are served meanwhile.
    const here = await asking();
    const socket = await connect(server, here.mine.token);
    await here.decide();
    await until(() => socket.commands().length === 1);
    for (const one of away) expect(await one.state()).toBe("submitted");
    const [first] = away;
    if (!first) throw new Error("nobody");
    const late = await connect(server, first.mine.token);
    late.sync();
    await until(() => late.commands().length === 1);
    expect(late.commands()[0]?.command.commandId).toBe(first.question.id);
  });

  it("are repeated by several workers without a flood", async () => {
    const { worker, gateway } = await world();
    await Promise.all([worker(), worker(), worker()]);
    const { mine, decide, age } = await asking();
    // The gateway repeats three times, then only the relay does.
    const server = await gateway({ receiptMs: 50 });
    const socket = await connect(server, mine.token);
    await decide();
    await age();
    await pause(1_500);
    const { length } = socket.commands();
    expect(length).toBeGreaterThanOrEqual(3);
    expect(length).toBeLessThanOrEqual(9);
    const ids = socket.commands().map(({ command }) => command.commandId);
    expect(new Set(ids).size).toBe(1);
  });

  it("submitted to the queue are stored once, with every right checked", async () => {
    const { worker, producer } = await world();
    const { input, userId, state } = await asking();
    const other = await asking();
    const submission = (
      changes: Partial<CommandSubmission> = {},
    ): CommandSubmission => ({
      ...{ v: 1, id: randomUUID(), actor: { kind: "human", userId } },
      ...{ request: { type: "answer", input }, ...changes },
    });
    const good = submission();
    // Queued means nothing more than that.
    expect(await producer.submit(good)).toBe("queued");
    expect(await producer.submit(good)).toBe("queued");
    expect(await state()).toBe("waiting");
    expect(
      await producer.submit({
        ...good,
        request: {
          type: "answer",
          input: { ...input, decision: { ...approve, action: "deny" } },
        },
      }),
    ).toBe("conflict");
    await worker();
    await until(async () => (await state()) === "submitted");

    const foreign = submission({
      actor: { kind: "human", userId: other.userId },
    });
    await producer.submit(foreign);
    await until(async () => {
      const answer = await producer.submit(foreign);
      return typeof answer === "object" && answer.refused === "not_found";
    });
    const withoutScope = submission({
      actor: {
        ...{ kind: "connection", connectionId: randomUUID(), userId },
        ...{ name: "agent", scopes: [] },
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      },
    });
    await producer.submit(withoutScope);
    await until(async () => {
      const answer = await producer.submit(withoutScope);
      return typeof answer === "object" && answer.refused === "not_allowed";
    });
  });

  it("are not held up by a flood of terminal output or events", async () => {
    const { worker, gateway } = await world();
    await worker();
    const { mine, question, decide, state } = await asking();
    const socket = await connect(await gateway(), mine.token);
    const body = "x".repeat(200_000);
    // Refused in the end, but the gateway has to read all of it.
    for (let n = 0; n < 40; n++) socket.say(batchOf("terminal", { body }));
    const started = performance.now();
    await decide();
    await until(() => socket.commands().length === 1);
    await socket.call("report", {
      ...{ v: 1, id: question.id, outcome: "received" },
    });
    expect(performance.now() - started).toBeLessThan(3_000);
    expect(await state()).toBe("received");
    expect(socket.closed()).toBeUndefined();
  });

  it("one connection carries output, events and answers of a real daemon", async () => {
    const { worker, gateway } = await world();
    let current = await worker();
    const server = await gateway();
    const owner = `whole${String(people++)}`;
    const mine = await machine(api, server.origin, owner);
    open.push({ close: () => mine.stop() });
    const person = api.human(owner);
    await person.sessions.setLogSettings.mutate({
      ...{ terminalOutput: true, retentionDays: 30 },
    });
    const [runs, kept] = [new Runs(mine.home), new LogStore(mine.home)];
    open.push(runs, kept);
    const { id } = runs.create("claude_code");
    runs.running(id);
    kept.keep(id, { columns: 80, rows: 24 });
    kept.claim(id, "r", process.pid);
    const session = randomUUID();
    await mine.hook(
      ...(["claude_code", "SessionStart", session] as const),
      ...([{ source: "startup" }, id] as const),
    );
    const selector = { id: session };
    const { destination } = mine;
    await mine.client.request("share", { selector, destination });
    await mine.client.request("remote", { selector, destination });
    const print = (text: string) =>
      kept.append(id, "r", { text, received: 0, generation: 1 });
    await mine.client.request("upload", { run: id, destination });
    print("first line\n");
    const runId = (await mine.runId(session)) ?? "";
    const text = async () =>
      JSON.stringify(
        await person.sessions.terminal
          .query({ sessionId: runId })
          // The machine may still be about to register the session.
          .catch(() => ""),
      );
    await until(async () => (await text()).includes("first line"));

    // The worker dies, and what is printed meanwhile is late but not lost.
    await current.close(true);
    print("while nobody stored\n");
    server.cut();
    await mine.hook("claude_code", "UserPromptSubmit", session, {
      prompt: "work",
    });
    current = await worker();
    await until(async () => (await text()).includes("while nobody stored"));
    expect((await text()).split("first line")).toHaveLength(2);

    const asked = mine.ask("claude_code", session, bash("ls"));
    const [item] = await until(async () => {
      const { items } = await person.interventions.list.query({});
      return items.length === 1 && items;
    });
    if (!item) throw new Error("No question");
    await person.interventions.decide.mutate({
      ...{ id: item.id, sessionId: item.sessionId, decision: approve },
    });
    expect(spoken(await asked)?.behavior).toBe("allow");
    expect(server.sockets.size()).toBe(1);
    expect((await mine.status()).link.reconnects).toBe(1);
    // The daemon confirmed all of it to itself, too.
    await until(async () => (await mine.status()).sync.queued === 0);
  });
});
