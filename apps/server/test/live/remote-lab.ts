import { spawn, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { deepStrictEqual, ok } from "node:assert/strict";
import { parseArgs } from "node:util";
import type { AgentKind, LaunchInput } from "@matka/protocol";
import { buildHarness, disposableDatabase } from "../helpers/harness.ts";

/**
 * The dashboard's calls → server → WebSocket → daemon → the real agent, and
 * its own hooks back again.
 *
 *   node --env-file=.env apps/server/test/live/remote-lab.ts claude|codex|copilot|gemini|grok|cursor|agy [--sign-in FILE] [--models ONE,OTHER [--efforts ONE,OTHER] [--short]] [--record]
 *
 * Isolated like cloud-lab.ts. Simulated are the Clerk identity and, without
 * --sign-in, the answers of the model. With it, three tiny prompts are sent.
 */
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    record: { type: "boolean", default: false },
    "sign-in": { type: "string" },
    /** Two of the agent's models: to start with, and to change to. */
    models: { type: "string" },
    /** The same for the levels of effort. */
    efforts: { type: "string" },
    /** Ends after that change. All of it would be too many requests a minute. */
    short: { type: "boolean", default: false },
  },
});
const [agent = ""] = positionals;
const signIn = values["sign-in"];
const kinds: Record<string, AgentKind> = {
  ...{ claude: "claude_code", codex: "codex" },
  ...{ copilot: "copilot", gemini: "gemini" },
  ...{ grok: "grok", cursor: "cursor", agy: "antigravity" },
};
const kind = kinds[agent];
if (!kind)
  throw new Error(`Usage: remote-lab.ts ${Object.keys(kinds).join("|")}`);
const probe = resolve(import.meta.dirname, "../../../../scripts/agent-probe");
const [prompt, reply] = signIn
  ? ([
      "Use no tools. Answer with nothing but the word pineapple in capitals.",
      /PINEAPPLE/u,
    ] as const)
  : (["LAB:plain", /[●⏺•✦] ?(?:ok|title)/u] as const);

const bridge = mkdtempSync(join(tmpdir(), "matka-lab-"));
const { database, cleanup } = await disposableDatabase();
const harness = buildHarness(database, { pollIntervalSeconds: 1 });
const server = await harness.listen({}, join(bridge, "server.sock"));
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
let isOver = false;
const LIMIT = Number(process.env["LAB_WAIT"] ?? 60_000);
const until = async <T>(
  label: string,
  read: () => Promise<T | undefined | false>,
  ms = LIMIT,
): Promise<T> => {
  const end = Date.now() + ms;
  for (;;) {
    const value = await read();
    if (value) return value;
    if (isOver || Date.now() > end) throw new Error(`Timed out: ${label}`);
    await pause(100);
  }
};
const file = <T>(name: string) =>
  Promise.resolve(
    existsSync(join(bridge, name)) &&
      (JSON.parse(readFileSync(join(bridge, name), "utf8")) as T),
  );
type Seen = {
  screens: Record<string, string>;
  sessions: string;
  events: string;
  status: string;
};
let lab: ChildProcess | undefined;
let asks = 0;
const look = (what = "look") => {
  const n = String(++asks);
  const path = join(bridge, `ask-${n}.json`);
  writeFileSync(`${path}.part`, JSON.stringify(what));
  renameSync(`${path}.part`, path);
  return until("the machine", () => file<Seen>(`answer-${n}.json`));
};

