/**
 * Many machines and agents at once, while things around them break:
 *
 *   docker build -f apps/worker/Dockerfile -t matka-worker .
 *   LAB_TMUX=<directory with bin/tmux> node lab/fleet.ts [image]
 *
 * Two environments share nothing: each has its own server, PostgreSQL, Redis
 * and two worker containers. In each, two people have five machines, and each
 * person has fifty sessions of Claude Code and Codex. At the end, every hook
 * that the agents fired and every line that was printed is looked for.
 */
import { deepStrictEqual, equal, ok } from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtempSync, writeFileSync } from "node:fs";
import { createServer, connect, type AddressInfo } from "node:net";
import { once } from "node:events";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { eq, schema } from "@matka/db/testing";
import { adapters } from "@matka/adapters";
import { BatchProducer } from "../../../packages/queue/dist/index.js";
import { sleep, World, type AgentName } from "./world-client.ts";

const image = process.argv[2] ?? "matka-worker";
const size = (name: string, fallback: number) =>
  Number(process.env[name] ?? fallback);
const ENVIRONMENTS = size("FLEET_ENVIRONMENTS", 2);
const PEOPLE = size("FLEET_PEOPLE", 2);
const MACHINES = size("FLEET_MACHINES", 5);
const SESSIONS = size("FLEET_SESSIONS", 10);
const LINES = size("FLEET_LINES", 2_000);
/** Each needs about 300 MB. */
const CLAUDES = size("FLEET_CLAUDES", 10);
const CHAOS = process.env["FLEET_CHAOS"] !== "off";
/** Also sends each agent messages that it did not ask for. */
const STEER = process.env["FLEET_STEER"] !== "off";

const run = randomBytes(3).toString("hex");
const root = mkdtempSync(join(tmpdir(), `matka-fleet-${run}-`));
const secret = randomBytes(12).toString("hex");
const exec = promisify(execFile);
const docker = async (...args: string[]) =>
  (await exec("docker", args, { maxBuffer: 2 ** 26 })).stdout.trim();
const label = `matka.lab=fleet-${run}`;
const began = performance.now();
const clock = () => `${((performance.now() - began) / 1_000).toFixed(0)} s`;
const say = (text: string) => {
  console.log(`[${clock()}] ${text}`);
};
/** Like the lab's `until`, but an outage is no answer. */
async function wait<T>(
  what: string,
  read: () => T | Promise<T>,
  ms = 120_000,
): Promise<NonNullable<Exclude<T, false>>> {
  for (const end = Date.now() + ms; ; await sleep(150)) {
    const value = await Promise.resolve()
      .then(read)
      .catch(() => undefined);
    if (value) return value as NonNullable<Exclude<T, false>>;
    if (Date.now() > end) throw new Error("Timed out: " + what);
  }
}
async function freePort() {
  const server = createServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address() as AddressInfo;
  await new Promise((done) => server.close(done));
  return port;
}
function semaphore(free: number) {
  const waiting: (() => void)[] = [];
  return async <T>(work: () => Promise<T>): Promise<T> => {
    if (free > 0) free--;
    else await new Promise<void>((next) => waiting.push(next));
    try {
      return await work();
    } finally {
      const next = waiting.shift();
      if (next) next();
      else free++;
    }
  };
}
const claudes = semaphore(CLAUDES);
const failures: string[] = [];
const count: Record<string, number> = {};
const add = (what: string, n = 1) => (count[what] = (count[what] ?? 0) + n);
const problem = (where: string, error: unknown) => {
  const text = `${where}: ${error instanceof Error ? error.message : String(error)}`;
  failures.push(text.slice(0, 600));
  say("✗ " + text.slice(0, 600));
};
const closing: (() => unknown)[] = [];

