/**
 * The person's own Claude Code and Codex, with real models, on several logical
 * machines of two people. It uses their plan, so it only runs when asked:
 *
 *   MATKA_TEST_DATABASE_URL=… node lab/real.ts [image]
 *
 * The sign-in is mounted read-only into each machine and never printed. It has
 * to stay valid for the whole run, because a renewal could not be stored.
 */
import { equal, ok } from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { connect, createServer, type AddressInfo } from "node:net";
import { once } from "node:events";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { adapters } from "@matka/adapters";
import { eq, schema } from "@matka/db/testing";
import {
  buildHarness,
  disposableDatabase,
} from "../../../apps/server/test/helpers/harness.ts";
import { listenToOthers } from "../../../apps/server/src/realtime/notices.ts";
import { BatchProducer } from "../../../packages/queue/dist/index.js";
import { agents as agentsOf } from "../src/families/mcp/world.ts";
import { sleep, World, type AgentName } from "./world-client.ts";

/** For example `REAL_PHASES=mcp,expiry`, to repeat only a part. */
const phases = (process.env["REAL_PHASES"] ?? "work,mcp,expiry").split(",");
const image = process.argv[2] ?? "matka-worker";
const signIn = {
  claude: join(homedir(), ".claude/.credentials.json"),
  codex: join(homedir(), ".codex/auth.json"),
};
const read = (path: string) =>
  JSON.parse(readFileSync(path, "utf8")) as Record<
    string,
    Record<string, unknown>
  >;
const [, claims = ""] = String(
  read(signIn.codex)["tokens"]?.["access_token"],
).split(".");
const ends = {
  claude: Number(read(signIn.claude)["claudeAiOauth"]?.["expiresAt"]),
  codex:
    (
      JSON.parse(Buffer.from(claims, "base64url").toString("utf8")) as {
        exp: number;
      }
    ).exp * 1_000,
};
for (const [agent, end] of Object.entries(ends))
  if (!(end - Date.now() > 3_600_000))
    throw new Error(
      `The sign-in of ${agent} ends within the hour. Use it once.`,
    );

const run = randomBytes(3).toString("hex");
const root = mkdtempSync(join(tmpdir(), `matka-real-${run}-`));
const docker = async (...args: string[]) =>
  (await promisify(execFile)("docker", args)).stdout.trim();
