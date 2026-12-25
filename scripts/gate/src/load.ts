import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { cpus, totalmem } from "node:os";
import { dirname, join, resolve } from "node:path";
import { monitorEventLoopDelay, performance } from "node:perf_hooks";
import { setTimeout as sleep } from "node:timers/promises";
import { paths } from "@matka/protocol";
import { startPostgres } from "./postgres.ts";

/**
 * Measures one server process on this computer. These are observations, not a
 * capacity for production, and they never count as test scenarios. The client
 * runs in the same process, so the real numbers are somewhat better.
 *
 *   node src/load.ts [SECONDS]
 */
const seconds = Number(process.argv[2] ?? 40);
/** Set before measuring. */
const limits = {
  ingestP95Ms: 250,
  answerP95Ms: 300,
  signalP95Ms: 300,
  listP95Ms: 250,
  errors: 0,
  eventLoopP99Ms: 100,
  databaseConnections: 10,
  /** After the load ended and garbage was collected. */
  heapGrowthMb: 40,
  socketsLeft: 0,
  reconnectAllMs: 5_000,
};
const MACHINES = 40;
const root = resolve(import.meta.dirname, "../../..");
const postgres = await startPostgres("load");
process.env["MATKA_TEST_DATABASE_URL"] = postgres.url;
// The address is read when these load.
const { buildHarness, disposableDatabase } =
  await import("../../../apps/server/test/helpers/harness.ts");
const { connectSocket, device, until } =
  await import("../../../apps/server/test/helpers/device.ts");
const times: Record<string, number[]> = {
  ...{ ingest: [], answer: [], signal: [], list: [] },
};
let errors = 0;
const timed = async <T>(name: string, work: () => Promise<T>) => {
  const start = performance.now();
  try {
    return await work();
  } catch (error) {
    errors++;
    console.error(name, String(error).slice(0, 200));
    return undefined;
  } finally {
    times[name]?.push(performance.now() - start);
  }
};
const percentiles = (all: number[]) => {
  const sorted = [...all].sort((a, b) => a - b);
  const at = (share: number) =>
    Math.round((sorted[Math.floor(sorted.length * share)] ?? 0) * 10) / 10;
  return { n: sorted.length, p50: at(0.5), p95: at(0.95), p99: at(0.99) };
};
const heap = () => {
  globalThis.gc?.();
  return process.memoryUsage().heapUsed / 1_048_576;
};

