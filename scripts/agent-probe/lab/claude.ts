import { execFileSync } from "node:child_process";
import { createServer } from "node:net";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  activatedSessions,
  Bench,
  firstPayloads,
  isAlive,
  runLab,
  sleep,
  socketListener,
  until,
  type HookRecord,
  type Json,
} from "./bench.ts";
import { ClaudeHost, events, type ClaudeOptions } from "./claude-host.ts";
import { cloudJourney } from "./cloud.ts";
import { interfaceRun, Terminal } from "./interface.ts";
import { lineage, understood } from "./lineage.ts";
import { keptOutput, managedRun } from "./managed.ts";
import { Matka } from "./matka.ts";
import { startModel, type ModelRequest, type Step } from "./model.ts";
import { firstTime, remoteJourney } from "./remote.ts";
import { keptFiles, resumeRun } from "./resume.ts";

/** Answers what the agent asks at its first start, as a person would. */
const claudeSettlesIn = async (terminal: Terminal) => {
  await terminal.shows("Trust this folder?");
  // It ignores keys while it is still drawing.
  await sleep(1_500);
  terminal.key("Down");
  await terminal.shows(/❯ Yes, I trust/u);
  terminal.key("Enter");
  await terminal.shows("Do you want to use this API key?");
  await sleep(1_500);
  terminal.key("Up");
  await terminal.shows(/❯ Yes/u);
  terminal.key("Enter");
  await terminal.shows(/^❯/mu);
};

const collected: HookRecord[] = [];

function script({ marker, prompt, results, tools }: ModelRequest): Step {
  if (!tools.length) return { text: "title" };
  const once = (step: Step): Step => (results ? { text: "done" } : step);
  const bash = (command: string): Step =>
    once({ tool: "Bash", input: { command, description: "Lab step" } });
  switch (marker) {
    case "read":
      return bash("echo synthetic");
    case "touch":
      return bash("touch made.txt");
    case "fail":
      return bash("ls missing-file");
    case "look":
      return once({
        tool: "Read",
        input: { file_path: /\S+\/notes\.txt/u.exec(prompt)?.[0] ?? "" },
      });
    case "write":
      return once({
        tool: "Write",
        input: {
          file_path: /\S+\/made\.txt/u.exec(prompt)?.[0] ?? "",
          content: "synthetic",
        },
      });
    case "test":
      return bash(`${process.execPath} --test sample.test.mjs`);
    case "ask":
      return once({ tool: "AskUserQuestion", input: { questions } });
    case "apierror":
      return { error: true };
    case "hang":
      return { hang: true };
    case "subagent":
      return once({
        tool: tools.includes("Agent") ? "Agent" : "Task",
        input: {
          description: "Lab child",
          prompt: "LAB:child",
          subagent_type: "general-purpose",
        },
      });
    // Two children, of which the first has one of its own.
    case "family":
      return results < 2
        ? {
            tool: tools.includes("Agent") ? "Agent" : "Task",
            input: {
              description: "Lab child",
              prompt: results ? "LAB:child" : "LAB:parent",
              subagent_type: "general-purpose",
            },
          }
        : { text: "done" };
    case "parent":
      return once({
        tool: tools.includes("Agent") ? "Agent" : "Task",
        input: {
          description: "Lab grandchild",
          prompt: "LAB:child",
          subagent_type: "general-purpose",
        },
      });
    case "child":
      return bash("echo child");
    case "nested":
      return bash("claude -p LAB:plain");
    case "socket":
      return bash(`${process.execPath} client.mjs`);
    case "cron":
      return once({
        tool: "CronCreate",
        input: { cron: "* * * * *", prompt: "/matka start", recurring: false },
      });
    default:
      return marker?.startsWith("say_")
        ? { text: `MARK-${marker.slice(4)} token=abcdef1234567890` }
        : { text: "ok" };
  }
}
const questions = ["Which color?", "Which size?"].map((question) => ({
  question,
  header: question.split(" ")[1]?.slice(0, 5) ?? "",
  options: ["First", "Second"].map((label) => ({ label, description: label })),
  multiSelect: false,
}));
const model = await startModel(script);

class Claude extends ClaudeHost {
  constructor(bench: Bench, options: ClaudeOptions = {}) {
    super(bench, model.url, options);
  }
}
/** For agents that Matka starts itself. */
function managed(bench: Bench) {
  const matka = new Matka(bench, "claude");
  Object.assign(matka.env, {
    ANTHROPIC_BASE_URL: model.url,
    ANTHROPIC_API_KEY: "synthetic",
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
    ENABLE_TOOL_SEARCH: "false",
  });
  return matka;
}
const finish = async (claude: Claude) => {
  await claude.close();
  collected.push(...claude.bench.hooks());
};
const ids = (bench: Bench) => [
  ...new Set(
    bench.hooks().map(({ payload }) => String(payload?.["session_id"])),
  ),
];
const decision = (behavior: "allow" | "deny", extra: Json = {}) =>
  JSON.stringify({
    hookSpecificOutput: {
      hookEventName: "PermissionRequest",
      decision: { behavior, ...extra },
    },
  });
const modelCalls = (marker: string) =>
  model.requests.filter((request) => request.marker === marker).length;

