import { execFileSync, spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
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
import {
  Client,
  configure as configureFor,
  field,
  installedHooks,
  type CodexOptions as Options,
  type Transport,
} from "./codex-client.ts";
import { interfaceRun, Terminal } from "./interface.ts";
import { lineage, understood } from "./lineage.ts";
import { keptOutput, managedRun } from "./managed.ts";
import { Matka } from "./matka.ts";
import { startModel, type ModelRequest, type Step } from "./model.ts";
import { firstTime, remoteJourney } from "./remote.ts";
import { keptFiles, resumeRun } from "./resume.ts";

/** Answers what the agent asks at its first start, as a person would. */
const codexSettlesIn = async (terminal: Terminal) => {
  await terminal.shows("Hooks need review");
  // It ignores keys while it is still starting, so a person presses again.
  for (let tries = 0; !/› 2\. Trust all/u.test(terminal.screen()); tries++) {
    if (tries === 40) throw new Error("Not chosen\n" + terminal.screen());
    terminal.key("2");
    await sleep(500);
  }
  terminal.key("Enter");
  await terminal.shows("Use existing model");
  terminal.key("2");
  await terminal.shows("Ask Codex to do anything");
};

const collected: HookRecord[] = [];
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
    // Two children, of which the first has one of its own.
    case "family":
      return results < 2
        ? {
            tool: "spawn_agent",
            namespace: "collaboration",
            input: {
              message: results ? "LAB:read" : "LAB:parent",
              task_name: results ? "second" : "first",
            },
          }
        : { text: "done" };
    case "parent":
      return once({
        tool: "spawn_agent",
        namespace: "collaboration",
        input: { message: "LAB:read", task_name: "third" },
      });
    case "nested":
      return run("codex exec --skip-git-repo-check LAB:plain", {
        yield_time_ms: 20_000,
      });
    case "fail":
      return run("exit 3");
    case "question":
      return once({
        tool: "request_user_input",
        input: {
          questions: [
            {
              ...{ id: "colour", header: "Colour" },
              question: "Which colour do you want?",
              options: [
                { label: "Red", description: "Warm" },
                { label: "Blue", description: "Cold" },
              ],
            },
          ],
        },
      });
    case "hang":
      return { hang: true };
    default:
      return marker?.startsWith("say_")
        ? { text: `MARK-${marker.slice(4)} token=abcdef1234567890` }
        : { text: "ok" };
  }
}
const ENV_CLIENT =
  'import{writeFileSync}from"node:fs";writeFileSync("env.json",JSON.stringify(process.env))';
const model = await startModel(script);

