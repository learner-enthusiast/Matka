import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { cpus, totalmem } from "node:os";
import { join, resolve } from "node:path";
import { monitorEventLoopDelay, performance } from "node:perf_hooks";
import { setTimeout as sleep } from "node:timers/promises";
import { sql } from "@matka/db/testing";
import { percentiles } from "./percentiles.ts";
import { startPostgres } from "./postgres.ts";
import { startRedis } from "./redis.ts";

/**
 * Floods the queue with terminal output while people send messages, and kills
 * one of two workers halfway. Observations of one computer, not a capacity
 * for production, and not test scenarios.
 *
 *   node src/load-queue.ts
 */
const MACHINES = 40;
const RUNS = 4;
const BATCHES = 25;
const BYTES = 8_000;
const root = resolve(import.meta.dirname, "../../..");
const postgres = await startPostgres("load-queue");
const redis = await startRedis("load-queue").catch((error: unknown) => {
  postgres.remove();
  throw error;
});
process.env["MATKA_TEST_DATABASE_URL"] = postgres.url;
process.env["MATKA_TEST_REDIS_URL"] = redis.url;
// The addresses are read when these load.
const { buildHarness, disposableDatabase } =
  await import("../../../apps/server/test/helpers/harness.ts");
const { device, until } =
  await import("../../../apps/server/test/helpers/device.ts");
const { linkSocket } =
  await import("../../../apps/server/test/helpers/link.ts");
const { batchWorld, terminalStream } =
  await import("../../../apps/server/test/helpers/batches.ts");
const { listenToOthers } =
  await import("../../../apps/server/src/realtime/notices.ts");
const { Redis } = createRequire(join(root, "packages/queue/package.json"))(
  "ioredis",
) as {
  Redis: new (url: string) => {
    info: (section: string) => Promise<string>;
    quit: () => Promise<unknown>;
  };
};