/** One server with everything it needs, apart from every other one. */
async function environment(name: string) {
  const network = `matka-fleet-${run}-${name}`;
  await docker("network", "create", "--label", label, network);
  const container = (one: string) => `${network}-${one}`;
  const start = (one: string, ...args: string[]) =>
    docker(
      ...["run", "-d", "--name", container(one), "--label", label],
      ...["--network", network, "--network-alias", one, ...args],
    );
  const [postgresPort, redisPort] = [await freePort(), await freePort()];
  await Promise.all([
    start(
      ...(["postgres", "--memory", "1g"] as const),
      ...["-p", `127.0.0.1:${String(postgresPort)}:5432`],
      ...["-e", `POSTGRES_PASSWORD=${secret}`, "postgres:17"],
    ),
    start(
      ...(["redis", "--memory", "512m"] as const),
      ...["-p", `127.0.0.1:${String(redisPort)}:6379`, "redis:7.4"],
      ...["redis-server", "--requirepass", secret, "--appendonly", "yes"],
      ...["--save", "", "--maxmemory-policy", "noeviction"],
    ),
  ]);
  const databaseReady = () =>
    wait("postgres", async () =>
      Boolean(
        await docker(
          ...["exec", container("postgres"), "pg_isready", "-U", "postgres"],
          ...["-h", "127.0.0.1"],
        ),
      ),
    );
  await databaseReady();
  const { connectDatabase, runMigrations } = await import("@matka/db");
  const connectionString = `postgresql://postgres:${secret}@127.0.0.1:${String(postgresPort)}/postgres`;
  await runMigrations(connectionString);
  const { buildHarness } =
    await import("../../../apps/server/test/helpers/harness.ts");
  const { listenToOthers } =
    await import("../../../apps/server/src/realtime/notices.ts");
  const { agents } = await import("../src/families/mcp/world.ts");
  const database = await connectDatabase({
    ...{ connectionString, poolSize: 10, logger: { log: () => undefined } },
  });
  database.pool.on("error", () => undefined);
  const queue = new BatchProducer({
    url: `redis://:${secret}@127.0.0.1:${String(redisPort)}`,
  });
  // People and their agents talk to one server, machines to another one, so
  // each answer has to pass PostgreSQL, the relay and the queue.
  const api = buildHarness(database, { pollIntervalSeconds: 1 });
  const gateway = buildHarness(
    ...([database, { pollIntervalSeconds: 1 }] as const),
    ...([undefined, undefined, queue] as const),
  );
  const notices = listenToOthers(connectionString, gateway.auth);
  await notices.ready();
  const apiServer = await api.listen();
  let server = await gateway.listen();
  const { port } = server;
  const inside = `postgresql://postgres:${secret}@postgres:5432/postgres`;
  const workers = ["worker-1", "worker-2"].map(container);
  await Promise.all(
    ["worker-1", "worker-2"].map((one) =>
      start(
        ...([one, "--memory", "256m", "--cpus", "1", "--read-only"] as const),
        ...["--cap-drop", "ALL", "-e", `DATABASE_URL=${inside}`],
        ...["-e", `REDIS_URL=redis://:${secret}@redis:6379`, image],
      ),
    ),
  );
  closing.push(async () => {
    writeFileSync(
      join(root, `${name}-gateway.log`),
      gateway.logs.lines.join("\n"),
    );
    await apiServer.close();
    await server.close();
    await notices.close();
    await queue.close();
    await database.close();
  });
  const expected = PEOPLE * MACHINES;
  /** How long until every machine is connected again. */
  async function back(what: string, trouble: () => Promise<unknown>) {
    say(`${name}: ${what}`);
    await trouble();
    const from = performance.now();
    await wait(what, () => server.sockets.size() >= expected, 150_000);
    const seconds = ((performance.now() - from) / 1_000).toFixed(1);
    say(
      `${name}: ${what}: all ${String(expected)} machines after ${seconds} s`,
    );
    return seconds;
  }
  const restart = (names: string[], ms: number) => async () => {
    await docker("kill", ...names);
    await sleep(ms);
    await docker("start", ...names);
  };
  return {
    ...{ name, api, database, queue, workers, container, back, databaseReady },
    ...{ agents: agents(api, apiServer.origin), sockets: () => server.sockets },
    /** What a machine sees instead of a network. */
    async bridge(directory: string) {
      const bridge = createServer((from) => {
        const to = connect(port, "127.0.0.1");
        const end = () => {
          from.destroy();
          to.destroy();
        };
        for (const side of [from, to]) side.on("error", end).on("close", end);
        from.pipe(to).pipe(from);
      }).listen(join(directory, "server.sock"));
      await once(bridge, "listening");
      closing.push(() => bridge.close());
    },
    troubles: [
      ["one worker is killed", restart(workers.slice(0, 1), 2_000)],
      [
        "every WebSocket breaks",
        () => {
          server.cut();
          return sleep(200);
        },
      ],
      ["all workers are killed", restart(workers, 4_000)],
      [
        "the server is gone for 5 seconds",
        async () => {
          await server.close();
          await sleep(5_000);
          server = await gateway.listen({}, port);
        },
      ],
      ["Redis is killed", restart([container("redis")], 2_000)],
      [
        "PostgreSQL is killed",
        async () => {
          await restart([container("postgres")], 2_000)();
          await databaseReady();
        },
      ],
    ] as [string, () => Promise<unknown>][],
  };
}
type Environment = Awaited<ReturnType<typeof environment>>;
type Agent = Awaited<ReturnType<Environment["agents"]["agent"]>>;
type Machine = {
  world: World;
  env: Environment;
  owner: string;
  helper: Agent;
  deviceId: string;
  sockets: () => Promise<{ now: number; most: number; upgrades: number }>;
};
type Session = {
  machine: Machine;
  name: string;
  agent: AgentName;
  id: string;
  runId: string;
  first: string[];
  text: string;
  /** Sent without being asked for. */
  texts: string[];
  done: boolean;
};
const machines: Machine[] = [];
const sessions: Session[] = [];
const printers: { machine: Machine; name: string; session: string }[] = [];