const { database, cleanup } = await disposableDatabase();
let report: Record<string, unknown> = {};
try {
  const harness = buildHarness(database);
  const server = await harness.listen();
  const machines = await Promise.all(
    Array.from({ length: MACHINES }, async (_, index) => {
      const owner = `load${String(index % 10)}`;
      const one = await device(harness, owner);
      await one.remote(true);
      return { ...one, owner };
    }),
  );
  const abort = new AbortController();
  /** The owner's open page: hears of every question of this machine. */
  const heard = new Map<string, number>();
  const watch = async (owner: string) => {
    const response = await fetch(server.origin + paths.stream, {
      headers: { authorization: `Bearer human.${owner}` },
      signal: abort.signal,
    });
    const decoder = new TextDecoder();
    for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>)
      for (const [, id] of decoder
        .decode(chunk, { stream: true })
        .matchAll(/"id":"([a-f0-9-]{36})"/gu))
        if (id && !heard.has(id)) heard.set(id, performance.now());
  };
  const watching = Array.from({ length: 10 }, (_, n) =>
    watch(`load${String(n)}`).catch(() => undefined),
  );
  const sockets = await Promise.all(
    machines.map(({ token }) => connectSocket(server.origin, token)),
  );
  const before = heap();
  const loop = monitorEventLoopDelay({ resolution: 10 });
  loop.enable();
  const cpu = process.cpuUsage();
  const started = performance.now();
  const end = started + Math.min(seconds, 50) * 1_000;
  let connections = 0;
  const observe = async () => {
    while (performance.now() < end) {
      connections = Math.max(connections, database.pool.totalCount);
      await sleep(200);
    }
  };
  await Promise.all([
    observe(),
    ...machines.map(async (one, index) => {
      await sleep(index * 20);
      const run = {
        ...{ id: randomUUID(), agent: "codex", agentSessionId: randomUUID() },
        startedAt: new Date().toISOString(),
      };
      let seq = 0;
      const person = harness.human(one.owner);
      while (performance.now() < end) {
        const events = Array.from({ length: 10 }, () => ({
          ...{ id: randomUUID(), seq: String(++seq), status: "working" },
          occurredAt: new Date().toISOString(),
          event: { type: seq === 1 ? "tracking.started" : "prompt.submitted" },
        }));
        await timed("ingest", async () => {
          const { http } = await one.call(paths.events, { v: 1, run, events });
          if (http !== 200) throw new Error(String(http));
        });
        const id = randomUUID();
        const asked = performance.now();
        await one.register(run.id, { id });
        const signal = await until(() => heard.get(id), "signal").catch(
          () => undefined,
        );
        if (signal === undefined) errors++;
        else times["signal"]?.push(signal - asked);
        // From the person's click until the machine has the answer.
        await timed("answer", async () => {
          await person.interventions.decide.mutate({
            ...{ id, sessionId: run.id },
            decision: { kind: "permission", action: "deny" },
          });
          await until(
            () => sockets[index]?.decisions().some((frame) => frame.id === id),
            "answer",
          );
        });
        await one.report({ id, outcome: "received" });
        await one.report({ id, outcome: "handed_off" });
        await timed("list", () => person.sessions.list.query({ limit: 25 }));
        await sleep(400);
      }
    }),
  ]);
  const ran = (performance.now() - started) / 1_000;
  const used = process.cpuUsage(cpu);
  loop.disable();
  // Every machine loses its connection at once and returns.
  const flood = performance.now();
  for (const socket of sockets) socket.close();
  const again = await Promise.all(
    machines.map(({ token }) => connectSocket(server.origin, token)),
  );
  const reconnected = again.filter(({ frames }) => frames.length).length;
  const reconnectAllMs = Math.round(performance.now() - flood);
  for (const socket of again) socket.close();
  abort.abort();
  await Promise.all(watching);
  await until(() => server.sockets.size() === 0, "sockets to close").catch(
    () => undefined,
  );
  for (const socket of sockets) socket.frames.length = 0;
  heard.clear();
  await sleep(500);
  const measured = {
    ingest: percentiles(times["ingest"] ?? []),
    signal: percentiles(times["signal"] ?? []),
    answer: percentiles(times["answer"] ?? []),
    list: percentiles(times["list"] ?? []),
    ...{ errors, reconnected, reconnectAllMs },
    eventLoopP99Ms: Math.round(loop.percentile(99) / 1e5) / 10,
    cpuShareOfOneCore: Math.round((used.user + used.system) / 1e4 / ran) / 100,
    databaseConnections: connections,
    rssMb: Math.round(process.memoryUsage().rss / 1_048_576),
    heapGrowthMb: Math.round((heap() - before) * 10) / 10,
    socketsLeft: server.sockets.size(),
  };
  const within = {
    ingest: measured.ingest.p95 <= limits.ingestP95Ms,
    signal: measured.signal.p95 <= limits.signalP95Ms,
    answer: measured.answer.p95 <= limits.answerP95Ms,
    list: measured.list.p95 <= limits.listP95Ms,
    errors: errors <= limits.errors && reconnected === MACHINES,
    eventLoop: measured.eventLoopP99Ms <= limits.eventLoopP99Ms,
    connections: connections <= limits.databaseConnections,
    heap: measured.heapGrowthMb <= limits.heapGrowthMb,
    sockets: measured.socketsLeft === limits.socketsLeft,
    reconnect: reconnectAllMs <= limits.reconnectAllMs,
  };
  report = {
    note: "One server process, client and database on one computer. Not a statement about production.",
    computer: {
      cpu: cpus()[0]?.model,
      cores: cpus().length,
      memoryGb: Math.round(totalmem() / 1_073_741_824),
    },
    load: { machines: MACHINES, people: 10, seconds: Math.round(ran) },
    ...{ limits, measured, within },
    passed: Object.values(within).every(Boolean),
  };
  await server.close();
} finally {
  await cleanup();
  postgres.remove();
}
const out = join(root, "docs/testing/results/load.json");
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify(report, null, 2));
process.exitCode = report["passed"] ? 0 : 1;