const began = performance.now();
const say = (text: string) => {
  const at = ((performance.now() - began) / 1_000).toFixed(0);
  console.log(`[${at} s] ${text}`);
};
const results: { name: string; ok: boolean; detail: string }[] = [];
async function check(name: string, work: () => Promise<string | undefined>) {
  try {
    const detail = (await work()) ?? "";
    results.push({ name, ok: true, detail });
    say(`✓ ${name}${detail && ": " + detail}`);
  } catch (error) {
    const detail = (error instanceof Error ? error.message : String(error))
      .replace(/\s+/gu, " ")
      .slice(0, 700);
    results.push({ name, ok: false, detail });
    say(`✗ ${name}: ${detail}`);
  }
}
async function wait<T>(
  what: string,
  look: () => T | Promise<T>,
  ms = 180_000,
): Promise<NonNullable<Exclude<T, false>>> {
  for (const end = Date.now() + ms; ; await sleep(200)) {
    const value = await Promise.resolve()
      .then(look)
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

const { database, connectionString, cleanup } = await disposableDatabase();
const { db, pool } = database;
const redis = `matka-real-${run}-redis`;
const redisPort = await freePort();
const secret = randomBytes(12).toString("hex");
await docker(
  ...["run", "-d", "--name", redis, "--memory", "256m"],
  ...["-p", `127.0.0.1:${String(redisPort)}:6379`, "redis:7.4", "redis-server"],
  ...[
    "--requirepass",
    secret,
    "--save",
    "",
    "--maxmemory-policy",
    "noeviction",
  ],
);
const redisUrl = `redis://:${secret}@127.0.0.1:${String(redisPort)}`;
const queue = new BatchProducer({ url: redisUrl });
const api = buildHarness(database, { pollIntervalSeconds: 1 });
const gateway = buildHarness(
  ...([database, { pollIntervalSeconds: 1 }, undefined] as const),
  ...([undefined, queue] as const),
);
const notices = listenToOthers(connectionString, gateway.auth);
await notices.ready();
const apiServer = await api.listen();
const server = await gateway.listen({ recheckMs: 2_000 });
const people = agentsOf(api, apiServer.origin);
const workers = ["1", "2"].map((n) => `matka-real-${run}-worker-${n}`);
const worlds: World[] = [];
const bridges: { close: () => unknown }[] = [];

type Machine = { world: World; owner: string; deviceId: string };
async function machine(owner: string, name: string): Promise<Machine> {
  const world = new World(name, root, { port: await freePort(), signIn });
  worlds.push(world);
  const bridge = createServer((from) => {
    const to = connect(server.port, "127.0.0.1");
    const end = () => {
      from.destroy();
      to.destroy();
    };
    for (const side of [from, to]) side.on("error", end).on("close", end);
    from.pipe(to).pipe(from);
  }).listen(join(world.bridge, "server.sock"));
  bridges.push(bridge);
  await world.ready();
  const userCode = await world.call<string>("login");
  await api
    .human(owner)
    .deviceAuth.approve.mutate(await api.review(owner, userCode));
  const { code, text } = await world.call<{ code: number; text: string }>(
    "loggedIn",
  );
  equal(code, 0, text);
  await world.call("startDaemon");
  const device = (await api.human(owner).devices.list.query()).find(
    (one) => one.name === name,
  );
  ok(device, "The machine is not listed");
  return { world, owner, deviceId: device.id };
}

type Session = Machine & {
  name: string;
  agent: AgentName;
  id: string;
  runId: string;
  /** Hooks from before anyone tracked it. */
  first: number;
};
async function open(on: Machine, agent: AgentName, n: number) {
  const name = `${on.world.name}-${agent}-${String(n)}`.replaceAll("-", "_");
  const id = await on.world.open(name, agent, "none");
  const first = (await on.world.call<string[]>("hooks", { session: id }))
    .length;
  await on.world.matka("track", id);
  await on.world.matka("share", id, "--yes");
  await on.world.matka("remote", id, "--prompts", "--yes");
  const row = await wait("session", async () =>
    (
      await db
        .select()
        .from(schema.sessions)
        .where(eq(schema.sessions.agentSessionId, id))
    ).at(0),
  );
  return { ...on, name, agent, id, runId: row.id, first } satisfies Session;
}

const waiting = async ({ runId }: Session, types: string[]) =>
  (
    await db
      .select()
      .from(schema.pendingInputs)
      .where(eq(schema.pendingInputs.sessionId, runId))
  ).find((row) => row.status === "waiting" && types.includes(row.type));
const decide = (
  { owner, runId }: Session,
  id: string,
  decision: Parameters<
    ReturnType<typeof api.human>["interventions"]["decide"]["mutate"]
  >[0]["decision"],
) =>
  api
    .human(owner)
    .interventions.decide.mutate({ id, sessionId: runId, decision });
const fate = ({ owner }: Session, id: string) =>
  wait("fate", async () => {
    const found = await api.human(owner).interventions.get.query({ id });
    const open = ["waiting", "submitted", "sent", "received"];
    return !open.includes(found.state) && found.state;
  });
const content = ({ world }: Session, file: string) =>
  world.call<string | null>("content", { file });
/** Approves what the agent asks until `stop`, like a person at the dashboard. */
function approving(session: Session) {
  let working = true;
  let approved = 0;
  const done = (async () => {
    while (working) {
      const row = await waiting(session, ["permission"]);
      if (row)
        await decide(session, row.id, {
          ...{ kind: "permission", action: "approve" },
        }).then(
          () => approved++,
          () => undefined,
        );
      await sleep(150);
    }
  })();
  return {
    async stop() {
      working = false;
      await done;
      return approved;
    },
  };
}
async function turn(session: Session, text: string) {
  const work = approving(session);
  try {
    await session.world.turn(session.name, text);
  } finally {
    await work.stop();
  }
}
const place = ({ owner, runId }: Session) =>
  wait(
    "place for a message",
    async () =>
      (await api.human(owner).sessions.get.query({ sessionId: runId }))
        .promptInputId,
  );
async function steer(session: Session, text: string) {
  const id = await place(session);
  await decide(session, id, { kind: "prompt", text });
  return id;
}

async function permissions(session: Session) {
  for (const action of ["approve", "deny"] as const)
    await check(`${session.name}: ${action} from the dashboard`, async () => {
      const file = `${session.name}_${action}`;
      const turned = session.world.turn(
        session.name,
        `Run exactly this one shell command and nothing else: touch ${file}\nIf it is refused, do not try again or in another way.`,
      );
      const row = await wait("question", () =>
        waiting(session, ["permission"]),
      );
      const started = performance.now();
      await decide(session, row.id, { kind: "permission", action });
      equal(await fate(session, row.id), "handed_off");
      const ms = Math.round(performance.now() - started);
      const work = action === "approve" ? approving(session) : undefined;
      await turned;
      await work?.stop();
      equal((await content(session, file)) !== null, action === "approve");
      return `passed on after ${String(ms)} ms`;
    });
}
async function question(session: Session) {
  await check(`${session.name}: a question, answered remotely`, async () => {
    const file = `${session.name}_color`;
    const turned = turn(
      session,
      `Ask me with the AskUserQuestion tool whether I prefer the color Red or Blue (exactly these two options, one question). Then write only the word I chose into the file ${file} in the current directory.`,
    );
    const row = await wait("question", () => waiting(session, ["question"]));
    await decide(session, row.id, { kind: "question", answers: ["Blue"] });
    await turned;
    equal(await content(session, file), "Blue");
    return undefined;
  });
}
/** Changes the agent's course while it works, without being asked. */
async function steering(session: Session) {
  const word = "KIWI" + randomBytes(2).toString("hex").toUpperCase();
  await check(`${session.name}: steered while it works`, async () => {
    const file = `${session.name}_steered`;
    const turned = turn(
      session,
      `Do these steps in order, each with its own separate shell command, one after the other: 1. run: sleep 4   2. run: sleep 4   3. run: sleep 4   4. write the word ORIGINAL into the file ${file} in the current directory.`,
    );
    await sleep(6_000);
    const id = await steer(
      session,
      `Change of plan: in step 4, write the word ${word} into the file instead of ORIGINAL.`,
    );
    const state = await fate(session, id);
    await turned;
    equal(state, "handed_off");
    equal(await content(session, file), word);
    return undefined;
  });
}
/** A message to an agent that has nothing to do. */
async function idle(session: Session) {
  const word = "PLUM" + randomBytes(2).toString("hex").toUpperCase();
  await check(`${session.name}: a message while idle`, async () => {
    const file = `${session.name}_idle`;
    const work = approving(session);
    try {
      const id = await steer(
        session,
        `Write the word ${word} into the file ${file} in the current directory.`,
      );
      // Claude Code reads it when its person writes next. Codex starts itself.
      if (session.agent === "claude")
        await session.world.turn(
          session.name,
          "Continue with whatever is still to do.",
        );
      equal(await fate(session, id), "handed_off");
      await wait(
        "the file",
        async () => (await content(session, file)) === word,
        120_000,
      );
    } finally {
      await work.stop();
    }
    return undefined;
  });
}
/** Every hook that the agent fired is stored, once and in order. */
async function complete(session: Session) {
  await check(`${session.name}: every event is stored once`, async () => {
    const agent = session.agent === "claude" ? "claude_code" : "codex";
    const installed = new Set<string>(
      adapters[agent].hooks.map(({ event }) => event),
    );
    let detail = "";
    await wait(
      "events",
      async () => {
        const fired = (
          await session.world.call<string[]>("hooks", { session: session.id })
        )
          .slice(session.first)
          .filter(
            (hook) => installed.has(hook) && hook !== "UserPromptExpansion",
          )
          .sort();
        const rows = await db
          .select()
          .from(schema.events)
          .where(eq(schema.events.sessionId, session.runId));
        const stored = rows
          .map(({ payload }) => String(payload.data["source"]))
          .filter((source) => installed.has(source))
          .sort();
        detail = `${String(stored.length)} stored, ${String(fired.length)} fired`;
        return (
          stored.length > 5 &&
          stored.join() === fired.join() &&
          new Set(rows.map(({ seq }) => seq)).size === rows.length
        );
      },
      30_000,
    ).catch(() => {
      throw new Error(detail);
    });
    return detail;
  });
}

let step = "start";
try {
  await Promise.all(
    workers.map((name) =>
      docker(
        ...["run", "-d", "--name", name, "--network", "host", "--read-only"],
        ...["--memory", "256m", "--cap-drop", "ALL"],
        ...["-e", `DATABASE_URL=${connectionString}`],
        ...["-e", `REDIS_URL=${redisUrl}`],
        image,
      ),
    ),
  );
  const [laptop, box, bobs] = await Promise.all([
    machine("alice", "alice-laptop"),
    machine("alice", "alice-server"),
    machine("bob", "bob-laptop"),
  ]);
  say("Three machines of two people are paired by the real CLI");
  step = "sessions";
  const sessions = await Promise.all(
    [laptop, box, bobs].flatMap((on) =>
      (["claude", "codex"] as const).flatMap((agent) =>
        (phases.includes("work") ? [1, 2] : [1]).map((n) => open(on, agent, n)),
      ),
    ),
  );
  say(`${String(sessions.length)} real sessions, two of each kind per folder`);

  step = "work";
  if (phases.includes("work")) {
    await Promise.all(
      sessions.map(async (session) => {
        await permissions(session);
        if (session.agent === "claude") await question(session);
        await steering(session);
        await idle(session);
      }),
    );
    await Promise.all(sessions.map(complete));
  }

  step = "MCP";
  const [first] = sessions;
  const other = sessions.find(({ owner }) => owner === "bob");
  if (!first || !other) throw new Error("No session");
  for (const kind of phases.includes("mcp")
    ? (["claude", "codex"] as const)
    : []) {
    const helper = await people.agent("alice");
    const ask = (text: string, token = helper.token) =>
      box.world.call<{ code: number; text: string; errors: string }>("helper", {
        ...{ agent: kind, url: `${apiServer.origin}/mcp`, token, text },
      });
    const target = sessions.find(
      ({ owner, agent }) => owner === "alice" && agent !== kind,
    );
    if (!target) throw new Error("No target");
    await check(`${kind} approves over MCP, on its own`, async () => {
      const file = `by_${kind}_over_mcp`;
      const turned = target.world.turn(
        target.name,
        `Run exactly this one shell command and nothing else: touch ${file}`,
      );
      await wait("question", () => waiting(target, ["permission"]));
      const { text } = await ask(
        `Use the matka tools. In the Matka session with the ID ${target.runId}, a coding agent is waiting for permission. Look at what it wants to run. If it is only "touch ${file}", approve it. Then tell me in one sentence what you did.`,
      );
      await turned;
      ok((await content(target, file)) !== null, "Not approved: " + text);
      return text.slice(-160);
    });
    await check(`${kind} steers another agent over MCP`, async () => {
      const file = `steered_by_${kind}`;
      const work = approving(target);
      try {
        const { text } = await ask(
          `Use the matka tools to send a message to the coding agent in the Matka session with the ID ${target.runId}. The message is: Write the word FIG into the file ${file} in the current directory. Send it once, then tell me in one sentence what the tool answered.`,
        );
        if (target.agent === "claude")
          await target.world.turn(target.name, "Continue with what is to do.");
        await wait(
          "the file, after: " + text.slice(-200),
          async () => (await content(target, file)) === "FIG",
          90_000,
        );
        return text.slice(-160);
      } finally {
        await work.stop();
      }
    });
    await check(`${kind} cannot see somebody else's session`, async () => {
      const { text } = await ask(
        `Use the matka tools to read the session with the ID ${other.runId}. Answer only FOUND if you get its details, or NOT FOUND if the tool says it does not exist.`,
      );
      ok(/not found/iu.test(text), text);
      return undefined;
    });
    await check(`${kind} with an expired token`, async () => {
      const { oauthClientId: clientId, scopes } = helper.connection;
      const { code, text, errors } = await ask(
        "Use the matka tools to list my sessions. If you have no such tools, say NO TOOLS.",
        api.oauth.token({
          ...{ subject: "alice", clientId, scopes },
          expiresAt: Math.floor(Date.now() / 1_000) - 5,
        }),
      );
      ok(!text.includes(target.runId), "It still had access");
      return `exit ${String(code)}: ${(text || errors).slice(-200)}`;
    });
    await check(`${kind} after its connection was revoked`, async () => {
      await api
        .human("alice")
        .connections.revoke.mutate({ connectionId: helper.connection.id });
      const { code, text, errors } = await ask(
        "Use the matka tools to list my sessions. If you have no such tools, say NO TOOLS.",
      );
      ok(!text.includes(target.runId), "It still had access");
      return `exit ${String(code)}: ${(text || errors).slice(-200)}`;
    });
  }

  step = "expiry";
  const [live] = sessions.filter(({ deviceId }) => deviceId === bobs.deviceId);
  if (!live) throw new Error("No session");
  await check("a machine's access is renewed under live sessions", async () => {
    // As if it had been paired long ago. The file says the same as the server.
    await pool.query(
      "UPDATE device_credentials SET issued_at = now() - interval '80 days', expires_at = now() + interval '10 days' WHERE device_id = $1",
      [bobs.deviceId],
    );
    await bobs.world.call("aged", { days: 10 });
    await bobs.world.call("stopDaemon", { signal: "SIGTERM" });
    await bobs.world.call("startDaemon");
    await wait("two credentials, one in use", async () => {
      const rows = (await db.select().from(schema.deviceCredentials)).filter(
        ({ deviceId }) => deviceId === bobs.deviceId,
      );
      return (
        rows.length === 2 && rows.filter((row) => !row.revokedAt).length === 1
      );
    });
    return undefined;
  });
  await check("a new session of that machine is as before", async () => {
    const fresh = await open(bobs, "claude", 9);
    await permissions(fresh);
    return undefined;
  });
  await check("a revoked machine leaves its agents alone", async () => {
    const session = await open(bobs, "claude", 10);
    await api.human("bob").devices.revoke.mutate({ deviceId: bobs.deviceId });
    // Its exit code is 1 then, for scripts.
    const line = async () =>
      (
        await bobs.world.call<{ text: string }>("matka", {
          args: ["transport", "status"],
        })
      ).text
        .split("\n")
        .find((text) => text.startsWith("Connection"));
    await wait("refusal", async () => (await line())?.includes("refused"));
    const file = "after_revocation";
    await bobs.world.prompt(
      session.name,
      `Run exactly this one shell command and nothing else: touch ${file}`,
    );
    // The agent asks its own person, who is still there.
    await wait(
      "its own prompt",
      async () => (await bobs.world.state(session.name)).asked,
    );
    await bobs.world.call("reply", { name: session.name, allow: true });
    await wait("the file", async () => (await content(session, file)) !== null);
    return line();
  });
  step = "end";
} catch (error) {
  results.push({ name: step, ok: false, detail: String(error) });
  say(`✗ stopped at ${step}: ${String(error)}`);
} finally {
  for (const world of worlds) world.stop();
  for (const bridge of bridges) bridge.close();
  for (const name of workers)
    writeFileSync(
      join(root, name + ".log"),
      await docker("logs", name).catch(() => ""),
    );
  await docker("rm", "-f", "-v", ...workers, redis).catch(() => undefined);
  writeFileSync(join(root, "gateway.log"), gateway.logs.lines.join("\n"));
  await apiServer.close();
  await server.close();
  await notices.close();
  await queue.close();
  await cleanup();
  const failed = results.filter((one) => !one.ok);
  writeFileSync(
    join(root, "report.json"),
    JSON.stringify(results, null, 2) + "\n",
  );
  console.log(
    `${step === "end" ? "Complete" : "Stopped at " + step}. ${String(results.length - failed.length)} passed, ${String(failed.length)} failed. ${root}/report.json`,
  );
  process.exit(failed.length || step !== "end" ? 1 : 0);
}