try {
  lab = spawn(
    process.execPath,
    [
      ...[join(probe, "lab/launch.ts"), agent, "slowCloudRemote"],
      ...["--shards", "1", "--out", join(bridge, "out")],
      ...(signIn ? ["--sign-in", `${agent}=${resolve(signIn)}`] : []),
    ],
    { env: { ...process.env, LAB_BRIDGE: bridge }, stdio: "inherit" },
  );
  const exited = once(lab, "exit").then(([code]) => {
    isOver = true;
    return code as number | null;
  });
  const person = harness.human("lab");
  await until(
    "a code",
    () => Promise.resolve(existsSync(join(bridge, "code"))),
    120_000,
  );
  await person.deviceAuth.approve.mutate(
    await harness.review("lab", readFileSync(join(bridge, "code"), "utf8")),
  );
  const { unseen } = await until("the owner", () =>
    file<{ unseen?: string }>("ready.json"),
  );
  const api = person.launches;
  const target = async () => {
    const [one] = (await api.targets.query()).items;
    if (!one) throw new Error("Nothing is offered");
    return one;
  };
  const {
    machine: { id: deviceId },
    offer,
  } = await target();
  const mine = offer.agents.find((one) => one.agent === kind);
  deepStrictEqual(mine?.state, "ready");
  const choices = { policy: offer.policy, runtime: mine.runtime };
  const send = async (request: LaunchInput["request"]) => {
    const { launch } = await api.request.mutate({
      ...{ deviceId, idempotencyKey: randomUUID(), request },
    });
    return launch.id;
  };
  const reaches = async (id: string, state: string, isApplied = false) => {
    try {
      return await until(state, async () => {
        const one = await api.get.query({ id });
        return (
          one.state === state && (!isApplied || one.prompt === "applied") && one
        );
      });
    } catch (error) {
      const { screens, events } = await look();
      const one = await api.get.query({ id });
      throw new Error(
        `${String(error)}: ${JSON.stringify(one)}\n${events}\n${Object.values(screens).join("\n---\n")}`,
      );
    }
  };
  const nativeOf = async (sessionId: string | null) =>
    (
      await database.pool.query<{ id: string }>(
        "SELECT agent_session_id AS id FROM sessions WHERE id = $1",
        [sessionId],
      )
    ).rows[0]?.id;
  const answered = async (wanted = reply) => {
    let shown = "";
    const { screens } = await until("the answer", async () => {
      const now = await look();
      shown = Object.values(now.screens).join("\n---\n");
      return wanted.test(shown) && now;
    }).catch((error: unknown) => {
      throw new Error(`${String(error)}:\n${shown}`);
    });
    return Object.values(screens).join("\n");
  };
  const stop = async (launchId: string) => {
    await until("the offer to stop", async () =>
      (await target()).offer.running.includes(launchId),
    );
    await reaches(await send({ type: "stop", launchId }), "stopped");
    // Nothing of it is left on the machine.
    await until("the end", async () => {
      const now = await look();
      return (
        !Object.keys(now.screens).length && now.status.includes("0 running")
      );
    });
  };
  const timed = async (request: LaunchInput["request"]) => {
    const began = Date.now();
    const id = await send(request);
    const { sessionId } = await reaches(id, "running", true);
    return { id, sessionId, ms: Date.now() - began };
  };
  const projectId = offer.projects[0]?.id ?? "";
  // It is asked after the first offer, one agent after another.
  const models = await until("the models", async () => {
    const { offer: now } = await target();
    return now.agents.find((one) => one.agent === kind)?.models ?? undefined;
  }).catch(() => null);
  const listed = (await target()).offer.conversations ?? [];
  if (unseen)
    ok(
      listed.some((one) => one.agentSessionId === unseen),
      "The conversation from before is not listed",
    );
  const [model, another] = values.models?.split(",") ?? [];
  const [effort, anotherEffort] = values.efforts?.split(",") ?? [];
  if (another) writeFileSync(join(bridge, "wanted"), another);

  const begun = await timed({
    ...{ type: "start", agent: kind, projectId, ...choices, prompt },
    ...(model ? { model } : {}),
    ...(effort ? { effort } : {}),
  });
  const native = await nativeOf(begun.sessionId);
  await answered();
  // Another model for the conversation that is open right now.
  let changed: Awaited<ReturnType<typeof timed>> | undefined;
  // The first answer is still on the screen, so a real model is asked for
  // another word. What a scripted one was asked for is in `modelsAsked`.
  const next = signIn ? prompt.replace("pineapple", "mango") : prompt;
  if (another) {
    const change = await until("the offer to change", async () => {
      const now = await api.controls.query({
        sessionId: begun.sessionId ?? "",
      });
      return now.change ?? undefined;
    });
    deepStrictEqual(change.runtime, mine.runtime);
    deepStrictEqual(change.using, { model, effort: effort ?? null });
    changed = await timed({
      ...{ type: "resume", sessionId: begun.sessionId ?? "" },
      ...{ ...choices, prompt: next, model: another, replaces: begun.id },
      ...(anotherEffort ? { effort: anotherEffort } : {}),
    });
    deepStrictEqual(changed.sessionId, begun.sessionId, "Another session");
    deepStrictEqual(await nativeOf(changed.sessionId), native);
    await answered(signIn ? /MANGO/u : reply);
    deepStrictEqual(Object.keys((await look()).screens).length, 1);
  }
  await stop(changed?.id ?? begun.id);

  const everything = async () => {
    // The machine sees the end a moment after its program is gone.
    const again = await until("resume", async () => {
      const { resume } = await api.controls.query({
        sessionId: begun.sessionId ?? "",
      });
      return resume ?? undefined;
    });
    deepStrictEqual(again.runtime, mine.runtime);
    const resumed = await timed({
      ...{ type: "resume", sessionId: begun.sessionId ?? "" },
      ...{ ...choices, prompt },
    });
    deepStrictEqual(resumed.sessionId, begun.sessionId, "Another session");
    deepStrictEqual(await nativeOf(resumed.sessionId), native);
    await answered();
    const taken = await send({
      ...{ type: "resume_native", agent: kind, agentSessionId: native ?? "" },
      ...{ ...choices, prompt },
    }).then(
      async (id) => (await reaches(id, "refused")).reason,
      (error: unknown) => String(error),
    );
    await stop(resumed.id);

    const unknown = await reaches(
      await send({
        ...{ type: "resume_native", agent: kind, agentSessionId: randomUUID() },
        ...{ ...choices, prompt },
      }),
      "refused",
    );
    let known: unknown = "not tested, to spare the account";
    if (unseen) {
      const one = await timed({
        ...{ type: "resume_native", agent: kind, agentSessionId: unseen },
        ...{ ...choices, prompt },
      });
      deepStrictEqual(await nativeOf(one.sessionId), unseen);
      ok(one.sessionId !== begun.sessionId);
      await stop(one.id);
      known = "its own conversation, tracked from then on";
    }
    let plan: unknown = "not offered";
    if (mine.modes.includes("plan")) {
      const one = await timed({
        ...{ type: "start", agent: kind, projectId, ...choices, prompt },
        mode: "plan",
      });
      const screen = await answered();
      plan = screen
        .split("\n")
        .filter((line) => /\bplan\b/iu.test(line))
        .map((line) => line.trim());
      await stop(one.id);
    }
    return {
      resume: {
        sameSession: true,
        sameConversation: true,
        seconds: Math.ceil(resumed.ms / 1_000),
      },
      whileOpen: taken,
      unknownConversation: unknown.reason,
      unseenConversation: known,
      planMode: plan,
    };
  };
  const rest = values.short ? {} : await everything();
  const last = await look("done");
  ok((await exited) === 0, "The lab failed");
  const report = JSON.parse(
    readFileSync(join(bridge, `out/${agent}-slowCloudRemote.json`), "utf8"),
  ) as { version: string; results: Record<string, object> };
  const evidence = {
    agent,
    version: report.version,
    real: `agent binary, interface, hooks, CLI, daemon, tmux, WebSocket, PostgreSQL${signIn ? ", model" : ""}`,
    simulated: signIn ? "Clerk identity" : "model answers, Clerk identity",
    ...report.results["slowCloudRemote"],
    start: { applied: true, seconds: Math.ceil(begun.ms / 1_000) },
    models: models && {
      ...{ source: models.source, count: models.items.length },
    },
    conversationsListed: listed.length,
    ...(changed && {
      changedModel: {
        ...{ from: model, to: another, sameSession: true },
        ...(effort ? { effortFrom: effort, effortTo: anotherEffort } : {}),
        seconds: Math.ceil(changed.ms / 1_000),
      },
    }),
    ...(existsSync(join(bridge, "models"))
      ? {
          // What reached the scripted model, in this order.
          modelsAsked: [
            ...new Set(
              readFileSync(join(bridge, "models"), "utf8").trim().split("\n"),
            ),
          ],
        }
      : {}),
    ...rest,
    stopped: true,
    sessionsLeftOpen: last.sessions
      .split("\n")
      .filter((line) => / {2}(?:idle|working|waiting)/u.test(line)).length,
    launches: (await api.list.query({})).items.map(({ state }) => state).sort(),
  };
  console.log(JSON.stringify(evidence, null, 2));
  if (values.record) {
    const directory = join(probe, "fixtures", agent);
    mkdirSync(directory, { recursive: true });
    writeFileSync(
      join(directory, `evidence-${values.short ? "models" : "remote"}.json`),
      JSON.stringify(evidence, null, 2) + "\n",
    );
  }
} finally {
  // Its namespace ends with it, also when this side failed.
  if (lab?.exitCode === null) {
    lab.kill("SIGTERM");
    await once(lab, "exit");
  }
  await server.close();
  await cleanup();
  rmSync(bridge, { recursive: true, force: true });
}