const { database, connectionString, cleanup } = await disposableDatabase();
const admin = new Redis(redis.url);
const workers = [0, 1].map(() =>
  spawn(process.execPath, [join(root, "apps/worker/dist/main.js")], {
    env: {
      ...{ PATH: process.env["PATH"], LOG_LEVEL: "warn" },
      ...{ DATABASE_URL: connectionString, REDIS_URL: redis.url },
    },
    stdio: ["ignore", "ignore", "inherit"],
  }),
);
const rss = (pid: number | undefined) => {
  try {
    const status = readFileSync(`/proc/${String(pid)}/status`, "utf8");
    return Number(/VmRSS:\s+(\d+)/u.exec(status)?.[1] ?? 0) / 1_024;
  } catch {
    return 0;
  }
};
let passed = false;
try {
  const api = buildHarness(database);
  const world = batchWorld({
    ...{ database, connectionString, queue: { prefix: "matka" } },
  });
  await world.listening;
  const gateway = buildHarness(database);
  const others = listenToOthers(connectionString, gateway.auth);
  await others.ready();
  const server = await gateway.listen();
  const machines = await Promise.all(
    Array.from({ length: MACHINES }, async (_, n) => {
      const owner = `flood${String(n % 10)}`;
      const one = await device(api, owner);
      await one.remote(true);
      await api.human(owner).sessions.setLogSettings.mutate({
        ...{ terminalOutput: true, retentionDays: 30 },
      });
      const principal = await api.auth.devices.authenticate(one.token);
      const runs = await Promise.all(
        Array.from({ length: RUNS }, () => one.run()),
      );
      return { ...one, ...{ owner, principal, runs } };
    }),
  );
  const total = MACHINES * RUNS * BATCHES;
  const receipts: number[] = [];
  const answers: number[] = [];
  let retries = 0;
  let stored = 0;
  const flood = async (
    { principal }: (typeof machines)[number],
    runId: string,
  ) => {
    const line = world.connect(principal);
    const stream = terminalStream(runId);
    for (let n = 0; n < BATCHES; n++) {
      const batch = stream.batch({ text: "x".repeat(BYTES) });
      const began = performance.now();
      for (;;) {
        const answer = await line.say(batch);
        if (!answer?.startsWith("batch_retry")) break;
        retries++;
        await sleep(200 + Math.random() * 400);
      }
      let asked = performance.now();
      while (!line.about(batch.id).includes("batch_persisted")) {
        await sleep(2);
        // A notice may be lost. The real machine asks after 30 seconds.
        if (performance.now() - asked > 10_000) {
          asked = performance.now();
          if ((await line.say(stream.status(batch))) === "batch_unknown")
            await line.say(batch);
        }
      }
      receipts.push(performance.now() - began);
      stored++;
    }
    line.close();
  };
  let over = false;
  const talk = async (one: (typeof machines)[number]) => {
    const socket = await linkSocket(server.origin, one.token);
    const runId = one.runs[0] ?? "";
    const person = api.human(one.owner);
    while (!over) {
      const { id } = await one.ask({ runId, request: { kind: "prompt" } });
      const began = performance.now();
      await person.interventions.decide.mutate({
        ...{ id, sessionId: runId },
        decision: { kind: "prompt", text: "go on" },
      });
      await until(
        () => socket.commands().some(({ command }) => command.commandId === id),
        "a message during the flood",
        15_000,
      );
      answers.push(performance.now() - began);
      await one.report({ id, outcome: "received" });
      await one.report({ id, outcome: "handed_off" });
      // Below the limit on how often one machine may ask.
      await sleep(1_500);
    }
    socket.close();
  };
  const highest = { waiting: 0, redisMb: 0, connections: 0, workerRssMb: 0 };
  const watch = async () => {
    while (!over) {
      const { terminal } = await world.producer.counts();
      const memory = await admin.info("memory");
      const used = Number(/used_memory:(\d+)/u.exec(memory)?.[1] ?? 0);
      const { rows } = await database.db.execute(
        sql`SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = current_database()`,
      );
      const now = {
        waiting: terminal?.waiting ?? 0,
        redisMb: Math.round(used / 1_048_576),
        connections: Number(rows[0]?.["n"] ?? 0),
        workerRssMb: Math.round(
          Math.max(...workers.map(({ pid }) => rss(pid))),
        ),
      };
      for (const key of Object.keys(now) as (keyof typeof now)[])
        highest[key] = Math.max(highest[key], now[key]);
      await sleep(250);
    }
  };
  const loop = monitorEventLoopDelay({ resolution: 10 });
  loop.enable();
  const began = performance.now();
  let ms = 0;
  let killedAt = 0;
  // Together, so that a failure anywhere still reaches the cleanup.
  await Promise.all([
    ...machines.slice(0, 10).map(talk),
    watch(),
    (async () => {
      await until(() => stored >= total / 2, "half of it", 120_000);
      workers[0]?.kill("SIGKILL");
      killedAt = performance.now();
    })(),
    (async () => {
      await Promise.all(
        machines.flatMap((one) => one.runs.map((runId) => flood(one, runId))),
      );
      ms = performance.now() - began;
      over = true;
    })(),
  ]);
  loop.disable();
  const { rows } = await database.db.execute(
    sql`SELECT count(*)::int AS rows, count(DISTINCT source_entry_id)::int AS distinct
        FROM transcript_entries WHERE source_entry_id LIKE 'terminal:%'`,
  );
  const left = await world.producer.counts();
  const measured = {
    ...{ batches: total, storedRows: rows[0]?.["rows"], retries },
    distinctRows: rows[0]?.["distinct"],
    megabytes: Math.round((total * BYTES) / 1_048_576),
    seconds: Math.round(ms / 100) / 10,
    batchesPerSecond: Math.round(total / (ms / 1_000)),
    workerKilledAfterSeconds: Math.round((killedAt - began) / 100) / 10,
    receipt: percentiles(receipts),
    messageDuringFlood: percentiles(answers),
    eventLoopP99Ms: Math.round(loop.percentile(99) / 1e5) / 10,
    ...{ highest, leftInQueue: left["terminal"] },
  };
  /** Set before the first measurement. */
  const within = {
    nothingLost: rows[0]?.["rows"] === total,
    nothingTwice: rows[0]?.["distinct"] === total,
    messages: measured.messageDuringFlood.p95 <= 1_000,
    redis: highest.redisMb <= 256,
    connections: highest.connections <= 60,
  };
  passed = Object.values(within).every(Boolean);
  const report = {
    note: "Two worker processes, one of them killed halfway. The gateway, the machines and the measuring share one process, so real numbers are somewhat better. Not a statement about production.",
    computer: {
      cpu: cpus()[0]?.model,
      cores: cpus().length,
      memoryGb: Math.round(totalmem() / 1_073_741_824),
    },
    load: { machines: MACHINES, runsOfEach: RUNS, bytesOfEach: BYTES },
    ...{ measured, within, passed },
  };
  console.log(JSON.stringify(report, null, 2));
  writeFileSync(
    join(root, "docs/testing/results/load-queue.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
  await server.close();
  await others.close();
  await world.close();
} finally {
  for (const worker of workers) worker.kill("SIGKILL");
  await admin.quit().catch(() => undefined);
  await cleanup();
  redis.remove();
  postgres.remove();
}
process.exit(passed ? 0 : 1);
