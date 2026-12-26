import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { monitorEventLoopDelay, performance } from "node:perf_hooks";
import { setTimeout as sleep } from "node:timers/promises";
import { percentiles } from "./percentiles.ts";
import { startPostgres } from "./postgres.ts";

/**
 * Agents that read and write over MCP at close to the pace they are allowed,
 * while one more ignores its limits. As in load.ts, the numbers are about this
 * computer, and never count as test scenarios. The identity provider answers
 * at once here, which the real one does not.
 *
 *   node src/load-mcp.ts [SECONDS]
 */
const seconds = Math.min(Number(process.argv[2] ?? 30), 50);
/** Set before measuring. */
const limits = {
  readP95Ms: 250,
  writeP95Ms: 300,
  errors: 0,
  eventLoopP99Ms: 100,
  databaseConnections: 10,
  heapGrowthMb: 40,
};
const PEOPLE = 10;
const AGENTS = 4;
/** At most 30 changes a minute, and each round has two. */
const ROUND_MS = 4_500;
const postgres = await startPostgres("load-mcp");
process.env["MATKA_TEST_DATABASE_URL"] = postgres.url;
// The address is read when this loads.
const { world } = await import("./families/mcp/world.ts");
const heap = () => {
  globalThis.gc?.();
  return process.memoryUsage().heapUsed / 1_048_576;
};
const times: Record<"read" | "write", number[]> = { read: [], write: [] };
const problems = new Map<string, number>();
const count = (what: string) =>
  problems.set(what, (problems.get(what) ?? 0) + 1);

let report: Record<string, unknown> = {};
const the = await world();
try {
  const all = [];
  for (let person = 0; person < PEOPLE; person++) {
    const { owner, machines } = await the.advance(1, 1);
    const [machine] = machines;
    if (!machine) throw new Error("No machine");
    const sessions: string[] = [];
    for (let n = 0; n < AGENTS; n++) {
      const sessionId = await machine.run();
      sessions.push(sessionId);
      await the.harness
        .human(owner)
        .messages.setConsent.mutate({ sessionId, enabled: true });
    }
    for (const [n, to] of sessions.entries())
      all.push({
        ...{ agent: await the.agent(owner), to, sessions },
        from: sessions[(n + 1) % AGENTS] ?? "",
      });
  }
  const greedy = await the.agent(the.person().owner);
  const before = heap();
  const loop = monitorEventLoopDelay({ resolution: 10 });
  loop.enable();
  const started = performance.now();
  const end = started + seconds * 1_000;
  const flood = { served: 0, refused: 0 };
  let connections = 0;
  await Promise.all([
    (async () => {
      while (performance.now() < end) {
        connections = Math.max(connections, the.database.pool.totalCount);
        await sleep(100);
      }
    })(),
    ...Array.from({ length: 12 }, async () => {
      while (performance.now() < end)
        await greedy.call("list_sessions").then(
          () => flood.served++,
          // Refused before the tool is reached.
          async () => {
            flood.refused++;
            await sleep(20);
          },
        );
    }),
    ...all.map(async ({ agent, to, from, sessions }, index) => {
      const timed = async (
        kind: keyof typeof times,
        ...call: Parameters<typeof agent.call>
      ) => {
        const start = performance.now();
        const result = await agent
          .call(...call)
          .catch((error: unknown) => ({ error: String(error).slice(0, 120) }));
        times[kind].push(performance.now() - start);
        if (result.error) count(`${call[0]}: ${result.error}`);
        return result;
      };
      await sleep((index * ROUND_MS) / all.length);
      while (performance.now() < end) {
        const round = performance.now();
        await timed("read", "list_sessions");
        for (const sessionId of sessions) {
          await timed("read", "get_session_summary", { sessionId });
          await timed("read", "list_session_events", { sessionId });
        }
        await timed("write", "send_message", {
          ...{ sessionId: to, text: "load", idempotencyKey: randomUUID() },
        });
        await timed("write", "receive_messages", { sessionId: from });
        await sleep(Math.max(0, round + ROUND_MS - performance.now()));
      }
    }),
  ]);
  const ran = (performance.now() - started) / 1_000;
  loop.disable();
  await sleep(500);
  const errors = [...problems.values()].reduce((sum, n) => sum + n, 0);
  const measured = {
    ...{ read: percentiles(times.read), write: percentiles(times.write) },
    ...{ errors, problems: Object.fromEntries(problems), flood },
    eventLoopP99Ms: Math.round(loop.percentile(99) / 1e5) / 10,
    databaseConnections: connections,
    heapGrowthMb: Math.round((heap() - before) * 10) / 10,
  };
  // 240 a minute at most, and what was under way when a minute began.
  const allowed = 240 * (Math.floor(ran / 60) + 2);
  const within = {
    read: measured.read.p95 <= limits.readP95Ms,
    write: measured.write.p95 <= limits.writeP95Ms,
    errors: errors <= limits.errors,
    eventLoop: measured.eventLoopP99Ms <= limits.eventLoopP99Ms,
    connections: connections <= limits.databaseConnections,
    heap: measured.heapGrowthMb <= limits.heapGrowthMb,
    flood: flood.refused > 0 && flood.served <= allowed,
  };
  report = {
    note: "One server process, clients and database on one computer, with a stand-in for Clerk. Not a statement about production.",
    load: { people: PEOPLE, agents: all.length, seconds: Math.round(ran) },
    ...{ limits, measured, within },
    passed: Object.values(within).every(Boolean),
  };
} finally {
  await the.close();
  postgres.remove();
}
const out = resolve(
  import.meta.dirname,
  "../../../docs/testing/results/load-mcp.json",
);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify(report, null, 2));
process.exitCode = report["passed"] ? 0 : 1;