const questions = async ({ machine: { env }, runId }: Session) =>
  env.database.db
    .select()
    .from(schema.pendingInputs)
    .where(eq(schema.pendingInputs.sessionId, runId))
    .orderBy(schema.pendingInputs.createdAt);
const seen = ({ machine, id }: Pick<Session, "machine" | "id">) =>
  machine.world.call<string[]>("hooks", { session: id });

type Decision =
  | { kind: "permission"; action: "approve" | "deny" }
  | { kind: "question"; answers: string[] }
  | { kind: "reply"; text: string }
  | { kind: "prompt"; text: string };
/** True when it counted, false when somebody else was first. */
async function decide(
  { machine, runId }: Session,
  id: string,
  decision: Decision,
  way: "api" | "mcp",
) {
  if (way === "api") {
    const { status } = await machine.env.api
      .human(machine.owner)
      .interventions.decide.mutate({ id, sessionId: runId, decision });
    return status;
  }
  const target = { inputId: id, sessionId: runId };
  const [tool, input] =
    decision.kind === "permission"
      ? [`${decision.action}_input`, target]
      : [
          "reply_to_input",
          decision.kind === "question"
            ? { ...target, answers: decision.answers }
            : { ...target, text: decision.text },
        ];
  const result = await (decision.kind === "prompt"
    ? machine.helper.call("send_prompt", { ...target, text: decision.text })
    : machine.helper.call(tool, input));
  if (result.error) throw new Error(result.error);
  return String((result.data as { status?: string } | undefined)?.status);
}

/**
 * Answers what the agent asks now. While the server cannot be reached, the
 * agent asks at the machine instead, and is answered there like by a person.
 */
async function answer(
  session: Session,
  type: "permission" | "question" | "reply",
  decision: Decision,
  way: "api" | "mcp",
): Promise<"dashboard" | "machine"> {
  const { world } = session.machine;
  // Claude Code shows its own prompt at once, also while the server is asked.
  const patience = 15_000;
  const started = Date.now();
  for (; Date.now() - started < 240_000; await sleep(200)) {
    const open = (await questions(session).catch(() => [])).find(
      (row) => row.status === "waiting" && row.type === type,
    );
    if (open) {
      const status = await decide(session, open.id, decision, way).catch(
        (error: unknown) => {
          add(`refused: ${String(error).slice(0, 60)}`);
          return undefined;
        },
      );
      if (status) {
        add(`${type} answered by ${way}`);
        // The session may have moved on a moment before. The person is told
        // so, and sends it again to the next offer.
        const { state, reason } = await wait("fate", async () => {
          const found = await session.machine.env.api
            .human(session.machine.owner)
            .interventions.get.query({ id: open.id });
          return ["waiting", "submitted", "sent", "received"].includes(
            found.state,
          )
            ? undefined
            : found;
        });
        add(`${type}: ${state}${reason ? ` (${reason})` : ""}`);
        if (state === "handed_off") return "dashboard";
        // Then the agent asks at the machine, which is answered below.
      }
    } else if (type !== "reply" && Date.now() - started > patience) {
      const { asked } = await world.call<{ asked: boolean }>("state", {
        name: session.name,
      });
      if (!asked) continue;
      await world.call("reply", {
        name: session.name,
        allow: decision.kind !== "permission" || decision.action === "approve",
      });
      add(`${type} answered at the machine`);
      return "machine";
    }
  }
  throw new Error(`No ${type} was offered`);
}

