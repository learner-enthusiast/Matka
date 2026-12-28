/**
 * Runs the worker's image in Docker and breaks things around it:
 *
 *   docker build -f apps/worker/Dockerfile -t matka-worker .
 *   node apps/server/test/live/worker-containers.ts [image]
 *
 * Containers, network, Redis and PostgreSQL are made for this run and removed
 * afterwards. The gateway runs here, and the machines are simulated: each
 * keeps a batch until it hears that PostgreSQL has it, like a real one.
 */
import { deepStrictEqual, equal, ok } from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { createServer, type AddressInfo } from "node:net";
import { promisify } from "node:util";
import type { BatchReply } from "@matka/protocol";
import { eq, schema } from "@matka/db/testing";
import { BatchProducer } from "@matka/queue";
import { listenToOthers } from "../../src/realtime/notices.ts";

const image = process.argv[2] ?? "matka-worker";
const run = `matka-workers-${randomBytes(3).toString("hex")}`;
const secret = randomBytes(12).toString("hex");
const MARK = "PRINTED-BY-AN-AGENT";
const MACHINES = 40;

const exec = promisify(execFile);
const docker = async (...args: string[]) => {
  const { stdout, stderr } = await exec("docker", args, {
    maxBuffer: 64 * 1024 * 1024,
  });
  return args[0] === "logs" ? stdout + stderr : stdout.trim();
};
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(read: () => unknown, label: string, ms = 60_000) {
  for (const end = Date.now() + ms; ; await pause(50)) {
    if (await Promise.resolve(read()).catch(() => false)) return;
    if (Date.now() > end) throw new Error(`Timed out: ${label}`);
  }
}
async function freePort() {
  const server = createServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address() as AddressInfo;
  await new Promise((done) => server.close(done));
  return String(port);
}
const container = (name: string) => `${run}-${name}`;
const start = (name: string, ...args: string[]) =>
  docker(
    ...["run", "-d", "--name", container(name), "--label", `matka.lab=${run}`],
    ...["--network", run, "--network-alias", name, ...args],
  );

const close: (() => unknown)[] = [];
const results: { check: string; passed: boolean; detail: string }[] = [];
async function check(name: string, body: () => Promise<string>) {
  const started = performance.now();
  let [passed, detail] = [true, ""];
  try {
    detail = await body();
  } catch (error) {
    passed = false;
    detail = error instanceof Error ? error.message.slice(0, 400) : "failed";
  }
  results.push({ check: name, passed, detail });
  const seconds = ((performance.now() - started) / 1_000).toFixed(1);
  console.log(`${passed ? "✓" : "✗"} ${name} (${seconds} s) ${detail}`);
}

