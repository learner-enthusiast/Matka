import { execFileSync, spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { WebSocket as UnixWebSocket } from "ws";
import {
  activatedSessions,
  Bench,
  firstPayloads,
  isAlive,
  JsonProcess,
  runLab,
  sleep,
  socketListener,
  until,
  type HookRecord,
  type Json,
} from "./bench.ts";
import { cloudJourney } from "./cloud.ts";
import { Matka } from "./matka.ts";
import { startModel, type ModelRequest, type Step } from "./model.ts";

const events = [
  ...["SessionStart", "UserPromptSubmit", "PreToolUse", "PermissionRequest"],
  ...["PostToolUse", "SubagentStart", "SubagentStop", "Stop", "Interrupt"],
  "SessionEnd",
];
const collected: HookRecord[] = [];
const field = (value: unknown, ...path: string[]): unknown =>
  path.reduce<unknown>(
    (current, key) =>
      current && typeof current === "object"
        ? (current as Json)[key]
        : undefined,
    value,
  );

function script({ marker, results, tools }: ModelRequest): Step {
  if (!tools.length) return { text: "title" };
  const once = (step: Step): Step => (results ? { text: "done" } : step);
  const run = (cmd: string, extra: Json = {}): Step =>
    once({ tool: "exec_command", input: { cmd, ...extra } });
  switch (marker) {
    case "read":
      return run("echo synthetic");
    case "look":
      return run("cat notes.txt");
    case "write":
      return run("printf synthetic > made.txt");
    case "test":
      return run(`${process.execPath} --test sample.test.mjs`);
    case "touch":
      return run("touch made.txt");
    case "escalate":
      return run("touch made.txt", {
        sandbox_permissions: "require_escalated",
        justification: "Synthetic lab escalation",
      });
    case "socket":
      return run(`${process.execPath} client.mjs`);
    case "spawn":
      return once({
        tool: "spawn_agent",
        namespace: "collaboration",
        input: { message: "LAB:child", task_name: "child" },
      });
    case "fail":
      return run("exit 3");
    case "hang":
      return { hang: true };
    default:
      return { text: "ok" };
  }
}
const ENV_CLIENT =
  'import{writeFileSync}from"node:fs";writeFileSync("env.json",JSON.stringify(process.env))';
const model = await startModel(script);

type Options = {
  hooks?: "managed" | "none";
  /** Further managed hooks, as TOML. */
  extraHooks?: string;
  hookFields?: Record<string, string>;
  policy?: string;
  sandbox?: string;
  config?: string;
  home?: string;
};

const hookToml = (bench: Bench, fields: Record<string, string> = {}) =>
  events
    .map(
      (event) =>
        `[[hooks.${event}]]\n[[hooks.${event}.hooks]]\ntype = "command"\n` +
        `command = '${bench.hook(event).join(" ")}'\n${fields[event] ?? ""}\n`,
    )
    .join("");

/**
 * Hooks are installed as managed policy in the namespace's private /etc, which
 * Codex documents as trusted without review. Trust records are never written
 * and the trust bypass flag is never used.
 */
function configure(bench: Bench, options: Options) {
  const home = options.home ?? join(bench.root, "home");
  mkdirSync(join(home, ".codex"), { recursive: true });
  if (!process.env["LAB_DIRECT"])
    writeFileSync(
      "/etc/codex/requirements.toml",
      options.hooks === "none"
        ? ""
        : `[hooks]\nmanaged_dir = "${import.meta.dirname}"\n` +
            hookToml(bench, options.hookFields) +
            (options.extraHooks ?? ""),
    );
  writeFileSync(
    join(home, ".codex/config.toml"),
    `model = "gpt-5.5"\nmodel_provider = "lab"\n${options.config ?? ""}\n` +
      `[model_providers.lab]\nname = "lab"\nbase_url = "${model.url}/v1"\n` +
      `wire_api = "responses"\n`,
  );
  return { home, env: { HOME: home, CODEX_HOME: join(home, ".codex") } };
}

/** What setup installed, for the managed policy that Codex trusts. */
function installedHooks(matka: Matka): string {
  const installed = JSON.parse(
    readFileSync(join(matka.home, ".codex/hooks.json"), "utf8"),
  ) as {
    hooks: Record<string, { hooks: { command: string; timeout: number }[] }[]>;
  };
  return Object.entries(installed.hooks)
    .map(([event, [group]]) => {
      const { command, timeout } = group?.hooks[0] ?? {};
      return (
        `[[hooks.${event}]]\n[[hooks.${event}.hooks]]\ntype = "command"\n` +
        `command = ${JSON.stringify(command)}\ntimeout = ${String(timeout)}\n`
      );
    })
    .join("");
}

type Transport = {
  messages: (Json & { receivedAt: number })[];
  send(message: Json): void;
};

/** One documented app-server client, over stdio or a WebSocket. */
class Client {
  readonly transport: Transport;
  private next = 0;
  constructor(transport: Transport) {
    this.transport = transport;
  }
  async call(method: string, params: Json = {}): Promise<unknown> {
    const id = `c${String(++this.next)}`;
    this.transport.send({ id, method, params });
    const reply = await until(method, () =>
      this.transport.messages.find(
        (message) =>
          message["id"] === id && ("result" in message || "error" in message),
      ),
    );
    if (reply["error"])
      throw new Error(`${method}: ${String(field(reply, "error", "message"))}`);
    return reply["result"];
  }
  async initialize() {
    await this.call("initialize", {
      clientInfo: { name: "matka_lab", title: "Lab", version: "0" },
      capabilities: { experimentalApi: true },
    });
    this.transport.send({ method: "initialized" });
  }
  notifications = (method: string) =>
    this.transport.messages.filter((message) => message["method"] === method);
  completed = (thread: string) =>
    this.notifications("turn/completed").filter(
      (message) => field(message, "params", "threadId") === thread,
    );
  asked = () =>
    this.notifications("item/commandExecution/requestApproval").at(0);
  answer(decision: string) {
    this.transport.send({ id: this.asked()?.["id"], result: { decision } });
  }
  private readonly allowed = new Set<unknown>();
  allowAll() {
    for (const { id } of this.notifications(
      "item/commandExecution/requestApproval",
    ))
      if (!this.allowed.has(id)) {
        this.allowed.add(id);
        this.transport.send({ id, result: { decision: "accept" } });
      }
  }
  async thread(bench: Bench, options: Options = {}): Promise<string> {
    const result = await this.call("thread/start", {
      cwd: bench.project,
      approvalPolicy: options.policy ?? "untrusted",
      // The surrounding namespace is the sandbox. Codex's own cannot nest.
      sandbox: options.sandbox ?? "danger-full-access",
    });
    return String(field(result, "thread", "id"));
  }
  async begin(thread: string, text: string, extra: Json[] = []) {
    const result = await this.call("turn/start", {
      threadId: thread,
      input: [{ type: "text", text }, ...extra],
    });
    return String(field(result, "turn", "id"));
  }
  async turn(thread: string, text: string, extra: Json[] = []) {
    const before = this.completed(thread).length;
    await this.begin(thread, text, extra);
    await until("turn " + text, () => this.completed(thread).length > before);
    return field(this.completed(thread).at(-1), "params", "turn", "status");
  }
}

async function start(bench: Bench, options: Options = {}) {
  const { env, home } = configure(bench, options);
  const server = new JsonProcess("codex", ["app-server"], bench.project, env);
  const client = new Client(server);
  await client.initialize();
  const thread = await client.thread(bench, options);
  return {
    server,
    client,
    thread,
    env,
    home,
    finish: async () => {
      await server.close();
      collected.push(...bench.hooks());
    },
  };
}

/** An app-server that several clients can attach to. */
async function startShared(bench: Bench, options: Options = {}) {
  const { env } = configure(bench, options);
  const port = 20_000 + Math.floor(Math.random() * 20_000);
  const url = `ws://127.0.0.1:${String(port)}`;
  const child = spawn("codex", ["app-server", "--listen", url], {
    cwd: bench.project,
    env: { ...process.env, ...env },
    stdio: "ignore",
  });
  const attach = async () => {
    const messages: Transport["messages"] = [];
    let socket: WebSocket | undefined;
    for (let attempt = 0; !socket && attempt < 100; attempt++) {
      const candidate = new WebSocket(url);
      socket = await new Promise<WebSocket | undefined>((resolve) => {
        candidate.onopen = () => {
          resolve(candidate);
        };
        candidate.onerror = () => {
          resolve(undefined);
        };
      });
      if (!socket) await sleep(50);
    }
    if (!socket) throw new Error("app-server did not start");
    const open = socket;
    open.onmessage = ({ data }) => {
      messages.push({
        ...(JSON.parse(String(data)) as Json),
        receivedAt: Date.now(),
      });
    };
    const client = new Client({
      messages,
      send: (message) => {
        open.send(JSON.stringify(message));
      },
    });
    await client.initialize();
    return client;
  };
  const first = await attach();
  return { first, attach, url, env, stop: () => child.kill("SIGKILL") };
}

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
const requestsWith = (text: string) =>
  model.requests.filter((request) => request.raw.includes(text));

async function permission(
  behavior: Parameters<Bench["answer"]>[1],
  options: Options = {},
  marker = "touch",
) {
  const bench = new Bench();
  bench.answer("PermissionRequest", behavior);
  const codex = await start(bench, options);
  const { client, thread } = codex;
  await client.begin(thread, `LAB:${marker}`);
  await until("ask or finish", () =>
    client.asked() ? true : client.completed(thread).length > 0,
  );
  const hostWasAsked = client.asked() !== undefined;
  const permissionHookRan = bench.hooks("PermissionRequest").length > 0;
  if (hostWasAsked) client.answer("decline");
  await until("finish", () => client.completed(thread).length);
  const pid = bench.hooks("PermissionRequest")[0]?.pid;
  const hookAlive = pid !== undefined && isAlive(pid);
  await codex.finish();
  return {
    hookAlive,
    permissionHookRan,
    hostWasAsked,
    commandRan: bench.made("made.txt"),
    hookSignals: bench
      .hooks("PermissionRequest", "signal")
      .map((r) => r.signal),
    hookStatus: client
      .notifications("hook/completed")
      .filter(
        (m) => field(m, "params", "run", "eventName") === "permissionRequest",
      )
      .map((m) => field(m, "params", "run", "status")),
  };
}

function installSkill(home: string, body: string) {
  const directory = join(home, ".agents/skills/matka");
  mkdirSync(directory, { recursive: true });
  writeFileSync(
    join(directory, "SKILL.md"),
    `---\nname: matka\ndescription: Control Matka tracking for this session.\n---\n\n${body}\n`,
  );
  mkdirSync(join(directory, "agents"));
  writeFileSync(
    join(directory, "agents/openai.yaml"),
    "policy:\n  allow_implicit_invocation: false\n",
  );
  return join(directory, "SKILL.md");
}
const block = JSON.stringify({
  decision: "block",
  reason: "Matka: tracking started for this session.",
});

await runLab(
  {
    async untrustedHooksAreSkipped() {
      const bench = new Bench();
      const home = join(bench.root, "home");
      const command = bench.hook("UserPromptSubmit").join(" ");
      const hooks = JSON.stringify({
        hooks: {
          UserPromptSubmit: [{ hooks: [{ type: "command", command }] }],
        },
      });
      mkdirSync(join(home, ".codex"), { recursive: true });
      mkdirSync(join(bench.project, ".codex"));
      writeFileSync(join(home, ".codex/hooks.json"), hooks);
      writeFileSync(join(bench.project, ".codex/hooks.json"), hooks);
      const codex = await start(bench, { hooks: "none" });
      const listed = await codex.client.call("hooks/list", {
        cwds: [bench.project],
      });
      const status = await codex.client.turn(codex.thread, "LAB:plain");
      await codex.finish();
      return {
        listed: (field(listed, "data", "0", "hooks") as Json[]).map((hook) => ({
          source: hook["source"],
          trustStatus: hook["trustStatus"],
        })),
        hooksRun: bench.sequence(),
        turn: status,
      };
    },
    /** Hooks written by `matka setup` wait for the person's review. */
    async matkaSetupNeedsReview() {
      const bench = new Bench();
      const matka = new Matka(bench, "codex");
      await matka.startDaemon();
      const codex = await start(bench, { hooks: "none", home: matka.home });
      const listed = await codex.client.call("hooks/list", {
        cwds: [bench.project],
      });
      await codex.client.turn(codex.thread, "LAB:plain");
      const { text } = matka.run("sessions");
      await codex.finish();
      await matka.stopDaemon();
      const hooks = field(listed, "data", "0", "hooks") as Json[];
      return {
        hooks: hooks.length,
        trust: [...new Set(hooks.map((hook) => hook["trustStatus"]))],
        sessions: text,
      };
    },
    /**
     * The same commands as managed policy, because a review needs a person.
     * This proves the commands and the daemon, not the review.
     */
    async matkaTracksOnlyA() {
      const bench = new Bench();
      const matka = new Matka(bench, "codex");
      await matka.startDaemon();
      const extraHooks = installedHooks(matka);
      const options = { home: matka.home, extraHooks };
      const {
        client,
        thread: a,
        finish,
      } = await start(bench, {
        ...options,
        policy: "never",
      });
      const b = await client.thread(bench, { policy: "never" });
      await Promise.all([
        client.turn(a, "LAB:plain"),
        client.turn(b, "LAB:plain"),
      ]);
      const discovered = [matka.listed(a), matka.listed(b)];
      const calls = model.requests.length;
      await client.turn(a, "$matka start");
      const activationModelCalls = model.requests.length - calls;
      const activationSaid = JSON.stringify(client.transport.messages).includes(
        "now tracking Codex session",
      );
      const afterActivation = matka.listed(a);
      for (const text of [
        "What does $matka start do? LAB:plain",
        "$matka start now LAB:plain",
        "LAB:read",
      ])
        await client.turn(b, text);
      await client.turn(a, "LAB:read");
      await client.turn(a, "LAB:fail");
      const turn = await client.begin(a, "LAB:hang");
      await until("prompt", () => matka.listed(a).startsWith("working"));
      await client.call("turn/interrupt", { threadId: a, turnId: turn });
      await until("interrupt", () => matka.listed(a).startsWith("interrupted"));
      const eventsOfA = matka.events(a);
      const eventsOfB = matka.events(b);
      const listedB = matka.listed(b);
      await client.turn(a, "$matka stop");
      await client.turn(a, "LAB:read");
      const afterStop = matka.events(a);
      await client.turn(a, "$matka start");
      await finish();
      const afterExit = matka.listed(a);
      const again = await start(bench, options);
      await again.client.call("thread/resume", { threadId: a });
      await again.client.turn(a, "LAB:plain");
      const afterResume = matka.listed(a);
      const daemonExit = await matka.stopDaemon();
      const withoutDaemon = await again.client.turn(a, "LAB:plain");
      await again.finish();
      return {
        ...{ discovered, activationModelCalls, activationSaid },
        ...{ afterActivation, eventsOfA, eventsOfB, listedB, afterStop },
        ...{ afterExit, afterResume, daemonExit, withoutDaemon },
        uninstall: matka.run("uninstall").code,
      };
    },
    /** Needs the server that lab/launch.ts bridges for the cloud lab. */
    async slowCloudSharesOnlyA() {
      const bench = new Bench();
      const matka = new Matka(bench, "codex");
      const options: Options = {
        home: matka.home,
        extraHooks: installedHooks(matka),
        policy: "untrusted",
      };
      const { client, thread, finish } = await start(bench, options);
      const other = await client.thread(bench, options);
      const session = (
        from: Client,
        id: string,
        close: () => Promise<void>,
      ) => ({
        turn: async (text: string) => {
          const before = from.completed(id).length;
          await from.begin(id, text);
          await until("turn " + text, () => {
            from.allowAll();
            return from.completed(id).length > before;
          });
        },
        id: () => id,
        close,
      });
      return cloudJourney(bench, matka, {
        a: session(client, thread, finish),
        // One app-server serves both, so A's exit closes B too.
        b: session(client, other, () => Promise.resolve()),
        start: "$matka start",
        resume: async (id) => {
          const again = await start(bench, options);
          await again.client.call("thread/resume", { threadId: id });
          return session(again.client, id, again.finish);
        },
      });
    },
    async lifecycle() {
      const bench = new Bench();
      const codex = await start(bench, { policy: "on-request" });
      const afterThreadStart = bench.sequence();
      await codex.client.turn(codex.thread, "LAB:read");
      await codex.client.turn(codex.thread, "LAB:plain");
      const beforeExit = bench.sequence();
      await codex.finish();
      const turns = bench
        .hooks("UserPromptSubmit")
        .map((r) => r.payload?.["turn_id"]);
      return {
        afterThreadStart,
        beforeExit,
        afterExit: bench.sequence().slice(beforeExit.length),
        sessionIdIsThreadId: ids(bench).join() === codex.thread,
        distinctTurnIds: new Set(turns).size,
      };
    },
    permissionNoDecision: () => permission(undefined),
    permissionAllow: () => permission({ stdout: decision("allow") }),
    permissionDeny: () =>
      permission({ stdout: decision("deny", { message: "Lab denial" }) }),
    permissionMalformedOutput: () =>
      permission({ stdout: '{"hookSpecificOutput":' }),
    permissionExitTwo: () => permission({ stderr: "no", exit: 2 }),
    permissionReservedField: () =>
      permission({ stdout: decision("allow", { updatedInput: {} }) }),
    permissionHookTimeout: () =>
      permission(
        { delayMs: 12_000, stdout: decision("allow") },
        { hookFields: { PermissionRequest: "timeout = 2" } },
      ),
    modeNever: () => permission(undefined, { policy: "never" }),
    modeOnRequestPlainCommand: () =>
      permission(undefined, { policy: "on-request" }),
    modeOnRequestEscalation: () =>
      permission(
        undefined,
        { policy: "on-request", sandbox: "workspace-write" },
        "escalate",
      ),
    async hookWaitBlocksPrompt() {
      const bench = new Bench();
      bench.answer("PermissionRequest", { delayMs: 2_500 });
      const { client, thread, finish } = await start(bench);
      await client.begin(thread, "LAB:touch");
      const hook = await until(
        "hook",
        () => bench.hooks("PermissionRequest")[0],
      );
      await sleep(1_500);
      const askedDuringWait = client.asked() !== undefined;
      const ask = await until("ask", client.asked);
      client.answer("decline");
      await until("finish", () => client.completed(thread).length);
      await finish();
      return {
        askedDuringWait,
        askedAfterHookSeconds: Math.round((ask.receivedAt - hook.at) / 500) / 2,
        commandRan: bench.made("made.txt"),
      };
    },
    async interruptWhileHookWaits() {
      const bench = new Bench();
      bench.answer("PermissionRequest", {
        delayMs: 6_000,
        stdout: decision("allow"),
      });
      const { client, thread, finish } = await start(bench);
      const turn = await client.begin(thread, "LAB:touch");
      await until("hook", () => bench.hooks("PermissionRequest").length);
      const at = Date.now();
      await client.call("turn/interrupt", { threadId: thread, turnId: turn });
      await until("finish", () => client.completed(thread).length);
      const stoppedWithinMs = Date.now() - at;
      await sleep(6_500);
      const result = {
        status: field(client.completed(thread)[0], "params", "turn", "status"),
        stoppedWithinOneSecond: stoppedWithinMs < 1_000,
        hookAlive: bench
          .hooks("PermissionRequest")
          .some(({ pid }) => isAlive(pid)),
        hookSignals: bench
          .hooks("PermissionRequest", "signal")
          .map((r) => r.signal),
        hookRanToEnd: bench.hooks("PermissionRequest", "end").length > 0,
        commandRan: bench.made("made.txt"),
        sequence: bench.sequence(),
      };
      await finish();
      return result;
    },
    async interruptWhileStreaming() {
      const bench = new Bench();
      const { client, thread, finish } = await start(bench);
      const turn = await client.begin(thread, "LAB:hang");
      await until("prompt", () => bench.hooks("UserPromptSubmit").length);
      await sleep(400);
      await client.call("turn/interrupt", { threadId: thread, turnId: turn });
      await until("finish", () => client.completed(thread).length);
      await sleep(300);
      const sequence = bench.sequence();
      const next = await client.turn(thread, "LAB:plain");
      await finish();
      return { sequence, nextTurn: next, sessionIds: ids(bench).length };
    },
    async processSignals() {
      const run = async (signal: NodeJS.Signals) => {
        const bench = new Bench();
        const { client, thread, server } = await start(bench);
        await client.turn(thread, "LAB:plain");
        await server.kill(signal);
        await sleep(500);
        return bench.sequence().slice(3);
      };
      return { SIGTERM: await run("SIGTERM"), SIGKILL: await run("SIGKILL") };
    },
    async twoSessionsOneDirectory() {
      const bench = new Bench();
      const { client, thread, finish, home } = await start(bench);
      const second = await client.thread(bench);
      await Promise.all([
        client.turn(thread, "LAB:plain"),
        client.turn(second, "LAB:plain"),
      ]);
      const seen = ids(bench);
      await finish();
      const later = Object.assign(new Bench(), { project: bench.project });
      const again = await start(later, { home });
      await again.client.call("thread/resume", { threadId: thread });
      await again.client.turn(thread, "LAB:plain");
      const resumedIds = ids(later);
      const resumeSource = later.hooks("SessionStart")[0]?.payload?.["source"];
      const forked = await again.client.call("thread/fork", {
        threadId: thread,
      });
      const fork = String(field(forked, "thread", "id"));
      await again.client.turn(fork, "LAB:plain");
      await again.finish();
      return {
        distinctIds: new Set([thread, second]).size,
        hooksReportSameIds:
          seen.length === 2 && seen.includes(thread) && seen.includes(second),
        resumeKeepsId: resumedIds.join() === thread,
        resumeSource,
        forkGetsNewId: ids(later).includes(fork) && fork !== thread,
        forkSource: later
          .hooks("SessionStart")
          .find((r) => r.payload?.["session_id"] === fork)?.payload?.["source"],
      };
    },
    async exactCommandBlockedLocally() {
      const bench = new Bench();
      bench.answer("UserPromptSubmit", {
        onlyPrompt: "$matka start",
        stdout: block,
      });
      const { client, thread, finish, home, server } = await start(bench);
      const path = installSkill(home, "LAB:skill");
      const before = model.requests.length;
      const mine = () =>
        model.requests
          .slice(before)
          .filter((r) => r.raw.includes(bench.project) && r.tools.length);
      const status = await client.turn(thread, "$matka start", [
        { type: "skill", name: "matka", path },
      ]);
      const sequence = bench.sequence();
      const calls = mine().length;
      const feedbackShown = JSON.stringify(server.messages).includes(
        "Matka: tracking started",
      );
      const next = await client.turn(thread, "LAB:plain");
      const blockedPromptInLaterContext = mine().some((r) =>
        r.raw.includes("$matka start"),
      );
      await finish();
      return {
        promptSeenByHook:
          bench.hooks("UserPromptSubmit")[0]?.payload?.["prompt"],
        status,
        sequence,
        modelCalls: calls,
        feedbackShown,
        blockedPromptInLaterContext,
        nextTurn: next,
      };
    },
    /** Only A sends the exact command. B merely talks about it. */
    async activateOneOfTwo() {
      const bench = new Bench();
      const { client, thread, finish } = await start(bench);
      const other = await client.thread(bench);
      await Promise.all([
        client.turn(thread, "$matka start"),
        client.turn(other, "What does $matka start do? LAB:plain"),
      ]);
      await finish();
      const activated = activatedSessions("codex", bench);
      return {
        activatedCount: activated.length,
        activatedIsA: activated.join() === thread,
        sameDirectory:
          new Set(bench.hooks().map((r) => r.payload?.["cwd"])).size === 1,
      };
    },
    async skillRunsAsPrompt() {
      const bench = new Bench();
      const { client, thread, finish, home } = await start(bench);
      const path = installSkill(home, "LAB:skillbody ${CLAUDE_SESSION_ID}");
      await client.turn(thread, "$matka status", [
        { type: "skill", name: "matka", path },
      ]);
      const withItem = requestsWith("LAB:skillbody");
      const other = await client.thread(bench);
      const before = model.requests.length;
      await client.turn(other, "$matka status");
      const textOnly = model.requests
        .slice(before)
        .some((r) => r.raw.includes("LAB:skillbody"));
      const raw = withItem[0]?.raw ?? "";
      await finish();
      return {
        promptSeenByHook:
          bench.hooks("UserPromptSubmit")[0]?.payload?.["prompt"],
        requiresModelCall: withItem.length > 0,
        loadedFromTextAlone: textOnly,
        claudePlaceholderSubstituted:
          raw !== "" && !raw.includes("${CLAUDE_SESSION_ID}"),
        sessionIdVisibleToModel: raw
          .slice(raw.indexOf('"input"'), raw.indexOf('"tools"'))
          .includes(thread),
      };
    },
    async promptLikeText() {
      const bench = new Bench();
      const { client, thread, finish } = await start(bench);
      for (const text of [
        "Discuss this: $matka start LAB:plain",
        "$matka start and then LAB:plain",
        "```\n$matka start\n```\nLAB:plain",
      ])
        await client.turn(thread, text);
      await finish();
      return {
        prompts: bench
          .hooks("UserPromptSubmit")
          .map((r) => r.payload?.["prompt"]),
      };
    },
    async sessionIdInCommands() {
      const bench = new Bench();
      writeFileSync(join(bench.project, "client.mjs"), ENV_CLIENT);
      const { client, thread, finish } = await start(bench);
      await client.begin(thread, "LAB:socket");
      await until("ask", () => client.asked() ?? client.completed(thread)[0]);
      if (client.asked()) client.answer("accept");
      await until("finish", () => client.completed(thread).length);
      await finish();
      const names = JSON.parse(
        readFileSync(join(bench.project, "env.json"), "utf8"),
      ) as Record<string, string>;
      return {
        variablesHoldingSessionId: Object.entries(names)
          .filter(([, value]) => value === thread)
          .map(([name]) => name),
      };
    },
    async stopHookBlocks() {
      const bench = new Bench();
      bench.answer("Stop", {
        delayMs: 1_500,
        stdout: JSON.stringify({ decision: "block", reason: "LAB:cont" }),
      });
      const { client, thread, finish } = await start(bench);
      await client.begin(thread, "LAB:plain");
      await until("first stop", () => bench.hooks("Stop", "end").length);
      const completedWhileWaiting = client.completed(thread).length;
      bench.answer("Stop");
      await until("finish", () => client.completed(thread).length);
      await finish();
      return {
        completedWhileWaiting,
        turns: client.completed(thread).length,
        stopActiveFlags: bench
          .hooks("Stop")
          .map((r) => r.payload?.["stop_hook_active"]),
        continuedModel: requestsWith("LAB:cont").length > 0,
      };
    },
    async asyncStopHookDoesNotWake() {
      const bench = new Bench();
      bench.answer("Stop", {
        delayMs: 1_500,
        stdout: JSON.stringify({ systemMessage: "LAB:late" }),
        exit: 0,
      });
      const { client, thread, finish } = await start(bench, {
        hookFields: { Stop: "async = true\ntimeout = 30" },
      });
      await client.turn(thread, "LAB:plain");
      await until("hook end", () => bench.hooks("Stop", "end").length);
      await sleep(2_000);
      const turns = client.completed(thread).length;
      await finish();
      return { turnsAfterHookFinished: turns };
    },
    async secondClientWakesIdleThread() {
      const bench = new Bench();
      const shared = await startShared(bench);
      try {
        const owner = shared.first;
        const thread = await owner.thread(bench);
        await owner.turn(thread, "LAB:plain");
        const other = await shared.attach();
        const loaded = await other.call("thread/loaded/list");
        await other.call("thread/resume", { threadId: thread });
        await other.begin(thread, "LAB:fromother");
        await until(
          "owner sees turn",
          () => owner.completed(thread).length > 1,
        );
        const wake = requestsWith("LAB:fromother")[0];
        // Now both clients act while a turn is running.
        const active = await owner.begin(thread, "LAB:hang");
        await sleep(400);
        const second = await other
          .begin(thread, "LAB:race")
          .catch((error: unknown) => String(error));
        const steer = await other
          .call("turn/steer", {
            threadId: thread,
            expectedTurnId: "00000000-0000-7000-8000-000000000000",
            input: [{ type: "text", text: "LAB:stale" }],
          })
          .then(
            () => "accepted",
            () => "rejected",
          );
        await owner.call("turn/interrupt", {
          threadId: thread,
          turnId: active,
        });
        await sleep(500);
        return {
          threadVisibleToOther: JSON.stringify(loaded).includes(thread),
          sameConversation: wake?.raw.includes("LAB:plain") ?? false,
          hookSawPrompt: bench
            .hooks("UserPromptSubmit")
            .some((r) => r.payload?.["prompt"] === "LAB:fromother"),
          sessionIds: ids(bench).length,
          startDuringActiveTurn:
            second === active ? "joined active turn" : second,
          staleSteer: steer,
        };
      } finally {
        shared.stop();
      }
    },
    async otherClientAnswersApproval() {
      const bench = new Bench();
      const shared = await startShared(bench);
      try {
        const owner = shared.first;
        const thread = await owner.thread(bench);
        await owner.turn(thread, "LAB:plain");
        const other = await shared.attach();
        await other.call("thread/resume", { threadId: thread });
        await owner.begin(thread, "LAB:touch");
        await until("both asked", () => owner.asked() && other.asked());
        other.answer("decline");
        await until("finish", () => owner.completed(thread).length > 1);
        return {
          bothClientsAsked: true,
          ownerToldResolved:
            owner.notifications("serverRequest/resolved").length > 0,
          commandRan: bench.made("made.txt"),
        };
      } finally {
        shared.stop();
      }
    },
    /**
     * The thread lives in an app-server on the default control socket, where
     * the terminal keeps its sessions. A second process reaches it with the
     * documented commands alone.
     */
    async idleThreadThroughControlSocket() {
      const bench = new Bench();
      const { env } = configure(bench, {});
      const server = spawn("codex", ["app-server", "--listen", "unix://"], {
        cwd: bench.project,
        env: { ...process.env, ...env },
        stdio: "ignore",
      });
      const socket = join(
        env.CODEX_HOME,
        "app-server-control/app-server-control.sock",
      );
      await until("socket", () => existsSync(socket));
      const open = async () => {
        const messages: Transport["messages"] = [];
        const connection = new UnixWebSocket(`ws+unix://${socket}:/`, {
          perMessageDeflate: false,
        });
        connection.on("message", (data: Buffer) => {
          messages.push({
            ...(JSON.parse(data.toString("utf8")) as Json),
            receivedAt: Date.now(),
          });
        });
        await once(connection, "open");
        const client = new Client({
          messages,
          send: (message) => {
            connection.send(JSON.stringify(message));
          },
        });
        await client.initialize();
        return client;
      };
      const run = (args: string[]) => {
        const { status, stdout, stderr } = spawnSync("codex", args, {
          env: { ...process.env, ...env },
          cwd: bench.project,
          encoding: "utf8",
          timeout: 10_000,
        });
        return { status, output: (stdout + stderr).trim().slice(0, 300) };
      };
      try {
        const owner = await open();
        const a = await owner.thread(bench);
        const b = await owner.thread(bench);
        await owner.turn(a, "LAB:plain");
        await owner.turn(b, "LAB:plain");
        const other = await open();
        const loaded = field(
          await other.call("thread/loaded/list"),
          "data",
        ) as string[];
        const text = "LAB:queued exact  ünï\nsecond line";
        const queued = run(["queue", "--thread", a, "--message", text]);
        await until("queued turn", () => owner.completed(a).length > 1);
        const prompts = bench
          .hooks("UserPromptSubmit")
          .filter(({ payload }) => payload?.["prompt"] === text)
          .map(({ payload }) => payload?.["session_id"] === a);
        const unknown = run([
          ...["queue", "--message", "LAB:lost"],
          ...["--thread", "00000000-0000-4000-8000-00000000dead"],
        ]);
        // Queued while a turn runs.
        await owner.begin(a, "LAB:hang");
        const busy = run(["queue", "--thread", a, "--message", "LAB:busy"]);
        await sleep(1_500);
        const ranDuringTurn = requestsWith("LAB:busy").length > 0;
        const turn = field(
          owner.notifications("turn/started").at(-1),
          "params",
          "turn",
          "id",
        );
        await owner.call("turn/interrupt", {
          threadId: a,
          turnId: String(turn),
        });
        await sleep(2_000);
        return {
          bothLoaded: [a, b].every((id) => loaded.includes(id)),
          queued,
          exactPromptInA: prompts,
          turnsInB: owner.completed(b).length,
          unknown,
          busy,
          ranDuringTurn,
          ranAfterInterrupt: requestsWith("LAB:busy").length > 0,
        };
      } finally {
        server.kill("SIGKILL");
      }
    },
    async queueCommand() {
      const bench = new Bench();
      const shared = await startShared(bench);
      try {
        const owner = shared.first;
        const thread = await owner.thread(bench);
        await owner.turn(thread, "LAB:plain");
        const queue = (...extra: string[]) =>
          execFileSync(
            "codex",
            ["queue", "--thread", thread, "--message", "LAB:queued", ...extra],
            {
              env: { ...process.env, ...shared.env },
              cwd: bench.project,
              encoding: "utf8",
              stdio: ["ignore", "pipe", "pipe"],
              timeout: 10_000,
            },
          );
        const output = queue("--remote", shared.url).trim().slice(0, 200);
        await sleep(2_500);
        return {
          output,
          ranOnIdleThread: requestsWith("LAB:queued").length > 0,
          turns: owner.completed(thread).length,
          sessionIds: ids(bench).length,
        };
      } finally {
        shared.stop();
      }
    },
    /** The thread lives in one process, the message comes from another. */
    async queueFromSeparateProcess() {
      const bench = new Bench();
      const { client, thread, env, server } = await start(bench);
      await client.turn(thread, "LAB:plain");
      let output: string;
      try {
        output = execFileSync(
          "codex",
          ["queue", "--thread", thread, "--message", "LAB:queuedsep"],
          {
            env: { ...process.env, ...env },
            cwd: bench.project,
            encoding: "utf8",
            stdio: ["ignore", "pipe", "pipe"],
            timeout: 10_000,
          },
        );
      } catch (error) {
        output = "failed: " + String(field(error, "stderr"));
      }
      await sleep(3_000);
      const ranWhileIdle = requestsWith("LAB:queuedsep").length > 0;
      await client.turn(thread, "LAB:plain");
      await sleep(1_500);
      const ranAfterNextTurn = requestsWith("LAB:queuedsep").length > 0;
      await server.kill("SIGKILL");
      return { output: output.slice(0, 200), ranWhileIdle, ranAfterNextTurn };
    },
    async subagentIdentity() {
      const bench = new Bench();
      const { client, thread, finish } = await start(bench, {
        config: "[features]\nmulti_agent_v2 = true",
      });
      await client.turn(thread, "LAB:spawn");
      await sleep(1_500);
      await finish();
      return {
        sessionIds: ids(bench).length,
        hooks: bench.hooks().map(({ label, payload }) => ({
          label,
          insideSubagent: typeof payload?.["agent_id"] === "string",
        })),
      };
    },
    async probeAsManagedHook() {
      const bench = new Bench();
      const report = join(bench.root, "report");
      const main = join(import.meta.dirname, "../src/main.ts");
      execFileSync(process.execPath, [main, "--init", report]);
      bench.hook = (event: string) => [
        ...[process.execPath, main, "--agent", "codex", "--event", event],
        ...["--report", report],
      ];
      const { client, thread, finish } = await start(bench);
      await client.begin(thread, "LAB:touch");
      await until("ask", client.asked);
      client.answer("decline");
      await until("finish", () => client.completed(thread).length);
      const turn = await client.begin(thread, "LAB:hang");
      await sleep(700);
      await client.call("turn/interrupt", { threadId: thread, turnId: turn });
      await until("finish", () => client.completed(thread).length > 1);
      await finish();
      const text = readFileSync(join(report, "report.jsonl"), "utf8");
      const lines = text
        .trim()
        .split("\n")
        .map((line) => JSON.parse(line) as Json);
      return {
        reported: lines.map((line) => line["event"]),
        rejected: lines.filter((line) => "rejected" in line),
        sessions: new Set(lines.map((line) => line["session"])).size,
        leaksIdOrPrompt: text.includes(thread) || text.includes("LAB:"),
        hookStatuses: [
          ...new Set(
            client
              .notifications("hook/completed")
              .map((m) => field(m, "params", "run", "status")),
          ),
        ],
        commandRan: bench.made("made.txt"),
        sample: lines.find((line) => line["event"] === "Stop"),
      };
    },
    async hookSocketWithSandboxOn() {
      const bench = new Bench();
      const listener = await socketListener(bench);
      const recorder = bench.hook.bind(bench);
      bench.hook = (event) =>
        event === "UserPromptSubmit" ? listener.command : recorder(event);
      const codex = await start(bench, { sandbox: "workspace-write" });
      await codex.client.turn(codex.thread, "LAB:plain");
      await codex.finish();
      listener.close();
      return { hookReachedSocket: listener.received() === "hello" };
    },
    /** Codex's own sandbox, with and without a socket exception. */
    async directSandboxedSocket() {
      const bench = new Bench();
      const path = join(bench.root, "m.sock");
      let received = "";
      const listener = createServer((socket) =>
        socket.on("data", (chunk) => (received += String(chunk))),
      ).listen(path);
      writeFileSync(
        join(bench.project, "client.mjs"),
        `import{connect}from"node:net";const s=connect(${JSON.stringify(path)},()=>s.end("hello"));s.on("error",e=>{console.log("socket-"+e.code);process.exitCode=3})`,
      );
      const attempt = async (sandbox: string) => {
        received = "";
        const { client, thread, finish } = await start(bench, {
          policy: "never",
          sandbox,
        });
        const before = model.requests.length;
        await client.turn(thread, "LAB:socket");
        await sleep(200);
        await finish();
        const output = model.requests
          .slice(before)
          .filter((r) => r.results > 0)
          .at(-1)?.raw;
        return {
          reached: received === "hello",
          output: /socket-\w+|bwrap[^"]{0,120}/u.exec(output ?? "")?.[0],
        };
      };
      const workspaceWrite = await attempt("workspace-write");
      const readOnly = await attempt("read-only");
      const control = await attempt("danger-full-access");
      listener.close();
      return { workspaceWrite, readOnly, unsandboxedControl: control };
    },
  },
  () => firstPayloads(collected),
);
