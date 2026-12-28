import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { eq, schema } from "@matka/db/testing";
import type { Batch, BatchStatus, IngestRequest } from "@matka/protocol";
import type { DevicePrincipal } from "@matka/services/auth";
import fc from "fast-check";
import {
  batchOf,
  batchWorld,
  cuttable,
  redisUrl,
  terminalStream,
} from "../../../../../apps/server/test/helpers/batches.ts";
import { until } from "../../../../../apps/server/test/helpers/device.ts";
import {
  buildHarness,
  disposableDatabase,
} from "../../../../../apps/server/test/helpers/harness.ts";
import { check, same, type Family } from "../../family.ts";

const some = <T extends string>(...values: T[]) => fc.constantFrom(...values);
const pieces = [
  ...[
    "x",
    "größe 日本語 👩‍💻\r\n",
    "\u001b[31mred\u001b[0m",
    "line\r\n".repeat(400),
  ],
  ...["'; DROP TABLE transcript_entries; --", "%s \\n {}", "y".repeat(4_000)],
] as const;
const scenarios = fc.record({
  kind: some("queue"),
  streams: fc.array(
    fc.record({
      of: some("terminal", "terminal", "terminal", "events"),
      batches: fc.array(fc.nat({ max: pieces.length - 1 }), {
        minLength: 1,
        maxLength: 5,
      }),
    }),
    { minLength: 1, maxLength: 3 },
  ),
  steps: fc.array(
    fc.oneof(
      {
        weight: 7,
        arbitrary: fc.record({
          do: some("send", "send", "ask"),
          stream: fc.nat({ max: 2 }),
        }),
      },
      {
        weight: 3,
        arbitrary: fc.record({
          do: some("forge", "steal", "send again"),
          stream: fc.nat({ max: 2 }),
        }),
      },
      {
        weight: 4,
        arbitrary: fc.record({
          do: some(
            ...["kill the workers", "start a worker", "start a worker"],
            ...["Redis forgets", "cut Redis", "restore Redis"],
            ...["reconnect", "wait", "wait"],
          ),
        }),
      },
    ),
    { minLength: 3, maxLength: 18 },
  ),
  /** How its owner says no in the end, and whether output waits then. */
  no: some("never", "settings", "unshare"),
  waits: fc.boolean(),
});
type Scenario = typeof scenarios extends fc.Arbitrary<infer T> ? T : never;

type Redis = {
  keys: (pattern: string) => Promise<string[]>;
  del: (keys: string[]) => Promise<number>;
  quit: () => Promise<unknown>;
};
/** The library that the queue uses, which is no dependency of this package. */
const { Redis: Client } = createRequire(
  new URL("../../../../../packages/queue/package.json", import.meta.url),
)("ioredis") as { Redis: new (url: string) => Redis };