/** Sends a message that nobody asked for, and follows it to `state`. */
async function steer(
  session: Session,
  text: string,
  way: "api" | "mcp",
  states: string[],
) {
  const { env, owner } = session.machine;
  const { sessions: all, interventions } = env.api.human(owner);
  session.texts.push(text);
  let sent = "";
  let state = "";
  for (let attempt = 0; attempt < 5; attempt++) {
    sent = "";
    // The same place and text again, however often an outage hides the result.
    await wait("steer", async () => {
      sent ||=
        (await all.get.query({ sessionId: session.runId })).promptInputId ?? "";
      if (!sent) return false;
      const status = await decide(session, sent, { kind: "prompt", text }, way);
      if (!["recorded", "repeated"].includes(status)) sent = "";
      return sent;
    });
    add(`message sent by ${way}`);
    const { reason } = await wait(
      `message to be ${states.join()}`,
      async () => {
        const found = await interventions.get.query({ id: sent });
        state = found.state;
        return (
          [...states, "not_delivered", "uncertain"].includes(state) && found
        );
      },
    ).catch((error: unknown) => {
      throw new Error(`${String(error)}: ${state}`);
    });
    add(`message: ${state}${reason ? ` (${reason})` : ""}`);
    if (state !== "not_delivered") return sent;
    // The person is told that it never arrived, and sends it again.
  }
  throw new Error("The message never arrived");
}

