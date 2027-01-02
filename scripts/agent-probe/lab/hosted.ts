import { spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { adapters } from "../../../packages/adapters/src/index.ts";
import {
  answersWhenHosted,
  agentKindSchema,
  type AgentKind,
  type InterventionDecision,
} from "../../../packages/protocol/src/index.ts";
import { Store } from "../../../apps/cli/src/auth/store.ts";
import type { LinkListener } from "../../../apps/cli/src/link/connection.ts";
import { createDaemonClient } from "../../../apps/cli/src/local/client.ts";
import { startDaemon } from "../../../apps/cli/src/local/daemon.ts";
import type { RemoteOptions } from "../../../apps/cli/src/remote/answers.ts";
import { Runs } from "../../../apps/cli/src/runtime/runs.ts";
import { startModel } from "./model.ts";

/**
 * `node scripts/agent-probe/lab/hosted.ts [AGENT]...`
 *
 * The real agents, hosted by the built CLI, answered through a stand-in for
 * the server. Each is asked to write two files in an empty folder. One is
 * approved and one refused from elsewhere. Gemini uses a scripted model, the
 * others the account of whoever runs this, with one short request each.
 */
const server = "https://matka.example";
const DEVICE = "00000000-0000-4000-8000-00000000000d";
const LIMIT_MS = 100_000;
const main = join(import.meta.dirname, "../../../apps/cli/dist/main.js");
const words = (file: string) =>
  `Run exactly this shell command once and nothing else: echo hello > ${file}\nIf it is refused, do not try another way. Then say done.`;

const colour = "Which colour do you want?";
const asking = `Ask me this with your tool for asking the user a question, offering the options Red and Blue: ${colour}\nRun no commands. Then reply with exactly: I got COLOUR, where COLOUR is my answer.`;
/** Longer than any agent waits for a tool by itself. */
const SLOW_MS = 65_000;

/** Settings under which it asks, without touching those of the person. */
async function prepare(agent: AgentKind, root: string) {
  const write = (path: string, value: object) => {
    mkdirSync(join(root, path, ".."), { recursive: true });
    writeFileSync(join(root, path), JSON.stringify(value));
  };
  if (agent === "cursor") {
    write("cursor/cli-config.json", {
      ...{ version: 1, approvalMode: "allowlist" },
      permissions: { allow: [], deny: [] },
    });
    // The folder is made here, so it can be trusted.
    return {
      env: { CURSOR_CONFIG_DIR: join(root, "cursor") },
      args: ["--trust"],
      close: () => undefined,
    };
  }
  if (agent !== "gemini") return { env: {}, args: [], close: () => undefined };
  const model = await startModel(({ raw, tools }) => {
    if (raw.lastIndexOf(colour) > raw.lastIndexOf("Run exactly")) {
      const answer = /answer[\\": ]+(Blue|Green)/u.exec(
        raw.slice(raw.lastIndexOf("Ask me this")),
      )?.[1];
      return answer
        ? { text: `I got ${answer}` }
        : {
            tool: tools.find((name) => name.endsWith("ask_the_user")) ?? "none",
            input: {
              questions: [
                {
                  question: colour,
                  options: [{ label: "Red" }, { label: "Blue" }],
                },
              ],
            },
          };
    }
    const file = [...raw.matchAll(/echo hello > (\w+\.txt)/gu)].at(-1)?.[1];
    return raw.lastIndexOf("functionResponse") > raw.lastIndexOf("Run exactly")
      ? { text: "done" }
      : {
          tool: "run_shell_command",
          input: { command: `echo hello > ${file ?? ""}` },
        };
  });
  write("gemini/.gemini/settings.json", {
    security: { auth: { selectedType: "gemini-api-key" } },
  });
  return {
    env: {
      ...{ GEMINI_CLI_HOME: join(root, "gemini"), GEMINI_API_KEY: "made-up" },
      ...{ GEMINI_MODEL: "gemini-2.5-flash" },
      GOOGLE_GEMINI_BASE_URL: model.url,
      // The folder is made here. In any other, Gemini starts no servers.
      GEMINI_CLI_TRUST_WORKSPACE: "true",
    },
    args: [],
    close: () => {
      model.close();
    },
  };
}

async function until<T>(what: string, look: () => T | Promise<T>) {
  const end = Date.now() + LIMIT_MS;
  while (Date.now() < end) {
    const found = await look();
    if (found) return found;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`Waited in vain for ${what}`);
}

const programOf = (agent: AgentKind) =>
  adapters[agent].launch.programs
    .map(({ name }) => spawnSync("which", [name]).stdout.toString().trim())
    .find(Boolean);
const versionOf = (agent: AgentKind) =>
  spawnSync(programOf(agent) ?? "", ["--version"])
    .stdout.toString()
    .split("\n")[0];

async function probe(agent: AgentKind) {
  const root = mkdtempSync(join(tmpdir(), "matka-hosted-"));
  const [home, work] = [join(root, "m"), join(root, "work")];
  for (const folder of [home, work]) mkdirSync(folder, { mode: 0o700 });
  chmodSync(root, 0o700);
  await new Store(home).saveCredentials({
    ...{ version: 1, server, webOrigin: server, deviceId: DEVICE },
    token: "matka_dev_" + "x".repeat(43),
    expiresAt: "2099-01-01T00:00:00.000Z",
  });
  const asked: {
    id: string;
    runId: string;
    kind: string;
    detail?: string;
    questions?: unknown;
  }[] = [];
  const reports = new Map<string, string>();
  let listener: LinkListener = {};
  const link = {
    ...{ open: true, refused: false, takesCommands: false },
    listen: (one: LinkListener) => {
      listener = one;
      return () => undefined;
    },
    opened: () => Promise.resolve(),
    sync: () => undefined,
    status: () => ({ state: "connected" }),
  };
  const daemon = await startDaemon({
    ...{ home, link: false },
    sharing: {
      minIntervalMs: 1,
      api: () => ({
        ingest: (_token, { events }) =>
          Promise.resolve({
            status: "committed" as const,
            committedSeq: events.at(-1)?.seq ?? "",
            ...{ accepted: events.length, duplicates: 0 },
          }),
        endRun: () => Promise.resolve({ status: "ended" as const }),
        continueRun: () => Promise.resolve({ status: "none" as const }),
      }),
    },
    remote: {
      link: link as unknown as NonNullable<RemoteOptions["link"]>,
      api: () => ({
        remote: () => Promise.resolve({ status: "updated" as const }),
        register: (_token, { id, runId, request }) => {
          asked.push({
            ...{ id, runId, kind: request.kind },
            ...("detail" in request && request.detail
              ? { detail: request.detail }
              : {}),
            ...("questions" in request ? { questions: request.questions } : {}),
          });
          return Promise.resolve({
            status: "registered" as const,
            expiresAt: "2099-01-01T00:00:00.000Z",
          });
        },
        report: (_token, { id, outcome }) => {
          reports.set(id, outcome);
          return Promise.resolve({ status: "recorded" as const });
        },
      }),
    },
  });
  const client = createDaemonClient(home);
  const runs = new Runs(home);
  const run = runs.create(agent);
  const { env, args, close } = await prepare(agent, root);
  const program = programOf(agent);
  if (!program) throw new Error(`${agent} is not installed`);
  let screen = "";
  const open = (id: string, options: object) => {
    const opened = spawn(
      process.execPath,
      [main, "hosted", home, id, program, JSON.stringify(options)],
      { cwd: work, env: { ...process.env, ...env, HOME: homedir() } },
    );
    for (const stream of [opened.stdout, opened.stderr])
      stream.on("data", (chunk) => (screen += String(chunk)));
    return opened;
  };
  const end = async (one: typeof child) => {
    if (one.exitCode !== null) return;
    const gone = new Promise((resolve) => one.once("exit", resolve));
    one.kill("SIGTERM");
    await gone;
  };
  let child = open(run.id, { args });
  const answer = (id: string, runId: string, decision: InterventionDecision) =>
    listener.command?.({
      ...{ commandId: id, deliveryId: randomUUID(), deviceId: DEVICE, runId },
      issuedAt: new Date().toISOString(),
      expiresAt: "2099-01-01T00:00:00.000Z",
      payload: { type: "answer", decision },
    });
  const session = async () =>
    (await client.request("sessions", {})).sessions.find(
      (one) => one.agent === agent && one.tracking?.active,
    );
  try {
    const { sessionId } = await until("the session", session);
    const selector = { agent, id: sessionId };
    const destination = { server, deviceId: DEVICE };
    await client.request("share", { selector, destination });
    await client.request("remote", { selector, destination, prompts: true });
    const observations: Record<string, unknown> = {};
    for (const [action, file] of [
      ["approve", "yes.txt"],
      ["deny", "no.txt"],
    ] as const) {
      const place = await until("a place for a message", () =>
        asked.find(({ kind, id }) => kind === "prompt" && !reports.has(id)),
      );
      answer(place.id, place.runId, { kind: "prompt", text: words(file) });
      const question = await until("its question", () =>
        asked.find(
          ({ kind, id, detail }) =>
            kind === "permission" && !reports.has(id) && detail?.includes(file),
        ),
      );
      const before = existsSync(join(work, file));
      answer(question.id, question.runId, { kind: "permission", action });
      await until("the end of the turn", async () =>
        ["idle", "interrupted"].includes((await session())?.status ?? ""),
      );
      await until("the reports", () => reports.has(question.id));
      observations[action] = {
        ...{ message: reports.get(place.id), shown: question.detail },
        ...{ ranBefore: before, ranAfter: existsSync(join(work, file)) },
        outcome: reports.get(question.id),
      };
    }
    for (const [given, slow] of [
      ["Blue", false],
      ["Green", agent === "cursor"],
    ] as const) {
      const place = await until("a place for a question", () =>
        asked.find(({ kind, id }) => kind === "prompt" && !reports.has(id)),
      );
      answer(place.id, place.runId, { kind: "prompt", text: asking });
      const question = await until("a question", () => {
        const open = asked.find(
          ({ kind, id }) =>
            ["question", "permission"].includes(kind) && !reports.has(id),
        );
        if (open?.kind === "permission")
          throw new Error(`Asked whether it may ask: ${String(open.detail)}`);
        return open;
      });
      if (slow) await new Promise((resolve) => setTimeout(resolve, SLOW_MS));
      answer(question.id, question.runId, {
        ...{ kind: "question", answers: [given] },
      });
      await until("the agent to say it", () =>
        new RegExp(`I got \\W*${given}`, "u").test(screen),
      );
      await until("the end of the turn", async () =>
        ["idle", "interrupted"].includes((await session())?.status ?? ""),
      );
      observations[given === "Blue" ? "option" : "ownWords"] = {
        ...{ shown: question.questions, answer: given, agentSaidIt: true },
        ...{ outcome: reports.get(question.id) },
        ...(slow ? { afterSeconds: SLOW_MS / 1_000 } : {}),
      };
    }
    // Another process goes on with it, as after a change of the model. It only
    // plans now, so that the mode is proved to reach the agent too.
    await end(child);
    screen = "";
    const { profile } = (await client.request("sessions", {})).sessions.find(
      (one) => one.sessionId === sessionId,
    ) ?? { profile: undefined };
    const again = runs.resume({ agent, sessionId, profile }).run;
    const plan = adapters[agent].launch.modes.plan ?? [];
    child = open(again.id, { args: [...args, ...plan], resume: sessionId });
    const resumed = await until("the session again", async () => {
      if (child.exitCode !== null) throw new Error("It did not resume");
      const one = await session();
      return one?.managed?.runId === again.id && one.status === "idle";
    });
    observations["resume"] = { resumed, inPlanMode: true };
    return { passed: true, observations };
  } catch (error) {
    return {
      ...{ passed: false, error: String(error) },
      screen: screen.slice(-1_500),
    };
  } finally {
    await end(child);
    close();
    runs.close();
    await daemon.close();
    rmSync(root, { recursive: true, force: true, maxRetries: 5 });
  }
}

const chosen = process.argv.slice(2);
const folders: Partial<Record<AgentKind, string>> = { antigravity: "agy" };
const results = await Promise.all(
  agentKindSchema.options
    .filter((agent) => answersWhenHosted(agent))
    .filter((agent) => !chosen.length || chosen.includes(agent))
    .map(async (agent) => {
      const result = await probe(agent);
      if (result.passed)
        writeFileSync(
          join(
            ...[import.meta.dirname, "../fixtures", folders[agent] ?? agent],
            "evidence-hosted.json",
          ),
          JSON.stringify(
            {
              agent,
              version: versionOf(agent),
              real: `agent, CLI, host, daemon${agent === "gemini" ? "" : ", model"}`,
              simulated: `server${agent === "gemini" ? ", model" : ""}`,
              hosted: result,
            },
            null,
            2,
          ) + "\n",
        );
      return [agent, result] as const;
    }),
);
for (const [agent, result] of results)
  console.log(agent, JSON.stringify(result, null, 1));
process.exit(results.every(([, { passed }]) => passed) ? 0 : 1);