const configure = (bench: Bench, options: Options) =>
  configureFor(bench, model.url, options);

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
  const attach = async (experimental = true) => {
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
      close: () => {
        open.close();
      },
    });
    await client.initialize(experimental);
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
    /** Hooks written by `matka-cli setup` wait for the person's review. */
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
    /** Needs tmux, on the PATH or in LAB_TMUX. */
    async slowResume() {
      const bench = new Bench();
      const matka = new Matka(bench, "codex");
      const options = { home: matka.home, hooks: "none" } as const;
      Object.assign(matka.env, configure(bench, options).env);
      return resumeRun({
        ...{ bench, matka, agent: "codex", reply: /• (?:ok|title)/u },
        words: { start: "$matka start", quit: "/quit" },
        ...{ ready: /^› /mu, own: (id) => `codex resume ${id}` },
        kept: keptFiles(join(matka.home, ".codex")),
        settleIn: codexSettlesIn,
      });
    },
    /**
     * Needs tmux and an SSH server, in the system or LAB_TMUX and LAB_SSH.
     * Uses the hooks as setup installed them, trusted on Codex's own screen.
     */
    async slowInterface() {
      const bench = new Bench();
      const matka = new Matka(bench, "codex");
      const options = { home: matka.home, hooks: "none" } as const;
      Object.assign(matka.env, configure(bench, options).env);
      return interfaceRun({
        ...{ bench, matka, agent: "codex", reply: /• (?:ok|title)/u },
        words: { status: "$matka status", quit: "/quit" },
        settleIn: codexSettlesIn,
      });
    },
    /**
     * Codex's own commands through its shared server, in a session that is
     * open in its own interface. Needs tmux, on the PATH or in LAB_TMUX.
     */
    async slowNativeCommands() {
      const bench = new Bench();
      const matka = new Matka(bench, "codex");
      const options = { home: matka.home, hooks: "none" } as const;
      Object.assign(matka.env, configure(bench, options).env);
      const { codexThreads } = (await import(
        new URL(
          "../../../apps/cli/dist/remote/codex-thread.js",
          import.meta.url,
        ).href
      )) as typeof import("../../../apps/cli/src/remote/codex-thread.ts");
      const threads = codexThreads({
        CODEX_HOME: matka.env["CODEX_HOME"] ?? join(matka.home, ".codex"),
      });
      const terminal = new Terminal(matka, bench.project, "commands");
      terminal.open("codex");
      await codexSettlesIn(terminal);
      const idle = async () => {
        for (let n = 0; n < 60; n++) {
          if (await threads.isIdle(id)) return;
          await sleep(250);
        }
        throw new Error("Never idle\n" + terminal.screen());
      };
      const say = async (text: string) => {
        terminal.type(text);
        await sleep(800);
        terminal.key("Enter");
      };
      await say("LAB:plain");
      await terminal.shows(/• (?:ok|title)/u);
      const [id = ""] = keptFiles(join(matka.home, ".codex"))();
      await idle();
      // What Codex itself wrote down about this one and any other conversation.
      const written = () => {
        const root = join(matka.home, ".codex/sessions");
        return readdirSync(root, { recursive: true, encoding: "utf8" })
          .filter((name) => name.endsWith(".jsonl"))
          .map((name) => {
            const lines = readFileSync(join(root, name), "utf8")
              .trim()
              .split("\n")
              .map(
                (line) =>
                  JSON.parse(line) as {
                    type: string;
                    payload: { type?: string; source?: unknown };
                  },
              );
            return {
              isThis: name.includes(id),
              source: lines[0]?.payload.source,
              kinds: [
                ...new Set(
                  lines.map(({ type, payload }) =>
                    [type, payload.type].filter(Boolean).join("."),
                  ),
                ),
              ].filter((kind) => /compact|review/u.test(kind)),
            };
          });
      };
      const results: Json = {};
      for (const command of ["compact", "review"] as const) {
        const before = model.requests.length;
        const refused = await threads.command(id, command, () => false);
        const quiet = model.requests.length - before;
        const sent = await threads.command(id, command, () => true);
        await sleep(2_000);
        await idle();
        results[command] = {
          ...{ refused, callsWhenRefused: quiet, sent },
          modelCalls: model.requests.length - before,
          written: written() as unknown as Json,
          shown: terminal
            .screen()
            .split("\n")
            .filter((line) => /compact|review/iu.test(line)),
        };
      }
      // The person goes on in the same session.
      await say("LAB:plain");
      await sleep(2_000);
      await idle();
      const unknown = await threads.command(
        "0199a213-81c0-7800-8aa1-bbab2a035a53",
        "compact",
        () => true,
      );
      const afterwards = terminal.screen();
      terminal.vanish();
      return {
        ...results,
        unknown,
        stillUsable: /• (?:ok|title)/u.test(afterwards),
      };
    },
    /** Matka's own code answers a question of a thread in the shared server. */
    async matkaAnswersQuestion() {
      const bench = new Bench();
      const { env } = configure(bench, {});
      const server = spawn("codex", ["app-server", "--listen", "unix://"], {
        ...{ cwd: bench.project, stdio: "ignore" },
        env: { ...process.env, ...env },
      });
      try {
        const socket = join(
          env.CODEX_HOME,
          "app-server-control/app-server-control.sock",
        );
        await until("socket", () => existsSync(socket));
        const messages: Transport["messages"] = [];
        const connection = new UnixWebSocket(`ws+unix://${socket}:/`, {
          perMessageDeflate: false,
        });
        await once(connection, "open");
        connection.on("message", (data: Buffer) => {
          messages.push({
            ...(JSON.parse(data.toString("utf8")) as Json),
            receivedAt: Date.now(),
          });
        });
        const owner = new Client({
          messages,
          send: (message) => {
            connection.send(JSON.stringify(message));
          },
        });
        await owner.initialize();
        const thread = await owner.thread(bench);
        await owner.turn(thread, "LAB:plain");
        const { codexThreads } = (await import(
          new URL(
            "../../../apps/cli/dist/remote/codex-thread.js",
            import.meta.url,
          ).href
        )) as typeof import("../../../apps/cli/src/remote/codex-thread.ts");
        const heard: unknown[] = [];
        const over = new AbortController();
        await owner.begin(thread, "LAB:question", [], "plan");
        const followed = codexThreads({
          CODEX_HOME: env.CODEX_HOME,
        }).questions(
          thread,
          (questions) => {
            heard.push(questions);
            return Promise.resolve(["Blue-from-matka"]);
          },
          over.signal,
        );
        await until("finish", () => owner.completed(thread).length > 1);
        over.abort();
        await followed;
        // The person goes on afterwards.
        const afterwards = await owner.turn(thread, "LAB:plain");
        return {
          ...{ heard: heard, afterwards },
          reachedModel: requestsWith("Blue-from-matka").length > 0,
          ownerToldResolved:
            owner.notifications("serverRequest/resolved").length > 0,
        };
      } finally {
        server.kill("SIGKILL");
      }
    },
    /** Needs tmux, on the PATH or in LAB_TMUX. */
    async slowKeptOutput() {
      const bench = new Bench();
      const matka = new Matka(bench, "codex");
      const options = { home: matka.home, extraHooks: installedHooks(matka) };
      Object.assign(matka.env, configure(bench, options).env);
      return keptOutput({
        ...{ bench, matka, agent: "codex" },
        headless: (prompt) => [
          ...["exec", "--skip-git-repo-check"],
          // Its sandbox cannot start inside the namespace of the lab.
          ...["--sandbox", "danger-full-access", prompt],
        ],
      });
    },
    /** Needs tmux, on the PATH or in LAB_TMUX. */
    async slowManagedRun() {
      const bench = new Bench();
      const matka = new Matka(bench, "codex");
      const options = { home: matka.home, extraHooks: installedHooks(matka) };
      Object.assign(matka.env, configure(bench, options).env);
      return managedRun({
        ...{ bench, matka, agent: "codex" },
        headless: (prompt) => [
          ...["exec", "--skip-git-repo-check"],
          // Its sandbox cannot start inside the namespace of the lab.
          ...["--sandbox", "danger-full-access", prompt],
        ],
        byHand: async () => {
          const { client, thread, finish } = await start(bench, options);
          await client.turn(thread, "LAB:plain");
          await finish();
        },
      });
    },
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
    /** Started, resumed and stopped by the server outside. */
    async slowCloudRemote() {
      const bench = new Bench();
      const matka = new Matka(bench, "codex");
      const options = { home: matka.home, hooks: "none" } as const;
      Object.assign(matka.env, configure(bench, options).env);
      return remoteJourney({
        ...{ bench, matka },
        first: () =>
          firstTime({
            ...{ bench, matka, command: "codex", settleIn: codexSettlesIn },
            ...{ prompt: "LAB:plain", reply: /• (?:ok|title)/u, quit: "/quit" },
            kept: keptFiles(join(matka.home, ".codex")),
          }),
      });
    },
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
    /** A message nobody asked for, from a client that never resumed it. */
    async secondClientSteersRunningTurn() {
      const bench = new Bench();
      const shared = await startShared(bench);
      try {
        const owner = shared.first;
        const thread = await owner.thread(bench);
        const other = await shared.attach();
        const text = (value: string) => [{ type: "text", text: value }];
        const running = async () =>
          field(
            await other.call("thread/turns/list", {
              threadId: thread,
              limit: 1,
            }),
            ...["data", "0"],
          );
        const status = async () =>
          field(
            await other.call("thread/read", { threadId: thread }),
            ...["thread", "status"],
          );
        const steer = (turn: unknown, value: string) =>
          other
            .call("turn/steer", {
              threadId: thread,
              expectedTurnId: turn,
              input: text(value),
            })
            .then(
              () => "accepted",
              (error: unknown) => String(error),
            );
        // It waits for a person's approval, which the message must not give.
        const active = await owner.begin(thread, "LAB:touch");
        await until("ask", () => owner.asked());
        const waiting = await status();
        const listed = await running();
        const whileAsked = await steer(
          field(listed, "id"),
          "LAB:plain STEER-ASK approve",
        );
        await sleep(700);
        const ranBeforeApproval = bench.made("made.txt");
        const reachedBeforeApproval = requestsWith("STEER-ASK").length > 0;
        owner.answer("accept");
        await until("turn", () => owner.completed(thread).length);
        const afterwards = await steer(active, "STEER-LATE");
        const request = requestsWith("STEER-ASK")[0];
        const at = request?.raw.indexOf("STEER-ASK") ?? 0;
        return {
          waiting,
          idMatches: field(listed, "id") === active,
          turnStatus: field(listed, "status"),
          whileAsked,
          ranBeforeApproval,
          reachedBeforeApproval,
          reachedModel: request !== undefined,
          framing: request?.raw.slice(Math.max(0, at - 160), at + 40),
          turns: owner.completed(thread).length,
          hookSawPrompt: bench
            .hooks("UserPromptSubmit")
            .map((r) => r.payload?.["prompt"]),
          afterwards,
        };
      } finally {
        shared.stop();
      }
    },
    /** A turn that ends before the model could read an accepted message. */
    async steeredTurnEndsFirst() {
      const bench = new Bench();
      const shared = await startShared(bench);
      try {
        const owner = shared.first;
        const other = await shared.attach();
        const outcome = async (how: "decline" | "cancel" | "interrupt") => {
          const thread = await owner.thread(bench);
          const id = `STEER-${how}`;
          const asks = () =>
            owner
              .notifications("item/commandExecution/requestApproval")
              .filter((one) => field(one, "params", "threadId") === thread);
          const active = await owner.begin(thread, "LAB:touch");
          await until("ask", () => asks()[0]);
          await other.call("turn/steer", {
            ...{ threadId: thread, expectedTurnId: active },
            ...{ clientUserMessageId: id, input: [{ type: "text", text: id }] },
          });
          if (how === "interrupt")
            await owner.call("turn/interrupt", {
              ...{ threadId: thread, turnId: active },
            });
          else
            owner.transport.send({
              id: asks()[0]?.["id"],
              result: { decision: how },
            });
          await until("turn", () => owner.completed(thread).length);
          await sleep(700);
          const reached = requestsWith(id).length > 0;
          const listed = JSON.stringify(
            await other.call("thread/turns/list", {
              ...{ threadId: thread, limit: 2, itemsView: "full" },
            }),
          );
          const items = JSON.stringify(
            owner
              .notifications("item/completed")
              .filter((one) => field(one, "params", "threadId") === thread),
          );
          const seen = async (method: string, extra: Json) =>
            JSON.stringify(
              await other
                .call(method, { threadId: thread, limit: 20, ...extra })
                .catch((error: unknown) => String(error)),
            );
          const summary = await seen("thread/turns/list", {});
          const itemList = await seen("thread/items/list", {
            sortDirection: "desc",
          });
          await owner.turn(thread, "LAB:plain");
          return {
            inSummary: summary.includes(`"clientId":"${id}"`),
            inItemList: itemList.includes(`"clientId":"${id}"`),
            itemListStart: itemList.slice(0, 160),
            status: field(
              owner.completed(thread)[0],
              ...["params", "turn", "status"],
            ),
            reached,
            inTurnList: listed.includes(`"clientId":"${id}"`),
            inItems: items.includes(`"clientId":"${id}"`),
            reachedWithNextPrompt: !reached && requestsWith(id).length > 0,
            turns: owner.completed(thread).length,
          };
        };
        return {
          decline: await outcome("decline"),
          cancel: await outcome("cancel"),
          interrupt: await outcome("interrupt"),
        };
      } finally {
        shared.stop();
      }
    },
    /**
     * Which list shows a client without experimental features that a steered
     * message was read, while its turn goes on and afterwards.
     */
    async steeredMessageInHistory() {
      const bench = new Bench();
      const shared = await startShared(bench);
      try {
        const owner = shared.first;
        const plain = await shared.attach(false);
        const thread = await owner.thread(bench);
        // It makes the scripted model ask for a second permission.
        const text = "LAB:touch STEER-LONG";
        const id = "steer-long";
        const asks = () =>
          owner.notifications("item/commandExecution/requestApproval");
        const lists = async (turnId: string) => {
          const listed = async (method: string, extra: Json) =>
            plain
              .call(method, { threadId: thread, ...extra })
              .then((found) =>
                JSON.stringify(found).includes(`"clientId":"${id}"`),
              )
              .catch((error: unknown) => String(error).slice(0, 120));
          return {
            turnsSummary: await listed("thread/turns/list", { limit: 5 }),
            turnsFull: await listed("thread/turns/list", {
              ...{ limit: 5, itemsView: "full" },
            }),
            items: await listed("thread/items/list", {
              ...{ turnId, limit: 50, sortDirection: "desc" },
            }),
            read: await listed("thread/read", { includeTurns: true }),
          };
        };
        const turnId = await owner.begin(thread, "LAB:touch");
        await until("ask", () => asks()[0]);
        await plain.call("turn/steer", {
          ...{ threadId: thread, expectedTurnId: turnId },
          ...{ clientUserMessageId: id, input: [{ type: "text", text }] },
        });
        const accepted = await lists(turnId);
        const allow = (n: number) => {
          owner.transport.send({
            ...{ id: asks()[n]?.["id"], result: { decision: "accept" } },
          });
        };
        allow(0);
        await until("second ask", () => asks()[1]);
        const readAndRunning = await lists(turnId);
        allow(1);
        await until("end", () => owner.completed(thread).length);
        await sleep(500);
        const ended = await lists(turnId);
        const started = (await plain.call("turn/start", {
          ...{ threadId: thread, input: [{ type: "text", text: "LAB:plain" }] },
        })) as { turn: { id: string } };
        const first: unknown[] = [];
        while (owner.completed(thread).length < 2) {
          const { data } = (await plain.call("thread/turns/list", {
            ...{ threadId: thread, limit: 1 },
          })) as {
            data: { id: string; status: string; completedAt: unknown }[];
          };
          const [turn] = data;
          const now =
            turn?.id === started.turn.id
              ? `${turn.status}, ${turn.completedAt ? "ended" : "no end"}`
              : "missing";
          if (first.at(-1) !== now) first.push(now);
        }
        const stopped = await owner.begin(thread, "LAB:touch");
        await until("third ask", () => asks()[2]);
        await owner.call("turn/interrupt", {
          ...{ threadId: thread, turnId: stopped },
        });
        await sleep(800);
        const { data } = (await plain.call("thread/turns/list", {
          ...{ threadId: thread, limit: 1 },
        })) as { data: { status: string; completedAt: unknown }[] };
        return {
          ...{ accepted, readAndRunning, ended, startedTurn: first },
          stoppedTurn: `${String(data[0]?.status)}, ${data[0]?.completedAt ? "ended" : "no end"}`,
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
     * Codex only asks in its plan mode. Whoever follows the thread can answer,
     * and whoever leaves without an answer takes nothing from the others.
     */
    async otherClientAnswersQuestion() {
      const bench = new Bench();
      const shared = await startShared(bench);
      const METHOD = "item/tool/requestUserInput";
      try {
        const owner = shared.first;
        const thread = await owner.thread(bench);
        await owner.turn(thread, "LAB:plain");
        const ask = async (from: Client, answer: string, leaves?: Client) => {
          const before = owner.completed(thread).length;
          const resolved = owner.notifications("serverRequest/resolved").length;
          const asked = owner.notifications(METHOD).length;
          await owner.begin(thread, "LAB:question", [], "plan");
          await until("question", () => {
            const all = [owner, from, ...(leaves ? [leaves] : [])];
            return (
              owner.notifications(METHOD).length > asked &&
              all.every((one) => one.notifications(METHOD).length > 0)
            );
          });
          leaves?.transport.close?.();
          await sleep(leaves ? 1_500 : 300);
          const stillOpen = owner.completed(thread).length === before;
          const request = from.notifications(METHOD).at(-1);
          from.transport.send({
            id: request?.["id"],
            result: { answers: { colour: { answers: [answer] } } },
          });
          await until("finish", () => owner.completed(thread).length > before);
          return {
            params: field(request, "params", "questions"),
            stillOpen,
            resolvedForOwner:
              owner.notifications("serverRequest/resolved").length > resolved,
            reachedModel: requestsWith(answer).length > 0,
            hooks: bench
              .hooks()
              .map(({ payload }) => payload?.["hook_event_name"])
              .slice(-4),
          };
        };
        const other = await shared.attach();
        await other.call("thread/resume", { threadId: thread });
        const second = await ask(other, "Blue-from-second");
        const leaving = await shared.attach();
        await leaving.call("thread/resume", { threadId: thread });
        const afterLeaving = await ask(owner, "Red-from-owner", leaving);
        return { second, afterLeaving };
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
    /** Children of children, and the worker that reviews. */
    async childLineage() {
      const bench = new Bench();
      const { client, thread, finish } = await start(bench, {
        config: "[features]\nmulti_agent_v2 = true\n[agents]\nmax_depth = 3",
      });
      await client.turn(thread, "LAB:family");
      await sleep(4_000);
      const count = bench.hooks().length;
      await client.call("review/start", {
        ...{ threadId: thread, target: { type: "uncommittedChanges" } },
      });
      await sleep(3_000);
      await finish();
      const all = lineage(bench.hooks());
      return {
        rows: all.slice(0, count) as unknown as Json,
        shown: understood("codex", bench.hooks()),
        review: all.slice(count) as unknown as Json,
      };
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