async function life(machine: Machine, n: number, agent: AgentName) {
  const { world, env } = machine;
  const name = `${world.name.replaceAll("-", "_")}_${agent}_${String(n)}`;
  const way = n % 2 ? "mcp" : "api";
  const id = await world.open(name, agent, "none");
  await sleep(700);
  const first = await seen({ machine, id });
  // An outage may be under way, and then a person tries again.
  // Nobody can choose it before its first hook made it known.
  await wait("track", () => world.matka("track", id).then(() => true));
  for (const step of ["share", "remote"] as const)
    await wait(step, async () => {
      const prompts = STEER && step === "remote" ? ["--prompts"] : [];
      await world.matka(step, id, ...prompts, "--yes");
      return true;
    });
  const row = await wait("run", async () =>
    (
      await env.database.db
        .select()
        .from(schema.sessions)
        .where(eq(schema.sessions.agentSessionId, id))
    ).at(-1),
  );
  const text = `MSG-${name}-${randomBytes(3).toString("hex")}`;
  const session: Session = {
    ...{ machine, name, agent, id, runId: row.id, first, text, done: false },
    texts: [],
  };
  sessions.push(session);
  equal(row.deviceId, machine.deviceId);
  const turns = async () => (await world.state(name)).turns;
  const finished = (before: number) =>
    wait("turn", async () => (await turns()) > before, 180_000).catch(
      async (error: unknown) => {
        const seconds = (at: Date | null) =>
          at ? Math.round((Date.now() - at.getTime()) / 1_000) : "-";
        const history = (await questions(session)).map((row) =>
          [
            ...[
              row.type,
              row.status,
              `asked ${String(seconds(row.createdAt))}`,
            ],
            `answered ${String(seconds(row.answeredAt))}`,
            `received ${String(seconds(row.receivedAt))}`,
            `handed ${String(seconds(row.handedOffAt))}`,
          ].join(" "),
        );
        throw new Error(
          `${String(error)} ${JSON.stringify(await world.state(name))} ${history.join("; ")}. Seconds ago`,
        );
      },
    );

  let before = await turns();
  await world.prompt(name, "LAB:read");
  // Codex asks for every command here, Claude Code not for one that reads.
  if (agent === "codex")
    await answer(
      ...([session, "permission"] as const),
      { kind: "permission", action: "approve" },
      way,
    );
  await finished(before);

  // A permission, allowed or denied, by the API or by a connected agent.
  const allow = n % 3 !== 0;
  const file = `file_${name}`;
  before = await turns();
  await world.prompt(name, `LAB:touch FILE-${file}`);
  const own = (what: string) =>
    `${what}-${name}-${randomBytes(3).toString("hex")}`;
  if (STEER) {
    // While it waits for a permission, which the message must not give.
    const open = await wait(
      "a permission",
      async () =>
        (await questions(session)).find(
          ({ type, status }) => type === "permission" && status === "waiting",
        ),
      15_000,
      // During an outage the agent asks at the machine only.
    ).catch(() => undefined);
    await steer(session, own("APPROVE"), way, ["received", "handed_off"]);
    await sleep(300);
    equal(await world.made(file), false, "A message gave a permission");
    if (open) {
      const { state, reason } = await env.api
        .human(machine.owner)
        .interventions.get.query({ id: open.id });
      add(
        `permission after a message: ${state}${reason ? ` (${reason})` : ""}`,
      );
    }
  }
  await answer(
    ...([session, "permission"] as const),
    { kind: "permission", action: allow ? "approve" : "deny" },
    way,
  );
  await finished(before);
  equal(await world.made(file), allow, "The command did not follow the answer");

  if (STEER) {
    // Codex starts working on it. Claude Code gets it when it works again.
    before = await turns();
    const idle = own("IDLE");
    if (agent === "codex")
      await steer(session, `LAB:plain ${idle}`, way, ["handed_off"]);
    else {
      const sent = await steer(session, idle, way, ["received"]);
      // On a busy computer the hooks of a turn may start too late to take it.
      // Then it waits for the next turn.
      for (let turn = 1; ; turn++) {
        await world.prompt(name, "LAB:read");
        await finished(before);
        const state = await wait(
          "message to be handed_off",
          async () => {
            const found = await env.api
              .human(machine.owner)
              .interventions.get.query({ id: sent });
            return found.state !== "received" && found.state;
          },
          10_000,
        ).catch(() => "received");
        add(`message to an idle Claude: ${state}, turn ${String(turn)}`);
        if (state !== "received") break;
        if (turn === 5) throw new Error("No turn took the message");
        before = await turns();
      }
      before = -1;
    }
    await finished(before);
  }

  // Text for exactly this session.
  before = await turns();
  if (STEER && agent === "codex") session.text = "";
  else if (agent === "claude") {
    await world.prompt(name, `LAB:ask FILE-${file}`);
    const where = await answer(
      ...([session, "question"] as const),
      { kind: "question", answers: [text] },
      way,
    );
    if (where === "machine") session.text = "";
  } else
    await answer(
      ...([session, "reply"] as const),
      { kind: "reply", text: `LAB:plain ${text}` },
      way,
    );
  if (session.text || agent === "claude") await finished(before);
  before = await turns();
  await world.prompt(name, "LAB:plain");
  await finished(before);
  await sleep(500);
  await world.call("end", { name });
  session.done = true;
  add(`${agent} sessions finished`);
}

async function print(machine: Machine) {
  const { world } = machine;
  const name = `printer_${world.name.replaceAll("-", "_")}`;
  const { run: short, session } = await world.call<{
    run: string;
    session: string;
  }>("printer", { name, lines: LINES });
  await wait("printer", async () =>
    (await world.matka("sessions")).includes(session.slice(-8)),
  );
  await world.matka("track", session);
  await wait("share", async () => {
    await world.matka("share", session, "--yes");
    return true;
  });
  await wait("upload", async () => {
    await world.matka("logs", short, "upload", "--yes");
    return true;
  });
  await world.call("print", { name });
  printers.push({ machine, name, session });
}