/** The host stays silent, so only the hook can settle the request. */
async function permissionWithSilentHost(
  behavior: Parameters<Bench["answer"]>[1],
  options: ClaudeOptions = {},
) {
  const bench = new Bench();
  bench.answer("PermissionRequest", behavior);
  const claude = new Claude(bench, options);
  claude.prompt("LAB:touch");
  await until("ask", claude.asked);
  const hook = await until("hook", () => bench.hooks("PermissionRequest")[0]);
  await sleep(3_500);
  const settledByHook = claude.results().length > 0;
  const result = {
    settledByHook,
    hostRequestStillOpen: !claude.messages.some(
      ({ type }) => type === "control_cancel_request",
    ),
    commandRan: bench.made("made.txt"),
    hookSignals: bench
      .hooks("PermissionRequest", "signal")
      .map((r) => r.signal),
    hookAlive: isAlive(hook.pid),
  };
  if (!settledByHook) {
    claude.reply("deny");
    await until("result", () => claude.results().length);
  }
  await finish(claude);
  return result;
}

function installSkill(bench: Bench, body: string, extra = "", userOnly = true) {
  const directory = join(bench.project, ".claude/skills/matka");
  mkdirSync(directory, { recursive: true });
  writeFileSync(
    join(directory, "SKILL.md"),
    `---\nname: matka\ndescription: Control Matka tracking for this session.\ndisable-model-invocation: ${String(userOnly)}\n${extra}---\n\n${body}\n`,
  );
}

async function permission(
  behavior: Parameters<Bench["answer"]>[1],
  options: ClaudeOptions = {},
) {
  const bench = new Bench();
  bench.answer("PermissionRequest", behavior);
  const claude = new Claude(bench, options);
  await claude.turn("LAB:touch");
  await finish(claude);
  return {
    commandRan: bench.made("made.txt"),
    hostWasAsked: claude.asked() !== undefined,
    hookSignals: bench
      .hooks("PermissionRequest", "signal")
      .map((r) => r.signal),
    sequence: bench.sequence(),
  };
}

async function scheduled(userOnly: boolean) {
  const bench = new Bench();
  installSkill(bench, "LAB:plain\n\n!`echo lab`", "", userOnly);
  const claude = new Claude(bench, { args: ["--allowedTools", "CronCreate"] });
  await claude.turn("LAB:cron");
  await until("cron", () => bench.hooks("UserPromptSubmit").length > 1, 90_000);
  await sleep(700);
  const prompts = bench.hooks("UserPromptSubmit").map((r) => r.payload ?? {});
  const expansionHookFired = bench.hooks("UserPromptExpansion").length > 0;
  const invokedBy = () =>
    bench.hooks("PreSkillShellCommand").map((r) => r.payload?.["invoked_by"]);
  const scheduledInvokedBy = invokedBy();
  claude.prompt("/matka status");
  await until(
    "skill command",
    () => invokedBy().length > scheduledInvokedBy.length,
  );
  const sentInvokedBy = invokedBy().slice(scheduledInvokedBy.length);
  await finish(claude);
  return {
    skillIsUserOnly: userOnly,
    prompts: prompts.map((payload) => payload["prompt"]),
    fieldsOnlyInScheduled: Object.keys(prompts[1] ?? {}).filter(
      (field) => !(field in (prompts[0] ?? {})),
    ),
    expansionHookFired,
    scheduledInvokedBy,
    sentInvokedBy,
  };
}

/** Can a skill's injected command, or the Bash tool, reach a local socket? */
async function socketAccess(settings: Json) {
  const bench = new Bench();
  const path = join(bench.root, "matka.sock");
  let received = "";
  const server = createServer((socket) =>
    socket.on("data", (chunk) => (received += String(chunk))),
  ).listen(path);
  writeFileSync(
    join(bench.project, "client.mjs"),
    `import{connect}from"node:net";const s=connect(${JSON.stringify(path)},()=>s.end("id="+(process.argv[2]??"none")));s.on("error",e=>{console.log("socket-"+e.code);process.exitCode=3})`,
  );
  const node = process.execPath;
  installSkill(
    bench,
    `LAB:plain\n\n!\`${node} client.mjs \${CLAUDE_SESSION_ID}\``,
    `allowed-tools: Bash(${node} client.mjs *)\n`,
  );
  const claude = new Claude(bench, { settings });
  const answered = new Set<unknown>();
  claude.onMessage = (message) => {
    if (message["type"] !== "control_request") return;
    answered.add((message["request"] as Json)["tool_name"]);
    claude.reply("allow");
  };
  const first = await claude.turn("/matka start");
  await sleep(200);
  const viaSkill = received;
  const session = ids(bench)[0] ?? "none";
  const askedForSkill = answered.size > 0;
  received = "";
  const calls = model.requests.length;
  await claude.turn("LAB:socket");
  await claude.close();
  server.close();
  const output = /(?<="type":"tool_result","content":")[^"]*/u.exec(
    model.requests
      .slice(calls)
      .filter((r) => r.results > 0 && r.raw.includes(bench.project))
      .at(-1)?.raw ?? "",
  );
  return {
    skillCommandReachedSocket: viaSkill === `id=${session}`,
    permissionAskedForSkillCommand: askedForSkill,
    bashToolReachedSocket: received !== "",
    bashToolOutput: output?.[0],
    firstResult: first["subtype"],
    stderr: claude.stderr.slice(0, 300),
  };
}