type Sent = {
  batch: Batch;
  status: BatchStatus;
  text: string;
  state: "here" | "sent" | "stored";
};
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function open() {
  if (!redisUrl) throw new Error("This family needs MATKA_TEST_REDIS_URL");
  const { database, cleanup, connectionString } = await disposableDatabase();
  const harness = buildHarness(database);
  const redis = await cuttable(redisUrl);
  const admin = new Client(redisUrl);
  const world = batchWorld({ database, connectionString, redis: redis.url });
  await world.listening;
  const isReady = () =>
    until(
      () =>
        world.producer.counts().then(
          () => true,
          () => false,
        ),
      "Redis",
      10_000,
    );
  await isReady();
  const { db } = database;
  // Short, so that the work of a killed worker is soon somebody else's.
  const start = () => world.worker(db, 400);
  let workers = [await start()];
  let used = 0;
  let people = 0;
  let mine!: DevicePrincipal;
  let theirs!: DevicePrincipal;
  let owner = "";
  const allow = (terminalOutput: boolean) =>
    harness.human(owner).sessions.setLogSettings.mutate({
      ...{ terminalOutput, retentionDays: 30 },
    });
  async function next() {
    if (used++ % 20) return;
    const person = async () => {
      const name = `queued${String(++people)}`;
      const { token } = await harness.pair(name);
      await harness.human(name).sessions.setLogSettings.mutate({
        ...{ terminalOutput: true, retentionDays: 30 },
      });
      return { name, device: await harness.auth.devices.authenticate(token) };
    };
    const [me, other] = [await person(), await person()];
    [mine, theirs, owner] = [me.device, other.device, me.name];
  }

  async function build({ of, batches }: Scenario["streams"][number]) {
    const at = new Date(Date.UTC(2026, 0, 1)).toISOString();
    const run: IngestRequest["run"] = {
      ...{ id: randomUUID(), agent: "codex", agentSessionId: randomUUID() },
      startedAt: at,
    };
    const event = (seq: number): IngestRequest["events"][number] => ({
      ...{ id: randomUUID(), seq: String(seq), occurredAt: at },
      status: "working",
      event: { type: seq === 1 ? "tracking.started" : "prompt.submitted" },
    });
    const sent: Sent[] = [];
    let another: (() => Batch) | undefined;
    if (of === "events") {
      for (const [n] of batches.entries()) {
        const events = [event(n * 2 + 1), event(n * 2 + 2)];
        const batch = batchOf("events", { v: 1, run, events });
        sent.push({
          ...{ batch, text: "", state: "here" },
          status: {
            ...{ type: "batch_status", v: 1, id: batch.id },
            ...{ digest: batch.digest, runId: run.id },
            last: { kind: "events", eventId: events.at(-1)?.id ?? "" },
          },
        });
      }
    } else {
      await harness.auth.ingestion.ingest(mine, {
        ...{ v: 1, run, events: [event(1)] },
      });
      const stream = terminalStream(run.id);
      another = () => stream.batch({ text: "after a no" });
      for (const at of batches) {
        const text = pieces[at] ?? "";
        const batch = stream.batch({ text }, { gap: 3 });
        const status = stream.status(batch);
        sent.push({ ...{ batch, status, text, state: "here" } });
      }
    }
    return { of, runId: run.id, sent, another };
  }
  type Stream = Awaited<ReturnType<typeof build>>;

  const rows = (runId: string) =>
    db
      .select()
      .from(schema.transcriptEntries)
      .where(eq(schema.transcriptEntries.sessionId, runId))
      .orderBy(schema.transcriptEntries.seq);
  const events = (runId: string) =>
    db
      .select()
      .from(schema.events)
      .where(eq(schema.events.sessionId, runId))
      .orderBy(schema.events.seq);
  const countOf = async ({ of, runId }: Stream) =>
    of === "events"
      ? (await events(runId)).length / 2
      : (await rows(runId)).length;

  async function run({ streams: shapes, steps, no, waits }: Scenario) {
    await next();
    const streams: Stream[] = [];
    for (const shape of shapes) streams.push(await build(shape));
    let line = world.connect(mine);
    const foreign = world.connect(theirs);
    let isLost = false;
    /** The machine sends one batch of each stream at a time. */
    const current = ({ sent }: Stream) =>
      sent.find(({ state }) => state !== "stored");
    /**
     * Believes a receipt only when the database has the batch at that moment.
     * This is what lets a machine delete its copy.
     */
    async function look() {
      for (const stream of streams) {
        const one = current(stream);
        if (!one || !line.about(one.batch.id).includes("batch_persisted"))
          continue;
        one.state = "stored";
        const stored = stream.sent.filter(({ state }) => state === "stored");
        check(
          (await countOf(stream)) >= stored.length,
          "A receipt for something that is not stored",
        );
      }
    }
    async function say(one: Sent, message: Batch | BatchStatus) {
      const answer = await line.say(message);
      check(
        answer === undefined || !answer.startsWith("batch_rejected"),
        `A good batch was refused: ${answer ?? ""}`,
      );
      if (message.type === "batch" && answer === "batch_accepted")
        one.state = "sent";
      // Redis lost it, so the machine has to send it again.
      if (answer === "batch_unknown") one.state = "here";
      await look();
      return answer;
    }
    try {
      for (const step of steps) {
        const stream =
          "stream" in step ? streams[step.stream % streams.length] : undefined;
        const one = stream && current(stream);
        if (step.do === "send" && one) await say(one, one.batch);
        else if (step.do === "ask" && one) await say(one, one.status);
        else if (step.do === "send again") {
          // Its receipt was lost. Nothing may be stored twice.
          const old = stream?.sent.find(({ state }) => state === "stored");
          if (old) await say(old, old.batch);
        } else if (step.do === "forge" && stream) {
          const known = stream.sent.find(({ state }) => state === "stored");
          if (!known || stream.of === "events") continue;
          const forger = terminalStream(stream.runId);
          const { id } = known.batch;
          const other = { ...forger.batch({ text: "forged" }), id };
          const before = line.about(id).length;
          const isRefused = () =>
            line
              .about(id)
              .slice(before)
              .some((said) => /conflict|unavailable/u.test(said));
          const isOver = () => isRefused() || !workers.length || isLost;
          // The job of the real one may leave Redis just now. Then the queue
          // takes neither, and a machine that hears nothing has to ask.
          for (let tries = 3; tries && !isOver(); tries--) {
            await line.receive(other);
            await until(isOver, "a refusal", 1_500).catch(() => undefined);
            if (isOver()) break;
            const said = await line.say({ ...forger.status(other), id });
            check(said !== "batch_persisted", "Forged content was stored");
          }
          check(isOver(), "Other content under a used ID was not refused");
        } else if (step.do === "steal" && one && stream) {
          // Nobody can know the random ID of a run before it is stored.
          if (stream.of === "events" && stream.sent[0]?.state !== "stored")
            continue;
          const answer = await foreign.say(one.batch);
          if (stream.of === "terminal")
            check(
              /unknown_run|unavailable/u.test(answer ?? ""),
              "Another person's run: " + (answer ?? ""),
            );
          same(
            await foreign
              .say(one.status)
              .then((said) => (said === "batch_persisted" ? said : "nothing")),
            "nothing",
            "Another person's receipt",
          );
        } else if (step.do === "kill the workers") {
          await Promise.all(workers.map((worker) => worker.close(true)));
          workers = [];
        } else if (step.do === "start a worker") {
          if (workers.length < 3 && !isLost) workers.push(await start());
        } else if (step.do === "Redis forgets") {
          const keys = await admin.keys(world.prefix + ":*");
          // The other keys of a queue describe it and belong to its workers.
          if (keys.length) await admin.del(keys);
        } else if (step.do === "cut Redis") {
          redis.cut();
          isLost = true;
        } else if (step.do === "restore Redis") {
          redis.restore();
          if (isLost) await isReady();
          isLost = false;
        } else if (step.do === "reconnect") {
          line.close();
          line = world.connect(mine);
        } else if (step.do === "wait") {
          await pause(25);
          await look();
        }
      }
      // Everything works again. The machine asks, and sends what is unknown.
      redis.restore();
      if (isLost) await isReady();
      isLost = false;
      if (!workers.length) workers.push(await start());
      const end = Date.now() + 25_000;
      while (streams.some(current)) {
        check(Date.now() < end, "Not everything arrived");
        for (const stream of streams) {
          const one = current(stream);
          if (!one) continue;
          if (one.state === "here") await say(one, one.batch);
          else if ((await say(one, one.status)) === "batch_unknown")
            await say(one, one.batch);
        }
        await pause(10);
        await look();
      }
      for (const stream of streams) {
        if (stream.of === "events") {
          same(
            (await events(stream.runId)).map(({ seq }) => String(seq)),
            stream.sent.flatMap((_, n) => [
              ...[String(n * 2 + 1), String(n * 2 + 2)],
            ]),
            "Events, each once and in order",
          );
          continue;
        }
        const stored = (await rows(stream.runId)).map(({ content }) =>
          JSON.stringify(content),
        );
        same(stored.length, stream.sent.length, "Each batch once");
        for (const [n, { batch, text }] of stream.sent.entries()) {
          check(stored[n]?.includes(batch.id), "The order of the batches");
          check(
            stored[n]?.includes(JSON.stringify(text).slice(1, -1)),
            "What was printed",
          );
        }
      }
      const last = streams.find(({ another }) => another);
      const late = last?.another?.();
      if (no !== "never" && last && late) {
        if (waits) {
          await Promise.all(workers.map((worker) => worker.close(true)));
          workers = [];
          same(await line.say(late), "batch_accepted", "Before the no");
        }
        if (no === "settings") await allow(false);
        else
          await harness.auth.ingestion.endRun(mine, {
            ...{ v: 1, runId: last.runId, reason: "unshared" },
            endedAt: new Date(Date.UTC(2026, 0, 2)).toISOString(),
          });
        const before = await countOf(last);
        if (waits) workers.push(await start());
        else await line.say(late);
        const said = () => line.about(late.id).at(-1) ?? "nothing";
        await until(() => /persisted|rejected/u.test(said()), "an answer");
        same(said(), "batch_rejected:not_allowed", "Output after a no");
        same(await countOf(last), before, "Stored after a no");
      }
      const written = world.logs.lines.splice(0).join("");
      check(
        !written.includes("DROP TABLE") && !written.includes("größe"),
        "The log holds output",
      );
    } finally {
      if (no === "settings") await allow(true);
      line.close();
      foreign.close();
      redis.restore();
    }
  }
  return {
    run,
    async close() {
      await world.close();
      await admin.quit();
      redis.close();
      await cleanup();
    },
  };
}

export const queue: Family = {
  id: "queue",
  title: "Batches on their way through Redis and workers to PostgreSQL",
  minimum: 800,
  environment:
    "Real: Redis, BullMQ, workers and their connections, PostgreSQL and its notifications. Simulated: the machine and its socket. Workers end like after a crash, within one process",
  database: true,
  redis: true,
  async open() {
    const world = await open();
    return {
      scenarios,
      run: (scenario) => world.run(scenario as unknown as Scenario),
      close: () => world.close(),
    };
  },
};