/** Every hook the agent fired, once, under the right session. */
async function verifyEvents(session: Session) {
  const { machine, agent, runId, first, name } = session;
  const kind = agent === "claude" ? "claude_code" : "codex";
  const installed = new Set<string>(
    adapters[kind].hooks.map(({ event }) => event),
  );
  let expected: string[] = [];
  let unrecorded = false;
  let rows: { seq: bigint; source: string }[] = [];
  await wait(
    "events",
    async () => {
      // The last hooks may still be on their way to both.
      expected = (await seen(session))
        .slice(first.length)
        .filter(
          (hook) => installed.has(hook) && hook !== "UserPromptExpansion",
        );
      // The lab ended the session itself, so exactly one is right. Its
      // recorder is a hook too, and on a busy computer the agent sometimes
      // exits before that one has written.
      unrecorded = session.done && !expected.includes("SessionEnd");
      if (unrecorded) expected.push("SessionEnd");
      expected.sort();
      rows = (
        await machine.env.database.db
          .select()
          .from(schema.events)
          .where(eq(schema.events.sessionId, runId))
      ).map(({ seq, payload }) => ({
        ...{ seq, source: String(payload.data["source"]) },
      }));
      return (
        rows.filter(({ source }) => installed.has(source)).length ===
        expected.length
      );
    },
    90_000,
  ).catch(() => undefined);
  const kept = rows
    .map(({ source }) => source)
    .filter((source) => installed.has(source))
    .sort();
  add("hooks fired", expected.length);
  if (unrecorded) add("session ends that only Matka recorded");
  add("hooks stored", kept.length);
  deepStrictEqual(kept, expected, `${name}: hooks differ`);
  equal(new Set(rows.map(({ seq }) => seq)).size, rows.length, "Same number");
}