await runLab(
  {
    /** The built CLI, set up by its own command, with two real sessions. */
    async matkaTracksOnlyA() {
      const bench = new Bench();
      const matka = new Matka(bench, "claude");
      await matka.startDaemon();
      const env = { HOME: matka.home };
      const [a, b] = [new Claude(bench, { env }), new Claude(bench, { env })];
      await Promise.all([a.turn("LAB:plain"), b.turn("LAB:plain")]);
      const id = (claude: Claude) =>
        String(claude.results()[0]?.["session_id"]);
      const discovered = [matka.listed(id(a)), matka.listed(id(b))];
      const activation = await a.turn("/matka start");
      const activationSaid = JSON.stringify(a.messages).includes(
        "now tracking Claude Code session",
      );
      const afterActivation = matka.listed(id(a));
      for (const text of [
        "What does /matka start do? LAB:plain",
        "/matka start now",
        "LAB:read",
      ])
        await b.turn(text);
      await a.turn("LAB:read");
      await a.turn("LAB:fail");
      await a.turn("LAB:apierror");
      // This hook runs just after the client has its answer.
      const afterApiError = await until("failure", () => {
        const listed = matka.listed(id(a));
        return listed.startsWith("turn failed") && listed;
      });
      await a.turn("LAB:plain");
      a.prompt("LAB:hang");
      await until("prompt", () => matka.listed(id(a)).startsWith("working"));
      a.interrupt();
      await until("interrupt", () =>
        matka.listed(id(a)).startsWith("interrupted"),
      );
      const eventsOfA = matka.events(id(a));
      const eventsOfB = matka.events(id(b));
      const listedB = matka.listed(id(b));
      await a.turn("/matka stop");
      await a.turn("LAB:read");
      const afterStop = matka.events(id(a));
      await a.turn("/matka start");
      await a.close();
      const afterExit = matka.listed(id(a));
      const resumed = new Claude(bench, { env, args: ["--resume", id(a)] });
      await resumed.turn("LAB:plain");
      const afterResume = matka.listed(id(a));
      const daemonExit = await matka.stopDaemon();
      const withoutDaemon = (await resumed.turn("LAB:read"))["subtype"];
      await Promise.all([resumed.close(), b.close()]);
      collected.push(...bench.hooks());
      return {
        ...{ discovered, activationTurns: activation["num_turns"] },
        ...{ activationSaid, afterActivation, eventsOfA, afterApiError },
        ...{ eventsOfB, listedB, afterStop, afterExit, afterResume },
        ...{ daemonExit, withoutDaemon },
        uninstall: matka.run("uninstall").code,
        failureHooks: ["PostToolUseFailure", "StopFailure"].map(
          (label) => bench.hooks(label).length > 0,
        ),
      };
    },
    /** Needs tmux, on the PATH or in LAB_TMUX. */
    async slowResume() {
      const bench = new Bench();
      const matka = managed(bench);
      writeFileSync(
        join(matka.home, ".claude.json"),
        JSON.stringify({ hasCompletedOnboarding: true }),
      );
      return resumeRun({
        ...{ bench, matka, agent: "claude", reply: /[●⏺] ok/u },
        words: { start: "/matka start", quit: "/exit" },
        ...{ ready: /^❯/mu, own: (id) => `claude --resume ${id}` },
        kept: keptFiles(join(matka.home, ".claude/projects")),
        settleIn: claudeSettlesIn,
      });
    },
    /** Needs tmux and an SSH server, in the system or LAB_TMUX and LAB_SSH. */
    async slowInterface() {
      const bench = new Bench();
      const matka = managed(bench);
      // Only skips the welcome, which needs the network. Trust is asked.
      writeFileSync(
        join(matka.home, ".claude.json"),
        JSON.stringify({ hasCompletedOnboarding: true }),
      );
      return interfaceRun({
        ...{ bench, matka, agent: "claude", reply: /[●⏺] ok/u },
        words: { status: "/matka status", quit: "/exit" },
        settleIn: claudeSettlesIn,
      });
    },
    /** Needs tmux, on the PATH or in LAB_TMUX. */
    async slowKeptOutput() {
      const bench = new Bench();
      const matka = managed(bench);
      return keptOutput({
        ...{ bench, matka, agent: "claude" },
        headless: (prompt) => ["-p", prompt, "--allowedTools", "Bash"],
      });
    },
    /** Needs tmux, on the PATH or in LAB_TMUX. */
    async slowManagedRun() {
      const bench = new Bench();
      const matka = managed(bench);
      return managedRun({
        ...{ bench, matka, agent: "claude" },
        headless: (prompt) => ["-p", prompt, "--allowedTools", "Bash"],
        byHand: async () => {
          const claude = new Claude(bench, { env: { HOME: matka.home } });
          await claude.turn("LAB:plain");
          await claude.close();
        },
      });
    },
    /** Needs the server that lab/launch.ts bridges for the cloud lab. */
    /** Started, resumed and stopped by the server outside. */
    async slowCloudRemote() {
      const bench = new Bench();
      const matka = managed(bench);
      writeFileSync(
        join(matka.home, ".claude.json"),
        JSON.stringify({ hasCompletedOnboarding: true }),
      );
      return remoteJourney({
        ...{ bench, matka },
        first: () =>
          firstTime({
            ...{ bench, matka, command: "claude", settleIn: claudeSettlesIn },
            ...{ prompt: "LAB:plain", reply: /[●⏺] ok/u, quit: "/exit" },
            kept: keptFiles(join(matka.home, ".claude/projects")),
          }),
      });
    },
    async slowCloudSharesOnlyA() {
      const bench = new Bench();
      const matka = new Matka(bench, "claude");
      const env = { HOME: matka.home };
      const open = (args: string[] = []) => {
        const claude = new Claude(bench, {
          env,
          args: ["--permission-mode", "acceptEdits", ...args],
        });
        return {
          turn: async (text: string) => {
            const before = claude.results().length;
            const asks = claude.asked();
            claude.prompt(text);
            await until("turn " + text, () => {
              const ask = claude.asked();
              if (ask && ask !== asks && !answered.has(ask)) {
                answered.add(ask);
                claude.reply("allow");
              }
              return claude.results().length > before;
            });
          },
          id: () => String(claude.results()[0]?.["session_id"]),
          close: () => claude.close(),
        };
      };
      const answered = new Set<Json>();
      return cloudJourney(bench, matka, {
        ...{ a: open(), b: open(), start: "/matka start" },
        resume: (id) => Promise.resolve(open(["--resume", id])),
      });
    },
    /** The host stays silent while a hook answers with text of its own. */
    async questionAnsweredByHook() {
      const bench = new Bench();
      const answers = {
        "Which color?": "Free text ünï 7f3a",
        "Which size?": "Second",
      };
      bench.answer("PermissionRequest", {
        delayMs: 1_500,
        stdout: decision("allow", { updatedInput: { questions, answers } }),
      });
      const claude = new Claude(bench);
      claude.prompt("LAB:ask");
      await until("ask", claude.asked);
      const hostAskedWhileHookWaits =
        bench.hooks("PermissionRequest", "end").length === 0;
      await until("result", () => claude.results().length);
      await finish(claude);
      const reached = model.requests.find(
        (r) => r.marker === "ask" && r.results > 0,
      )?.raw;
      return {
        hostAskedWhileHookWaits,
        hookFields: Object.keys(
          bench.hooks("PermissionRequest")[0]?.payload ?? {},
        ).sort(),
        exactTextReachedModel: reached?.includes("Free text ünï 7f3a") ?? false,
        otherAnswerReachedModel: reached?.includes("Second") ?? false,
        sequence: bench.sequence(),
      };
    },
    /** The person answers in the terminal while the hook still waits. */
    async questionHostAnswersFirst() {
      const bench = new Bench();
      bench.answer("PermissionRequest", {
        delayMs: 4_000,
        stdout: decision("allow", {
          updatedInput: { questions, answers: { "Which color?": "LATE" } },
        }),
      });
      const claude = new Claude(bench);
      claude.prompt("LAB:ask");
      const ask = await until("ask", claude.asked);
      claude.send({
        type: "control_response",
        response: {
          subtype: "success",
          request_id: ask["request_id"],
          response: {
            behavior: "allow",
            updatedInput: { questions, answers: { "Which color?": "LOCAL" } },
          },
        },
      });
      await until("result", () => claude.results().length);
      const postToolUseWhileHookWaits =
        bench.hooks("PostToolUse").length > 0 &&
        bench.hooks("PermissionRequest", "end").length === 0;
      await until(
        "hook end",
        () => bench.hooks("PermissionRequest", "end").length,
      );
      await claude.turn("LAB:plain");
      await finish(claude);
      return {
        postToolUseWhileHookWaits,
        localReached: model.requests.some((r) => r.raw.includes("LOCAL")),
        lateReached: model.requests.some((r) => r.raw.includes("LATE")),
      };
    },
    async lifecycle() {
      const bench = new Bench();
      const claude = new Claude(bench);
      await claude.turn("LAB:read");
      await claude.turn("LAB:plain");
      await sleep(300);
      const beforeExit = bench.sequence();
      await finish(claude);
      const prompts = bench.hooks("UserPromptSubmit");
      return {
        beforeExit,
        afterExit: bench.sequence().slice(beforeExit.length),
        sessionIds: ids(bench).length,
        promptIdPerTurn:
          prompts[0]?.payload?.["prompt_id"] !==
          prompts[1]?.payload?.["prompt_id"],
      };
    },
    async permissionNoDecisionWithoutHost() {
      return permission(undefined, { host: false });
    },
    async permissionAllow() {
      return permission({ stdout: decision("allow") }, { host: false });
    },
    async permissionDeny() {
      return permission(
        { stdout: decision("deny", { message: "Lab denial" }) },
        { host: false },
      );
    },
    async permissionMalformedOutput() {
      return permission({ stdout: '{"hookSpecificOutput":' }, { host: false });
    },
    async permissionExitTwo() {
      return permission({ stderr: "no", exit: 2 }, { host: false });
    },
    async permissionHookTimeout() {
      const started = Date.now();
      const result = await permission(
        { delayMs: 20_000, stdout: decision("allow") },
        { host: false, hookFields: { PermissionRequest: { timeout: 2 } } },
      );
      return { ...result, underTenSeconds: Date.now() - started < 10_000 };
    },
    hostedNoDecision: () => permissionWithSilentHost(undefined),
    hostedAllow: () => permissionWithSilentHost({ stdout: decision("allow") }),
    hostedDeny: () =>
      permissionWithSilentHost({
        stdout: decision("deny", { message: "Lab denial" }),
      }),
    hostedMalformedOutput: () =>
      permissionWithSilentHost({ stdout: '{"hookSpecificOutput":' }),
    hostedExitTwo: () => permissionWithSilentHost({ stderr: "no", exit: 2 }),
    hostedHookTimeout: () =>
      permissionWithSilentHost(
        { delayMs: 20_000, stdout: decision("allow") },
        { hookFields: { PermissionRequest: { timeout: 2 } } },
      ),
    async permissionHostAnswersWhileHookWaits() {
      const bench = new Bench();
      bench.answer("PermissionRequest", {
        delayMs: 10_000,
        stdout: decision("deny"),
      });
      const claude = new Claude(bench);
      claude.prompt("LAB:touch");
      const ask = await until("host ask", claude.asked);
      const hook = await until(
        "hook",
        () => bench.hooks("PermissionRequest")[0],
      );
      const hookStillWaiting = !bench.hooks("PermissionRequest", "end").length;
      claude.reply("allow");
      const answered = Date.now();
      await until("result", () => claude.results().length);
      const result = {
        hostAskedAfterHookStartMs: ask.receivedAt - hook.at,
        hookStillWaiting,
        finishedMsAfterHostAnswer: Date.now() - answered,
        commandRan: bench.made("made.txt"),
        hookSignalsAfterwards: bench
          .hooks("PermissionRequest", "signal")
          .map((r) => r.signal),
        hookLeftRunning: !bench.hooks("PermissionRequest", "end").length,
      };
      await finish(claude);
      return result;
    },
    async permissionHookAnswersFirst() {
      const bench = new Bench();
      bench.answer("PermissionRequest", {
        delayMs: 1_500,
        stdout: decision("allow"),
      });
      const claude = new Claude(bench);
      await claude.turn("LAB:touch");
      await finish(claude);
      return {
        hostWasAsked: claude.asked() !== undefined,
        hostRequestCancelled: claude.messages.some(
          ({ type }) => type === "control_cancel_request",
        ),
        commandRan: bench.made("made.txt"),
      };
    },
    async interruptWhileHookWaits() {
      const bench = new Bench();
      bench.answer("PermissionRequest", {
        delayMs: 10_000,
        stdout: decision("allow"),
      });
      const claude = new Claude(bench);
      claude.prompt("LAB:touch");
      await until("hook", () => bench.hooks("PermissionRequest").length);
      claude.interrupt();
      await until("result", () => claude.results().length);
      await sleep(500);
      const sequence = bench.sequence();
      const interrupt = bench.hooks("Interrupt")[0]?.payload;
      await finish(claude);
      return {
        commandRan: bench.made("made.txt"),
        sequence,
        interrupt: interrupt && {
          source: interrupt["source"],
          reason: interrupt["reason"],
          via: interrupt["via"],
        },
        hookSignals: bench
          .hooks("PermissionRequest", "signal")
          .map((r) => r.signal),
      };
    },
    async interruptWhileStreaming() {
      const bench = new Bench();
      const claude = new Claude(bench);
      claude.prompt("LAB:hang");
      await until(
        "model call",
        () => bench.hooks("UserPromptSubmit").length && modelCalls("hang"),
      );
      await sleep(300);
      claude.interrupt();
      await until("result", () => claude.results().length);
      await sleep(500);
      const sequence = bench.sequence();
      const next = await claude.turn("LAB:plain");
      await finish(claude);
      return {
        sequence,
        sessionUsableAfterwards: next["subtype"],
        sessionIds: ids(bench).length,
      };
    },
    async sigtermWhileIdle() {
      const bench = new Bench();
      const claude = new Claude(bench);
      await claude.turn("LAB:plain");
      await claude.kill("SIGTERM");
      const afterTerm = bench.sequence();
      const second = new Bench();
      const killed = new Claude(second);
      await killed.turn("LAB:plain");
      await killed.kill("SIGKILL");
      await sleep(300);
      return { afterTerm, afterKill: second.sequence() };
    },
    async subagentIdentity() {
      const bench = new Bench();
      const claude = new Claude(bench);
      await claude.turn("LAB:subagent");
      await sleep(1_000);
      await finish(claude);
      return {
        sessionIds: ids(bench).length,
        hooks: bench.hooks().map(({ label, payload }) => ({
          label,
          insideSubagent: typeof payload?.["agent_id"] === "string",
        })),
      };
    },
    async childLineage() {
      const bench = new Bench();
      const claude = new Claude(bench);
      await claude.turn("LAB:family");
      await sleep(3_000);
      await finish(claude);
      return {
        rows: lineage(bench.hooks()) as unknown as Json,
        shown: understood("claude_code", bench.hooks()),
      };
    },
    /**
     * The real /btw, typed by a person in Claude's own interface while a turn
     * runs. Needs tmux, on the PATH or in LAB_TMUX.
     */
    async slowSideQuestion() {
      const bench = new Bench();
      const matka = managed(bench);
      writeFileSync(
        join(matka.home, ".claude.json"),
        JSON.stringify({ hasCompletedOnboarding: true }),
      );
      const settings = join(bench.root, "side.json");
      const events = ["UserPromptSubmit", "SubagentStart", "SubagentStop"];
      writeFileSync(
        settings,
        JSON.stringify({
          hooks: Object.fromEntries(
            [...events, "PreToolUse", "PostToolUse", "Stop"].map((event) => {
              const [command, ...args] = bench.hook(event);
              return [event, [{ hooks: [{ type: "command", command, args }] }]];
            }),
          ),
        }),
      );
      const terminal = new Terminal(matka, bench.project, "side");
      terminal.open();
      terminal.type(`claude --settings ${settings}`);
      terminal.key("Enter");
      await claudeSettlesIn(terminal);
      const say = async (text: string) => {
        terminal.type(text);
        await sleep(800);
        terminal.key("Enter");
      };
      await say("LAB:plain");
      await terminal.shows(/[●⏺] ok/u);
      await sleep(1_500);
      const before = bench.hooks().length;
      const calls = model.requests.length;
      await say("/btw LAB:say_side");
      await sleep(5_000);
      const screen = terminal.screen();
      terminal.key("Escape");
      await sleep(1_500);
      terminal.vanish();
      return {
        hooksBefore: before,
        shown: understood("claude_code", bench.hooks()),
        rows: lineage(bench.hooks().slice(before)) as unknown as Json,
        modelCalls: model.requests.length - calls,
        answerShown: /MARK-side/u.test(screen),
      };
    },
    async twoSessionsOneDirectory() {
      const bench = new Bench();
      const [a, b] = [new Claude(bench), new Claude(bench)];
      await Promise.all([a.turn("LAB:plain"), b.turn("LAB:plain")]);
      const own = [a, b].map((claude) => claude.results()[0]?.["session_id"]);
      const seen = ids(bench);
      await Promise.all([a.close(), b.close()]);
      const resumedBench = new Bench();
      const resumed = new Claude(
        Object.assign(resumedBench, { project: bench.project }),
        { args: ["--resume", String(own[0])] },
      );
      await resumed.turn("LAB:plain");
      await resumed.close();
      const forkBench = Object.assign(new Bench(), { project: bench.project });
      const fork = new Claude(forkBench, {
        args: ["--resume", String(own[0]), "--fork-session"],
      });
      await fork.turn("LAB:plain");
      await fork.close();
      collected.push(...resumedBench.hooks(), ...forkBench.hooks());
      return {
        distinctIds: new Set(own).size,
        hooksReportSameIds:
          seen.length === 2 && own.every((id) => seen.includes(String(id))),
        resumeKeepsId: ids(resumedBench).join() === own[0],
        resumeSource:
          resumedBench.hooks("SessionStart")[0]?.payload?.["source"],
        forkGetsNewId: !own.includes(ids(forkBench)[0]),
        forkSource: forkBench.hooks("SessionStart")[0]?.payload?.["source"],
      };
    },
    /** Only A sends the exact command. B merely talks about it. */
    async activateOneOfTwo() {
      const bench = new Bench();
      installSkill(bench, "LAB:skill");
      const [a, b] = [new Claude(bench), new Claude(bench)];
      await Promise.all([
        a.turn("/matka start"),
        b.turn("What does /matka start do? LAB:plain"),
      ]);
      await Promise.all([finish(a), b.close()]);
      const activated = activatedSessions("claude_code", bench);
      return {
        activatedCount: activated.length,
        activatedIsA: activated.join() === a.results()[0]?.["session_id"],
        sameDirectory:
          new Set(bench.hooks().map((r) => r.payload?.["cwd"])).size === 1,
      };
    },
    async exactCommandBlockedLocally() {
      const bench = new Bench();
      installSkill(bench, "LAB:skill");
      bench.answer("UserPromptSubmit", {
        onlyPrompt: "/matka start",
        stdout: JSON.stringify({
          decision: "block",
          reason: "Matka: tracking started for this session.",
          hookSpecificOutput: {
            hookEventName: "UserPromptSubmit",
            suppressOriginalPrompt: true,
          },
        }),
      });
      const claude = new Claude(bench);
      const before = model.requests.filter((r) => r.marker === "skill").length;
      const result = await claude.turn("/matka start");
      const texts = JSON.stringify(claude.messages);
      const sequence = bench.sequence();
      const prompt = bench.hooks("UserPromptSubmit")[0]?.payload?.["prompt"];
      const next = await claude.turn("LAB:plain");
      await finish(claude);
      return {
        promptSeenByHook: prompt,
        sequence,
        skillReachedModel: modelCalls("skill") > before,
        feedbackShown: texts.includes("Matka: tracking started"),
        turns: result["num_turns"],
        nextTurn: next["subtype"],
      };
    },
    async skillRunsAsPrompt() {
      const bench = new Bench();
      installSkill(
        bench,
        "LAB:skillrun session=${CLAUDE_SESSION_ID} args=$ARGUMENTS",
      );
      const claude = new Claude(bench);
      await claude.turn("/matka status");
      const session = ids(bench)[0] ?? "none";
      const request = model.requests.find((r) =>
        r.raw.includes("LAB:skillrun"),
      );
      const expansion = bench.hooks("UserPromptExpansion")[0]?.payload;
      await finish(claude);
      return {
        sequence: bench.sequence(),
        requiresModelCall: request !== undefined,
        substitutedIdMatchesHook:
          request?.raw.includes(`session=${session} args=status`) ?? false,
        expansion: expansion && {
          command_name: expansion["command_name"],
          command_args: expansion["command_args"],
          command_source: expansion["command_source"],
        },
      };
    },
    async skillShellReachesSocket() {
      return socketAccess({});
    },
    async directHookSocketWithSandboxOn() {
      const bench = new Bench();
      const listener = await socketListener(bench);
      const recorder = bench.hook.bind(bench);
      bench.hook = (event) =>
        event === "UserPromptSubmit" ? listener.command : recorder(event);
      const claude = new Claude(bench, {
        settings: { sandbox: { enabled: true, failIfUnavailable: true } },
      });
      await claude.turn("LAB:plain");
      await claude.close();
      listener.close();
      return { hookReachedSocket: listener.received() === "hello" };
    },
    async directSandboxedSocket() {
      return socketAccess({
        sandbox: { enabled: true, failIfUnavailable: true },
      });
    },
    async directSandboxedSocketAllowed() {
      return socketAccess({
        sandbox: {
          enabled: true,
          failIfUnavailable: true,
          network: { allowAllUnixSockets: true },
        },
      });
    },
    async exactCommandBlockedAtExpansion() {
      const bench = new Bench();
      installSkill(bench, "LAB:skillx");
      bench.answer("UserPromptExpansion", {
        stdout: JSON.stringify({
          decision: "block",
          reason: "Matka: tracking started for this session.",
        }),
      });
      const claude = new Claude(bench);
      const result = await claude.turn("/matka start");
      const sequence = bench.sequence();
      const next = await claude.turn("LAB:plain");
      await finish(claude);
      return {
        sequence,
        skillReachedModel: modelCalls("skillx") > 0,
        feedbackShown: JSON.stringify(claude.messages).includes(
          "Matka: tracking started",
        ),
        turns: result["num_turns"],
        nextTurn: next["subtype"],
      };
    },
    async notificationWhileWaiting() {
      const bench = new Bench();
      const claude = new Claude(bench);
      claude.prompt("LAB:touch");
      const ask = await until("host ask", claude.asked);
      const note = await until(
        "notification",
        () => bench.hooks("Notification")[0],
        12_000,
      );
      claude.reply("deny");
      await until("result", () => claude.results().length);
      await finish(claude);
      return {
        type: note.payload?.["notification_type"],
        secondsAfterAsk: Math.round((note.at - ask.receivedAt) / 1000),
      };
    },
    async probeAtUserScope() {
      const bench = new Bench();
      const config = join(bench.root, "config");
      const report = join(bench.root, "report");
      const main = join(import.meta.dirname, "../src/main.ts");
      execFileSync(process.execPath, [main, "--init", report]);
      const hooks = Object.fromEntries(
        events.map((event) => [
          event,
          [
            {
              hooks: [
                {
                  type: "command",
                  command: process.execPath,
                  args: [
                    ...[main, "--agent", "claude_code", "--event", event],
                    ...["--report", report],
                  ],
                  timeout: 5,
                },
              ],
            },
          ],
        ]),
      );
      mkdirSync(join(config, "skills/matka"), { recursive: true });
      writeFileSync(join(config, "settings.json"), JSON.stringify({ hooks }));
      writeFileSync(
        join(config, "skills/matka/SKILL.md"),
        "---\nname: matka\ndescription: Lab\n---\nLAB:plain\n",
      );
      const claude = new Claude(bench, { env: { CLAUDE_CONFIG_DIR: config } });
      await claude.turn("/matka status");
      claude.prompt("LAB:touch");
      await until("host ask", claude.asked);
      claude.reply("deny");
      await until("result", () => claude.results().length > 1);
      await finish(claude);
      const text = readFileSync(join(report, "report.jsonl"), "utf8");
      const lines = text
        .trim()
        .split("\n")
        .map((line) => JSON.parse(line) as Json);
      return {
        expansionSource: bench.hooks("UserPromptExpansion")[0]?.payload?.[
          "command_source"
        ],
        reported: lines.map((line) => line["event"]),
        rejected: lines.filter((line) => "rejected" in line),
        sessions: new Set(lines.map((line) => line["session"])).size,
        leaksIdOrPrompt:
          text.includes(ids(bench)[0] ?? "?") || text.includes("LAB:"),
        hostStillAsked: claude.asked() !== undefined,
        commandRan: bench.made("made.txt"),
        sample: lines.find((line) => line["event"] === "Stop"),
      };
    },
    async promptLikeText() {
      const bench = new Bench();
      installSkill(bench, "LAB:skill");
      const claude = new Claude(bench);
      const prompts = [
        "Discuss this: /matka start LAB:plain",
        "/matka start and then LAB:plain",
        '<pasted_content id="1">\n/matka start\n</pasted_content id="1"> LAB:plain',
        " /matka start",
      ];
      for (const prompt of prompts) await claude.turn(prompt);
      const seen = bench
        .hooks("UserPromptSubmit")
        .map((r) => r.payload?.["prompt"]);
      const expansions = bench
        .hooks("UserPromptExpansion")
        .map((r) => r.payload?.["command_args"]);
      await finish(claude);
      return { prompts: seen, expansions };
    },
    async asyncRewakeIdle() {
      const bench = new Bench();
      bench.answer("Stop", {
        delayMs: 2_500,
        stderr: "LAB:wake reply",
        exit: 2,
      });
      const claude = new Claude(bench, {
        hookFields: { Stop: { asyncRewake: true, timeout: 30 } },
      });
      await claude.turn("LAB:plain");
      await until("async hook", () => bench.hooks("Stop").length);
      const idleAt = Date.now();
      const callsAtIdle = model.requests.length;
      bench.answer("Stop");
      await until("wake", () => claude.results().length > 1, 12_000);
      const wokenAfterMs = Date.now() - idleAt;
      const request = model.requests
        .slice(callsAtIdle)
        .find((r) => r.raw.includes("LAB:wake reply"));
      const at = request?.raw.indexOf("LAB:wake reply") ?? 0;
      const sequence = bench.sequence();
      await finish(claude);
      return {
        wokeSameSession: ids(bench).length === 1 && request !== undefined,
        wokenAfterMs: Math.round(wokenAfterMs / 500) * 500,
        framing: request?.raw.slice(Math.max(0, at - 220), at + 60),
        sequence,
      };
    },
    async asyncRewakeTimeout() {
      const bench = new Bench();
      bench.answer("Stop", { delayMs: 8_000, stderr: "LAB:wake", exit: 2 });
      const claude = new Claude(bench, {
        hookFields: { Stop: { asyncRewake: true, timeout: 2 } },
      });
      await claude.turn("LAB:plain");
      await until("async hook", () => bench.hooks("Stop").length);
      bench.answer("Stop");
      await sleep(4_000);
      const signals = bench.hooks("Stop", "signal").map((r) => r.signal);
      const woke = claude.results().length > 1;
      await finish(claude);
      return { woke, signals };
    },
    async asyncRewakeRacesUserInput() {
      const bench = new Bench();
      bench.answer("Stop", { delayMs: 2_000, stderr: "LAB:wake", exit: 2 });
      const claude = new Claude(bench, {
        hookFields: { Stop: { asyncRewake: true, timeout: 30 } },
      });
      await claude.turn("LAB:plain");
      await until("async hook", () => bench.hooks("Stop").length);
      bench.answer("Stop");
      // The user types first; the reply lands during their turn.
      claude.prompt("LAB:hang");
      await until("hook end", () => bench.hooks("Stop", "end").length, 8_000);
      await sleep(700);
      const interruptedUserTurn = claude.results().length > 1;
      claude.interrupt();
      await sleep(2_500);
      const sequence = bench.sequence();
      const delivered = model.requests.some(
        (r) => r.raw.includes("LAB:wake") && r.raw.includes("LAB:hang"),
      );
      await claude.kill("SIGTERM");
      return {
        interruptedUserTurn,
        deliveredAfterUserTurn: delivered,
        sequence,
      };
    },
    async stopHookBlocks() {
      const bench = new Bench();
      bench.answer("Stop", {
        delayMs: 1_500,
        stdout: JSON.stringify({ decision: "block", reason: "LAB:cont" }),
      });
      const claude = new Claude(bench);
      const started = Date.now();
      claude.prompt("LAB:plain");
      await until("first stop", () => bench.hooks("Stop", "end").length);
      bench.answer("Stop");
      await until("result", () => claude.results().length);
      await finish(claude);
      return {
        turnHeldOpen: Date.now() - started > 1_500,
        resultsForOnePrompt: claude.results().length,
        stopActiveFlags: bench
          .hooks("Stop")
          .map((r) => r.payload?.["stop_hook_active"]),
        continuedModel:
          modelCalls("cont") > 0 ||
          model.requests.some((r) => r.raw.includes("LAB:cont")),
      };
    },
    /** A message nobody asked for, added after a tool or as a turn ends. */
    async steerAfterTool() {
      const bench = new Bench();
      bench.answer("PostToolUse", {
        stdout: JSON.stringify({
          hookSpecificOutput: {
            hookEventName: "PostToolUse",
            additionalContext: "STEER-TOOL use the other file",
          },
        }),
      });
      const claude = new Claude(bench);
      await claude.turn("LAB:read");
      const request = model.requests.find((r) => r.raw.includes("STEER-TOOL"));
      const at = request?.raw.indexOf("STEER-TOOL") ?? 0;
      const sequence = bench.sequence();
      await finish(claude);
      return {
        reachedModel: request !== undefined,
        framing: request?.raw.slice(Math.max(0, at - 260), at + 80),
        sequence,
      };
    },
    async steerAtStop() {
      const bench = new Bench();
      bench.answer("Stop", {
        delayMs: 300,
        stdout: JSON.stringify({
          hookSpecificOutput: {
            hookEventName: "Stop",
            additionalContext: "STEER-STOP also check the tests",
          },
        }),
      });
      const claude = new Claude(bench);
      claude.prompt("LAB:plain");
      await until("first stop", () => bench.hooks("Stop").length);
      bench.answer("Stop");
      await until("result", () => claude.results().length);
      const request = model.requests.find((r) => r.raw.includes("STEER-STOP"));
      const at = request?.raw.indexOf("STEER-STOP") ?? 0;
      await finish(claude);
      return {
        reachedModel: request !== undefined,
        framing: request?.raw.slice(Math.max(0, at - 260), at + 80),
        stopActiveFlags: bench
          .hooks("Stop")
          .map((r) => r.payload?.["stop_hook_active"]),
        resultsForOnePrompt: claude.results().length,
      };
    },
    /** Somebody stops the turn while a hook passes a message on. */
    async steerInterruptedHook() {
      const bench = new Bench();
      bench.answer("PostToolUse", {
        delayMs: 2_000,
        stdout: JSON.stringify({
          hookSpecificOutput: {
            hookEventName: "PostToolUse",
            additionalContext: "STEER-ESC",
          },
        }),
      });
      const claude = new Claude(bench);
      claude.prompt("LAB:read");
      await until("hook", () => bench.hooks("PostToolUse").length);
      await sleep(500);
      claude.interrupt();
      await until("result", () => claude.results().length);
      await sleep(2_500);
      bench.answer("PostToolUse");
      await claude.turn("LAB:plain");
      const ended = bench.hooks("PostToolUse", "end").length;
      const signals = bench.hooks("PostToolUse", "signal").map((r) => r.signal);
      await finish(claude);
      return {
        hookFinished: ended > 0,
        signals,
        reachedModel: model.requests.some((r) => r.raw.includes("STEER-ESC")),
      };
    },
    /** The model schedules "/matka start". Nobody typed it. */
    slowScheduledPrompt: () => scheduled(true),
    slowScheduledPromptInvocableSkill: () => scheduled(false),
  },
  () => firstPayloads(collected),
);