try {
  await docker("network", "create", "--label", `matka.lab=${run}`, run);
  const [postgresPort, redisPort] = [await freePort(), await freePort()];
  await Promise.all([
    start(
      ...(["postgres", "--memory", "1g"] as const),
      ...["-p", `127.0.0.1:${postgresPort}:5432`],
      ...["-e", `POSTGRES_PASSWORD=${secret}`, "postgres:17"],
    ),
    // As in compose.yaml: written every second and never evicted.
    start(
      ...(["redis", "--memory", "512m"] as const),
      ...["-p", `127.0.0.1:${redisPort}:6379`, "redis:7.4", "redis-server"],
      ...["--requirepass", secret, "--appendonly", "yes", "--save", ""],
      ...["--maxmemory", "384mb", "--maxmemory-policy", "noeviction"],
    ),
  ]);
  const postgresReady = () =>
    until(
      () =>
        docker(
          ...["exec", container("postgres"), "pg_isready", "-U", "postgres"],
          ...["-h", "127.0.0.1"],
        ),
      "postgres",
    );
  await postgresReady();
  process.env["MATKA_TEST_DATABASE_URL"] =
    `postgresql://postgres:${secret}@127.0.0.1:${postgresPort}/postgres`;
  // They read the address when they are loaded.
  const { buildHarness, disposableDatabase } =
    await import("../helpers/harness.ts");
  const { device } = await import("../helpers/device.ts");
  const { linkSocket } = await import("../helpers/link.ts");
  const { terminalStream } = await import("../helpers/batches.ts");

  const { database, connectionString, cleanup } = await disposableDatabase();
  database.pool.on("error", () => undefined);
  close.push(cleanup);
  const queue = new BatchProducer({
    url: `redis://:${secret}@127.0.0.1:${redisPort}`,
  });
  close.push(() => queue.close());
  // Apart from each other, as in two processes.
  const api = buildHarness(database);
  const gateway = buildHarness(database, {}, undefined, undefined, queue);
  const notices = listenToOthers(connectionString, gateway.auth);
  close.push(() => notices.close());
  await notices.ready();
  const server = await gateway.listen();
  close.push(() => server.close());

  const inside = new URL(connectionString);
  inside.host = "postgres:5432";
  const addWorker = (name: string) =>
    start(
      name,
      ...["--memory", "256m", "--cpus", "1", "--read-only"],
      ...["--cap-drop", "ALL", "--security-opt", "no-new-privileges"],
      ...["-e", `DATABASE_URL=${inside.toString()}`],
      ...["-e", `REDIS_URL=redis://:${secret}@redis:6379`, image],
    );
  const lines = async (name: string, text: string) =>
    (await docker("logs", container(name))).split(text).length - 1;
  const names = ["worker-1", "worker-2", "worker-3"];
  const started = async (name: string, times = 1) => {
    await until(
      async () => (await lines(name, "worker ready")) >= times,
      `${name} ready`,
    );
  };
  const processed = async () =>
    Promise.all(names.map((name) => lines(name, "batch processed")));

  type Mine = Awaited<ReturnType<typeof device>>;
  type Machine = {
    owner: string;
    mine: Mine;
    stream: ReturnType<typeof terminalStream>;
    runId: string;
    socket?: Awaited<ReturnType<typeof linkSocket>> | undefined;
    text: string[];
  };
  const machines: Machine[] = [];
  let repeated = 0;
  let stoppedOnPurpose = "";
  async function connected(machine: Machine) {
    if (machine.socket?.closed() === undefined && machine.socket)
      return machine.socket;
    for (;;) {
      const socket = await linkSocket(server.origin, machine.mine.token).catch(
        () => undefined,
      );
      if (socket?.frames.length && socket.closed() === undefined)
        return (machine.socket = socket);
      await pause(200 + Math.random() * 300);
    }
  }
  /** One batch, held until its receipt. */
  async function deliver(machine: Machine) {
    const n = machine.text.length;
    const text = `${MARK} ${machine.runId} ${String(n)} ${"x".repeat(2_000)}\n`;
    machine.text.push(text);
    const batch = machine.stream.batch({ text });
    const status = machine.stream.status(batch);
    let ask: object = batch;
    for (let attempt = 0; ; attempt++) {
      if (attempt) repeated++;
      const socket = await connected(machine);
      const about = () =>
        socket.replies().filter((reply) => reply.id === batch.id);
      const before = about().length;
      socket.say(ask);
      let last: BatchReply | undefined;
      for (const end = Date.now() + 3_000; Date.now() < end; await pause(5)) {
        last = about().slice(before).at(-1);
        if (last && last.type !== "batch_accepted") break;
        if (socket.closed() !== undefined) break;
      }
      if (last?.type === "batch_persisted") return;
      if (last?.type === "batch_rejected") throw new Error(last.reason);
      // Unanswered or unknown ones are sent again, accepted ones asked about.
      ask = last?.type === "batch_accepted" ? status : batch;
      if (last?.type === "batch_retry")
        await pause(Math.min(last.retryAfterMs, 1_000));
    }
  }
  const round = (count: number, some = machines) =>
    Promise.all(
      some.map(async (machine) => {
        for (let n = 0; n < count; n++) await deliver(machine);
      }),
    );
  /** Every line once, in order, in PostgreSQL. */
  async function verify() {
    let total = 0;
    for (const { runId, text } of machines) {
      const rows = await database.db
        .select({ content: schema.transcriptEntries.content })
        .from(schema.transcriptEntries)
        .where(eq(schema.transcriptEntries.sessionId, runId))
        .orderBy(schema.transcriptEntries.seq);
      const printed = rows.flatMap(({ content }) =>
        [
          ...JSON.stringify(content).matchAll(/AGENT [\w-]+ (\d+) x{2000}/gu),
        ].map((match) => Number(match[1])),
      );
      deepStrictEqual(
        printed,
        text.map((_, index) => index),
      );
      total += printed.length;
    }
    return total;
  }
  /** Breaks something while output is under way, and expects all of it. */
  async function during(count: number, trouble: () => Promise<unknown>) {
    const before = repeated;
    let left = true;
    const flow = round(count).finally(() => (left = false));
    await Promise.race([flow, pause(300)]);
    ok(left, "The flow ended before anything broke");
    await Promise.all([flow, trouble()]);
    const total = await verify();
    // Whoever was not stopped on purpose must still be there.
    for (const name of names) {
      const state = await docker(
        ...["inspect", "-f", "{{.State.Status}}", container(name)],
      );
      ok(state === "running" || name === stoppedOnPurpose, `${name}: ${state}`);
    }
    return `${String(total)} lines stored once, ${String(repeated - before)} repeats`;
  }

  for (let n = 0; n < MACHINES; n++) {
    const owner = `packer${String(n)}`;
    const mine = await device(api, owner);
    await api.human(owner).sessions.setLogSettings.mutate({
      ...{ terminalOutput: true, retentionDays: 30 },
    });
    const runId = await mine.run();
    machines.push({
      ...{ owner, mine, runId, text: [] },
      stream: terminalStream(runId),
    });
  }
  close.push(() => {
    for (const { socket } of machines) socket?.close();
  });

  await check(
    "a container starts without root or anything to write",
    async () => {
      await addWorker("worker-1");
      await started("worker-1");
      const user = await docker("exec", container("worker-1"), "id", "-u");
      ok(user !== "0");
      const files = await docker(
        ...["exec", container("worker-1"), "sh", "-c"],
        "find / -name '.env*' -not -path '/proc/*' 2>/dev/null; true",
      );
      equal(files, "");
      return `user ${user}, no .env file`;
    },
  );
  await check("one worker stores what 40 machines send", async () => {
    const from = performance.now();
    await round(25);
    const seconds = (performance.now() - from) / 1_000;
    const total = await verify();
    return `${String(total)} lines, ${String(Math.round(total / seconds))} batches/s`;
  });
  await check("three workers share the work", async () => {
    await Promise.all(names.slice(1).map(addWorker));
    await Promise.all(names.slice(1).map((name) => started(name)));
    const before = await processed();
    const from = performance.now();
    await round(25);
    const seconds = (performance.now() - from) / 1_000;
    await verify();
    const shares = (await processed()).map((n, i) => n - (before[i] ?? 0));
    ok(
      shares.every((share) => share > 0),
      shares.join(),
    );
    return `${shares.join(" + ")} batches, ${String(Math.round(1_000 / seconds))} batches/s`;
  });
  await check("a worker is killed while it works", () =>
    during(60, async () => {
      await docker("kill", container("worker-1"));
      await pause(500);
      await docker("start", container("worker-1"));
      await started("worker-1", 2);
    }),
  );
  await check("all workers are killed and come back", () =>
    during(60, async () => {
      await docker("kill", ...names.map(container));
      await pause(3_000);
      const { waiting = 0 } = (await queue.counts())["terminal"] ?? {};
      ok(waiting > 0, "Nothing waited in the queue");
      await docker("start", ...names.map(container));
    }),
  );
  await check("Redis is killed and comes back", () =>
    during(60, async () => {
      await docker("kill", container("redis"));
      await pause(2_000);
      await docker("start", container("redis"));
    }),
  );
  await check("PostgreSQL is killed and comes back", () =>
    during(60, async () => {
      await docker("kill", container("postgres"));
      await pause(2_000);
      await docker("start", container("postgres"));
      await postgresReady();
    }),
  );
  await check("a worker loses its network and gets it back", () =>
    during(60, async () => {
      await docker("network", "disconnect", "-f", run, container("worker-2"));
      await pause(5_000);
      await docker(
        ...["network", "connect", "--alias", "worker-2", run],
        container("worker-2"),
      );
    }),
  );
  await check("a frozen worker wakes up after others took its work", () =>
    during(60, async () => {
      await docker("pause", container("worker-3"));
      await pause(45_000);
      await docker("unpause", container("worker-3"));
    }),
  );
  await check("a stopped worker finishes and ends cleanly", async () => {
    let took = 0;
    stoppedOnPurpose = "worker-1";
    const text = await during(60, async () => {
      const from = performance.now();
      await docker("stop", "-t", "20", container("worker-1"));
      took = performance.now() - from;
    });
    const code = await docker(
      ...["inspect", "-f", "{{.State.ExitCode}}", container("worker-1")],
    );
    equal(code, "0");
    await docker("start", container("worker-1"));
    return `${text}, exit code 0 after ${(took / 1_000).toFixed(1)} s`;
  });
  await check("answers given while no worker ran arrive once", async () => {
    const some = machines.slice(0, 20);
    await docker("kill", ...names.map(container));
    // PostgreSQL tells the gateway of an answer without any worker. As if
    // that notice was lost too, so that only a worker can deliver.
    const { signals } = gateway.auth;
    const hear = signals.hear.bind(signals);
    signals.hear = () => undefined;
    const questions = await Promise.all(
      some.map(async (machine) => {
        await machine.mine.remote(true);
        const asked = await machine.mine.ask({
          ...{ runId: machine.runId, ttlSeconds: 600 },
        });
        await connected(machine);
        await api.human(machine.owner).interventions.decide.mutate({
          ...{ id: asked.id, sessionId: asked.runId },
          decision: { kind: "permission", action: "approve" },
        });
        return { machine, id: asked.id };
      }),
    );
    const arrived = () =>
      questions.map(
        ({ machine, id }) =>
          new Set(
            machine.socket
              ?.commands()
              .filter(({ command }) => command.commandId === id)
              .map(({ command }) => command.commandId),
          ).size,
      );
    await pause(1_000);
    const early = arrived().reduce((a, b) => a + b, 0);
    signals.hear = hear;
    await docker("start", ...names.map(container));
    equal(early, 0);
    await until(() => arrived().every((n) => n === 1), "answers", 90_000);
    const foreign = questions.filter(({ machine }) =>
      machine.socket
        ?.commands()
        .some(({ command }) =>
          questions.some(
            (other) =>
              other.machine !== machine && other.id === command.commandId,
          ),
        ),
    );
    equal(foreign.length, 0);
    return "20 answers, each at its own machine";
  });
  await check("nothing private is in the logs of the containers", async () => {
    const all = (
      await Promise.all(names.map((name) => docker("logs", container(name))))
    ).join("");
    ok(all.length > 10_000);
    for (const text of [MARK, secret, ...machines.map((m) => m.mine.token)])
      ok(!all.includes(text), "A private value was logged");
    return `${String(Math.round(all.length / 1024))} KiB read`;
  });
  await check("the queue is empty and the workers stay small", async () => {
    await until(
      async () =>
        Object.values(await queue.counts()).every(
          ({ bytes, waiting, active }) => !bytes && !waiting && !active,
        ),
      "empty queue",
    );
    return (
      await docker(
        ...["stats", "--no-stream", "--format", "{{.MemUsage}}"],
        ...names.map(container),
      )
    ).replaceAll("\n", ", ");
  });
} catch (error) {
  results.push({ check: "the run itself", passed: false, detail: "" });
  console.error("The run ended early:", error);
} finally {
  for (const one of close.reverse())
    await Promise.resolve(one()).catch(() => undefined);
  const mine = ["-aq", "--filter", `label=matka.lab=${run}`];
  const left = (await docker("ps", ...mine)).split("\n").filter(Boolean);
  if (left.length) await docker("rm", "-f", "-v", ...left);
  await docker("network", "rm", run).catch(() => undefined);
  const failed = results.filter(({ passed }) => !passed).length;
  console.log(
    `${String(results.length - failed)} passed, ${String(failed)} failed.`,
    `Containers left: ${String((await docker("ps", ...mine)).length ? "some" : "none")}`,
  );
  process.exit(failed || !results.length ? 1 : 0);
}
