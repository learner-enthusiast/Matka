/**
 * Measures the gateway with many machines: node apps/server/test/live/link-load.ts [sizes]
 * The machines are simulated in a second process, so the memory and time
 * measured here are the gateway's. PostgreSQL is real and disposable.
 */
import { fork } from "node:child_process";
import { EventEmitter, once } from "node:events";
import { readdirSync } from "node:fs";
import { cpus, totalmem } from "node:os";
import { monitorEventLoopDelay } from "node:perf_hooks";
import { buildHarness, disposableDatabase } from "../helpers/harness.ts";
import { device } from "../helpers/device.ts";
import { linkSocket } from "../helpers/link.ts";

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
type Order =
  | { do: "connect"; origin: string; tokens: string[] }
  | { do: "drop" | "count" | "close" };
type Report = { n: number; ms: number; retries: number };
type Arrival = { arrived: string; at: number };
/** Comparable between processes of one computer. */
const clock = () => performance.timeOrigin + performance.now();
const ACTIVE = 200;

if (process.send) {
  // The machines.
  let sockets: Awaited<ReturnType<typeof linkSocket>>[] = [];
  let retries = 0;
  const connect = async (origin: string, tokens: string[]) => {
    const started = performance.now();
    sockets = await Promise.all(
      tokens.map(async (token) => {
        let socket = await linkSocket(origin, token);
        // Too many at once are asked to wait, and wait like a real machine.
        for (let wait = 1_000; socket.refused() === 503; wait *= 2) {
          retries++;
          await pause(wait / 2 + (Math.random() * wait) / 2);
          socket = await linkSocket(origin, token);
        }
        socket.socket.on("message", (data: Buffer) => {
          const frame = JSON.parse(data.toString("utf8")) as {
            type: string;
            command?: { commandId: string };
          };
          if (frame.type === "command") {
            process.send?.({
              ...{ arrived: frame.command?.commandId ?? "", at: clock() },
            } satisfies Arrival);
            socket.say({
              ...{ v: 2, type: "request", n: 1_000, call: "report" },
              body: { v: 1, id: frame.command?.commandId, outcome: "received" },
            });
          }
        });
        socket.sync();
        return socket;
      }),
    );
    return performance.now() - started;
  };
  let last: { origin: string; tokens: string[] } | undefined;
  process.on("message", (order: Order) => {
    void (async () => {
      let ms = 0;
      if (order.do === "connect") {
        last = order;
        ms = await connect(order.origin, order.tokens);
      } else if (order.do === "drop" && last) {
        // All at once, as when the server restarts.
        for (const socket of sockets) socket.close();
        ms = await connect(last.origin, last.tokens);
      } else if (order.do === "close")
        for (const socket of sockets) socket.close();
      const n = sockets.filter(
        (one) => one.closed() === undefined && one.refused() === undefined,
      ).length;
      process.send?.({ n, ms, retries } satisfies Report);
      retries = 0;
    })();
  });
} else {
  const sizes = (process.argv[2] ?? "1,10,50,100,500,1000")
    .split(",")
    .map(Number);
  const machines = fork(import.meta.filename, [], { execArgv: [] });
  const events = new EventEmitter();
  events.setMaxListeners(100);
  machines.on("message", (message: Report | Arrival) => {
    if ("arrived" in message) events.emit(message.arrived, message.at);
    else events.emit("report", message);
  });
  const tell = async (order: Order): Promise<Report> => {
    const answer = once(events, "report");
    machines.send(order);
    return ((await answer) as [Report])[0];
  };
  const { cleanup, database } = await disposableDatabase();
  const harness = buildHarness(database);
  const max = Math.max(...sizes);
  type Machine = Awaited<ReturnType<typeof device>>;
  const devices: { token: string; owner: string; mine: Machine }[] = [];
  for (let n = 0; n < max; n += 20)
    await Promise.all(
      Array.from({ length: Math.min(20, max - n) }, async (_, index) => {
        const owner = `load${String(n + index)}`;
        const mine = await device(harness, owner);
        if (n + index < ACTIVE) await mine.remote(true);
        devices.push({ token: mine.token, owner, mine });
      }),
    );
  // Nothing here looks at one address, which all of them share.
  const server = await harness.listen({ pingMs: 1_000, pongMs: 900 });
  // Every query of the gateway takes a connection from this pool first.
  let used = 0;
  database.pool.on("acquire", () => used++);
  const p = (values: number[], part: number) =>
    values.sort((a, b) => a - b)[
      Math.min(values.length - 1, Math.floor(values.length * part))
    ] ?? 0;
  const round = (value: number) => Math.round(value * 10) / 10;
  console.log(
    `${String(cpus().length)} threads, ${String(Math.round(totalmem() / 2 ** 30))} GiB`,
  );
  const results: object[] = [];
  // The first round pays for compiling and is not reported.
  sizes.unshift(sizes[0] ?? 1);
  for (const size of sizes) {
    global.gc?.();
    const before = process.memoryUsage();
    const some = devices.slice(0, size);
    const connected = await tell({
      ...{ do: "connect", origin: server.origin },
      tokens: some.map(({ token }) => token),
    });
    await pause(300);
    global.gc?.();
    const after = process.memoryUsage();
    const perSocket =
      (after.heapUsed + after.external - before.heapUsed - before.external) /
      size;
    // Idle: only heartbeats, one each second.
    const loop = monitorEventLoopDelay({ resolution: 10 });
    loop.enable();
    const [cpu, queries] = [process.cpuUsage(), used];
    await pause(3_000);
    const idleQueries = used - queries;
    const time = process.cpuUsage(cpu);
    loop.disable();
    // Active: one answer for each of up to 200 machines, 20 at a time.
    const active = some.slice(0, ACTIVE);
    const questions = await Promise.all(
      active.map(({ mine }) => mine.ask({ ttlSeconds: 600 })),
    );
    const times: number[] = [];
    for (let n = 0; n < active.length; n += 20)
      await Promise.all(
        active.slice(n, n + 20).map(async ({ owner }, index) => {
          const { id, runId } = questions[n + index] ?? { id: "", runId: "" };
          const client = harness.human(owner).interventions;
          const arrival = once(events, id);
          const started = clock();
          await client.decide.mutate({
            ...{ id, sessionId: runId },
            decision: { kind: "permission", action: "approve" },
          });
          times.push(((await arrival) as [number])[0] - started);
        }),
      );
    const storm = await tell({ do: "drop" });
    await pause(300);
    results.push({
      machines: size,
      open: server.sockets.size(),
      connectMs: Math.round(connected.ms),
      "KiB each": round(perSocket / 1024),
      rssMiB: Math.round(after.rss / 2 ** 20),
      files: readdirSync("/proc/self/fd").length,
      "idle cpu %": round((time.user + time.system) / 3e4),
      "loop p99 ms": round(loop.percentile(99) / 1e6),
      "idle queries": idleQueries,
      "p50 ms": round(p(times, 0.5)),
      "p95 ms": round(p(times, 0.95)),
      "p99 ms": round(p(times, 0.99)),
      stormMs: Math.round(storm.ms),
      "told to wait": storm.retries,
      "after storm": server.sockets.size(),
    });
    await tell({ do: "close" });
    while (server.sockets.size()) await pause(10);
  }
  console.table(results.slice(1));
  machines.disconnect();
  await server.close();
  await cleanup();
}