let step = "start";
try {
  const environments = await Promise.all(
    ["blue", "green", "red", "white"].slice(0, ENVIRONMENTS).map(environment),
  );
  say(`${String(ENVIRONMENTS)} environments are up`);
  step = "machines";
  const pairing = environments.flatMap((env) =>
    Array.from({ length: PEOPLE }, (_, person) => ({
      env,
      owner: `${env.name}${String(person)}`,
    })),
  );
  await Promise.all(
    pairing.map(async ({ env, owner }) => {
      const helper = await env.agents.agent(owner).catch(() => undefined);
      await env.api.human(owner).sessions.setLogSettings.mutate({
        ...{ terminalOutput: true, retentionDays: 30 },
      });
      for (let n = 0; n < MACHINES; n++) {
        const world = new World(`${owner}-m${String(n)}`, root);
        closing.push(() => {
          world.stop();
        });
        await env.bridge(world.bridge);
        await world.ready();
        const userCode = await world.call<string>("login");
        await env.api
          .human(owner)
          .deviceAuth.approve.mutate(await env.api.review(owner, userCode));
        const { code, text } = await world.call<{ code: number; text: string }>(
          "loggedIn",
        );
        equal(code, 0, text);
        await world.call("startDaemon");
        const devices = await env.api.human(owner).devices.list.query();
        const device = devices.find(({ name }) => name === world.name);
        ok(device && helper, "The machine is not listed");
        machines.push({
          ...{ world, env, owner, helper, deviceId: device.id },
          sockets: world.sockets,
        });
      }
    }),
  );
  await wait("connections", () =>
    environments.every((env) => env.sockets().size() === PEOPLE * MACHINES),
  );
  say(`${String(machines.length)} machines are paired and connected`);
  step = "work";
  const total = machines.length * SESSIONS;
  const times: Record<string, string> = {};
  let working = true;
  const progress = setInterval(() => {
    say(
      `${String(count["ended"] ?? 0)} of ${String(total)} sessions ended, ${environments.map((env) => `${env.name} ${String(env.sockets().size())} connected`).join(", ")}`,
    );
  }, 20_000);
  const chaos = Promise.all(
    environments.map(async (env, index) => {
      if (!CHAOS) return;
      for (const [n, [what, trouble]] of env.troubles.entries()) {
        const due = (total * (n + 1)) / (env.troubles.length + 2);
        while (working && (count["ended"] ?? 0) < due + index) await sleep(200);
        if (!working) return;
        times[`${env.name}: ${what}`] = await env.back(what, trouble);
      }
    }),
  );
  await Promise.all(
    machines.map(async (machine) => {
      await print(machine).catch((error: unknown) => {
        problem(`${machine.world.name} printer`, error);
      });
      const each = (agent: AgentName) => async (n: number) => {
        const work = () =>
          life(machine, n, agent).catch((error: unknown) => {
            problem(`${machine.world.name} ${agent} ${String(n)}`, error);
          });
        await (agent === "claude" ? claudes(work) : work());
        add("ended");
      };
      const half = Math.floor(SESSIONS / 2);
      // Codex sessions share one process, Claude Code ones are one each.
      await Promise.all([
        ...Array.from({ length: SESSIONS - half }, (_, n) => each("codex")(n)),
        (async () => {
          for (let n = 0; n < half; n++) await each("claude")(n);
        })(),
      ]);
    }),
  );
  working = false;
  clearInterval(progress);
  await chaos.catch((error: unknown) => {
    problem("chaos", error);
  });
  say(`${String(sessions.length)} of ${String(total)} sessions ran`);

  step = "verification";
  await Promise.all(
    sessions.map((session) =>
      verifyEvents(session).catch((error: unknown) => {
        problem("events", error);
      }),
    ),
  );
  await Promise.all(
    printers.map(async ({ machine, name, session }) => {
      const read = async () => {
        const { db } = machine.env.database;
        const [run] = await db
          .select()
          .from(schema.sessions)
          .where(eq(schema.sessions.agentSessionId, session));
        const rows = await db
          .select()
          .from(schema.transcriptEntries)
          .where(eq(schema.transcriptEntries.sessionId, run?.id ?? ""))
          .orderBy(schema.transcriptEntries.seq);
        const all = rows
          .flatMap(({ content }) =>
            (
              content as unknown as {
                blocks: { data: { records: { text?: string }[] } }[];
              }
            ).blocks.flatMap(({ data }) =>
              data.records.map(({ text = "" }) => text),
            ),
          )
          .join("");
        return [...all.matchAll(/PRINTED (\w+) (\d+) \./gu)].map(
          ([, from, n]) => ({ from, n: Number(n) }),
        );
      };
      let found: Awaited<ReturnType<typeof read>> = [];
      await wait(
        "lines",
        async () => (found = await read()).length >= LINES,
        90_000,
      ).catch(() => undefined);
      add("lines printed", LINES);
      add("lines stored", found.length);
      try {
        deepStrictEqual(
          found.map(({ n }) => n),
          Array.from({ length: LINES }, (_, n) => n),
          `${name}: ${String(found.length)} of ${String(LINES)} lines`,
        );
        ok(
          found.every(({ from }) => from === name),
          "Foreign lines",
        );
      } catch (error) {
        problem("lines", error);
      }
    }),
  );
  // Each text at the model of exactly its session, on no other machine. What
  // Matka said about it has to be true.
  const said = new Map<string, string>();
  for (const env of environments) {
    const { db } = env.database;
    const fates = new Map(
      (await db.select().from(schema.approvalAudit))
        .filter(({ action }) =>
          ["rejected", "delivery_uncertain"].includes(action),
        )
        .map(({ pendingInputId, action }) => [pendingInputId, action]),
    );
    for (const row of await db.select().from(schema.pendingInputs)) {
      const decision = row.answer?.metadata?.["decision"] as
        { text?: string } | undefined;
      const state = row.handedOffAt
        ? "passed on"
        : (fates.get(row.id) ?? "waiting");
      // Sent again after it did not arrive, the later one counts.
      if (decision?.text && said.get(decision.text) !== "passed on")
        said.set(decision.text, state);
    }
  }
  await Promise.all(
    sessions
      .filter(({ done }) => done)
      .flatMap(({ text, texts, name }) =>
        [text, ...texts].filter(Boolean).map((one) => ({ text: one, name })),
      )
      .map(async ({ text, name }) => {
        const reached = (
          await Promise.all(machines.map(({ world }) => world.reached(text)))
        ).flat();
        const copies = Math.max(
          0,
          ...(await Promise.all(
            machines.map(({ world }) => world.call<number>("copies", { text })),
          )),
        );
        if (copies > 1)
          problem("text", `${name} got ${String(copies)} copies of ${text}`);
        const state =
          [...said].find(([sent]) => sent.endsWith(text))?.[1] ?? "passed on";
        add(`texts ${state}`);
        const right =
          state === "passed on"
            ? reached.join() === name
            : state === "delivery_uncertain"
              ? ["", name].includes(reached.join())
              : !reached.length;
        if (reached.join() === name) add("texts at exactly their session");
        if (!right)
          problem(
            "text",
            `${name} reached ${reached.join() || "nobody"}, ${state}: ${text}`,
          );
      }),
  );
  // Nobody sees or answers anything of somebody else, also not by MCP.
  for (const { machine, runId } of sessions.slice(0, 20)) {
    const other = machines.find(
      ({ owner, env }) => owner !== machine.owner && env === machine.env,
    );
    if (!other) continue;
    const { error } = await other.helper.call("get_session", {
      sessionId: runId,
    });
    if (error) add("foreign reads refused");
    else problem("isolation", "A foreign session was readable");
  }
  for (const machine of machines) {
    const { now, most, upgrades } = await machine.sockets();
    add("connections made", upgrades);
    if (now !== 1 || most > 2)
      problem(
        machine.world.name,
        `${String(now)} connections, ${String(most)} at most`,
      );
  }
  const steps: Record<string, number[]> = {
    "answer to machine": [],
    "answer to the sending server": [],
    "sending to the confirmation": [],
  };
  for (const env of environments) {
    const { db } = env.database;
    const attempts = new Map<string, number>();
    for (const row of await db.select().from(schema.approvalAudit))
      if (row.action === "delivery_attempted")
        attempts.set(
          row.pendingInputId,
          Math.min(
            row.createdAt.getTime(),
            attempts.get(row.pendingInputId) ?? Infinity,
          ),
        );
    for (const row of await db.select().from(schema.pendingInputs)) {
      const sent = attempts.get(row.id);
      if (!row.answeredAt || !row.receivedAt || !sent) continue;
      const [answered, received] = [
        row.answeredAt.getTime(),
        row.receivedAt.getTime(),
      ];
      steps["answer to machine"]?.push(received - answered);
      steps["answer to the sending server"]?.push(sent - answered);
      steps["sending to the confirmation"]?.push(received - sent);
    }
  }
  for (const [what, all] of Object.entries(steps)) {
    all.sort((a, b) => a - b);
    const at = (part: number) => all[Math.floor(all.length * part)] ?? 0;
    say(
      `From ${what}, ${String(all.length)}: median ${String(at(0.5))} ms, 95% ${String(at(0.95))} ms, longest ${String(all.at(-1) ?? 0)} ms`,
    );
  }
  step = "end";
  console.log(JSON.stringify({ count, backAfterSeconds: times }, null, 2));
} catch (error) {
  problem(step, error);
} finally {
  for (const one of closing.reverse())
    await Promise.race([
      Promise.resolve()
        .then(one)
        .catch(() => undefined),
      // Whatever hangs must not keep the containers.
      new Promise((resolve) => setTimeout(resolve, 5_000)),
    ]);
  const mine = ["-aq", "--filter", `label=${label}`];
  const left = (await docker("ps", ...mine)).split("\n").filter(Boolean);
  if (left.length) await docker("rm", "-f", "-v", ...left);
  const networks = await docker(
    ...["network", "ls", "-q", "--filter", `label=${label}`],
  );
  for (const one of networks.split("\n").filter(Boolean))
    await docker("network", "rm", one);
  writeFileSync(
    join(root, "report.json"),
    JSON.stringify({ count, failures }, null, 2) + "\n",
  );
  console.log(
    `${step === "end" ? "Complete" : "Stopped at " + step}. ${String(failures.length)} failures. ${root}/report.json`,
  );
  process.exit(failures.length || step !== "end" ? 1 : 0);
}
