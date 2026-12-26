import { spawn, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { connect, createServer, type Server, type Socket } from "node:net";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { WebSocket as UnixWebSocket } from "ws";
import { Bench, labRoot, REAL, until, type Json } from "./bench.ts";
import { ClaudeHost } from "./claude-host.ts";
import {
  Client,
  configure,
  field,
  installedHooks,
  type Transport,
} from "./codex-client.ts";
import { Matka } from "./matka.ts";
import { startModel, type ModelRequest, type Step } from "./model.ts";

/**
 * One logical machine for the dashboard lab: its own home, Matka credential,
 * local socket and daemon, with real Claude Code and Codex sessions. The lab
 * outside steers it through a socket in the bridge directory. It starts agents
 * and types into them like a person does. It never answers for the dashboard.
 *
 * The model is scripted. Everything else on this side is real.
 */
const cli = resolve(import.meta.dirname, "../../../apps/cli/dist/main.js");
const bridge = join(labRoot, "bridge");
const PORT = Number(process.env["LAB_PORT"] ?? 4100);
const TURN_MS = REAL ? 240_000 : 30_000;

/** Marks each session, so that text can be traced to exactly one of them. */
const IDENTITY = /IDENT-(\w+)/gu;

function script({ marker, prompt, results, tools }: ModelRequest): Step {
  if (!tools.length) return { text: "title" };
  const codex = tools.includes("exec_command");
  const once = (step: Step): Step => (results ? { text: "done" } : step);
  const run = (command: string): Step =>
    once(
      codex
        ? { tool: "exec_command", input: { cmd: command } }
        : { tool: "Bash", input: { command, description: "Lab step" } },
    );
  const file = /FILE-(\w+)/u.exec(prompt)?.[1] ?? "made";
  switch (marker) {
    case "touch":
      return run(`touch ${file}`);
    case "secret":
      return run(`API_TOKEN=synthetic-secret-value touch ${file}`);
    case "read":
      return run("echo synthetic");
    case "fail":
      return run(codex ? "exit 3" : "ls missing-file");
    case "ask":
      return once({
        tool: "AskUserQuestion",
        input: {
          questions: [
            {
              ...{ question: `Which color for ${file}?`, header: "Color" },
              options: ["Red", "Green"].map((label) => ({
                ...{ label, description: `Use ${label}` },
              })),
              multiSelect: false,
            },
          ],
        },
      });
    case "hang":
      return { hang: true };
    case "apierror":
      return { error: true };
    case "subagent":
      return once(
        codex
          ? {
              ...{ tool: "spawn_agent", namespace: "collaboration" },
              input: { message: "LAB:child", task_name: "child" },
            }
          : {
              tool: tools.includes("Agent") ? "Agent" : "Task",
              input: {
                ...{ description: "Lab child", prompt: "LAB:child" },
                subagent_type: "general-purpose",
              },
            },
      );
    default:
      return { text: "ok" };
  }
}
const model = await startModel(script);
const bench = new Bench();
/** Array.prototype.findLast, which the compile target does not have. */
const last = <T>(items: readonly T[], matches: (item: T) => boolean) =>
  items.filter(matches).at(-1);
const matka = new Matka(bench, "claude");
matka.run("setup", "--agent", "codex");
if (REAL)
  for (const [name, path] of [
    ["claude", ".claude/.credentials.json"],
    ["codex", ".codex/auth.json"],
  ] as const) {
    mkdirSync(join(matka.home, path, ".."), { recursive: true });
    symlinkSync(join(labRoot, `sign-in/${name}.json`), join(matka.home, path));
  }

/** The only way out. It can be cut, and it counts device sockets. */
class Network {
  private server: Server | undefined;
  private readonly open = new Set<Socket>();
  sockets = 0;
  mostSockets = 0;
  upgrades = 0;
  async up() {
    this.server = createServer((from) => {
      const to = connect(join(bridge, "server.sock"));
      let counted = false;
      const end = () => {
        from.destroy();
        to.destroy();
        this.open.delete(from);
        if (counted) this.sockets--;
        counted = false;
      };
      this.open.add(from);
      for (const side of [from, to]) side.on("error", end).on("close", end);
      from.once("data", (chunk: Buffer) => {
        if (!chunk.toString("latin1").startsWith("GET /v1/device/socket "))
          return;
        counted = true;
        this.upgrades++;
        this.mostSockets = Math.max(this.mostSockets, ++this.sockets);
      });
      from.pipe(to).pipe(from);
    }).listen(PORT, "127.0.0.1");
    await once(this.server, "listening");
  }
  down() {
    this.server?.close();
    for (const socket of this.open) socket.destroy();
  }
}
const network = new Network();
await network.up();

type Session = {
  id: () => string;
  prompt: (text: string) => Promise<void>;
  turns: () => number;
  /** What the agent said at the end of its last turn. */
  said: () => string;
  /** Whether the agent asks its own person right now. */
  asked: () => boolean;
  reply: (allow: boolean) => void;
  interrupt: () => Promise<void>;
  /** Shortens the conversation, which starts the same session again. */
  compact: () => Promise<void>;
  /** Ends it for good, where `close` may only stop watching. */
  end: () => Promise<void>;
  close: () => Promise<void>;
};
const sessions = new Map<string, Session>();

/** Some sessions work in a second project on the same machine. */
const otherProject = join(bench.root, "other-project");
mkdirSync(otherProject);
const projectOf = (name: unknown) =>
  name === "other" ? otherProject : bench.project;

async function openClaude(project: string, resume?: string): Promise<Session> {
  // Interactive sessions report their ID at start, which stream mode does too.
  const claude = new ClaudeHost(bench, model.url, {
    env: { HOME: matka.home },
    project,
    args: [
      ...(resume ? ["--resume", resume] : []),
      ...(REAL ? ["--model", process.env["LAB_CLAUDE_MODEL"] ?? "sonnet"] : []),
    ],
  });
  const answered = new Set<unknown>();
  const cancelled = () =>
    new Set(
      claude.messages
        .filter(({ type }) => type === "control_cancel_request")
        .map((message) => message["request_id"]),
    );
  const open = () =>
    last(
      claude.messages,
      (message) =>
        message["type"] === "control_request" &&
        field(message, "request", "subtype") === "can_use_tool" &&
        !answered.has(message["request_id"]) &&
        !cancelled().has(message["request_id"]),
    );
  return Promise.resolve({
    id: () =>
      claude.messages
        .map((message) => message["session_id"])
        .find((id) => typeof id === "string") ?? "",
    prompt: (text) => {
      claude.prompt(text);
      return Promise.resolve();
    },
    turns: () => claude.results().length,
    said: () => JSON.stringify(claude.results().at(-1)?.["result"] ?? ""),
    asked: () => open() !== undefined,
    reply: (allow) => {
      const ask = open();
      if (!ask) throw new Error("Nothing to answer");
      answered.add(ask["request_id"]);
      claude.send({
        type: "control_response",
        response: {
          subtype: "success",
          request_id: ask["request_id"],
          response: allow
            ? {
                behavior: "allow",
                updatedInput: field(ask, "request", "input"),
              }
            : { behavior: "deny", message: "Denied in lab" },
        },
      });
    },
    interrupt: () => {
      claude.interrupt();
      return Promise.resolve();
    },
    compact: async () => {
      await claude.turn("/compact");
    },
    end: () => claude.close(),
    close: () => claude.close(),
  });
}

/** Codex's shared local server on its documented default socket. */
let codexServer: ChildProcess | undefined;
let codexClient: Client | undefined;
async function codex(): Promise<Client> {
  if (codexClient) return codexClient;
  const { env } = configure(bench, model.url, {
    home: matka.home,
    extraHooks: installedHooks(matka),
    config: "[features]\nmulti_agent_v2 = true",
  });
  codexServer = spawn("codex", ["app-server", "--listen", "unix://"], {
    cwd: bench.project,
    env: { ...process.env, ...env },
    stdio: "ignore",
  });
  const path = join(
    env.CODEX_HOME,
    "app-server-control/app-server-control.sock",
  );
  await until("codex server", () => existsSync(path));
  const messages: Transport["messages"] = [];
  const connection = new UnixWebSocket(`ws+unix://${path}:/`, {
    perMessageDeflate: false,
  });
  connection.on("message", (data: Buffer) => {
    messages.push({
      ...(JSON.parse(data.toString("utf8")) as Json),
      receivedAt: Date.now(),
    });
  });
  await once(connection, "open");
  codexClient = new Client({
    messages,
    send: (message) => {
      connection.send(JSON.stringify(message));
    },
  });
  await codexClient.initialize();
  return codexClient;
}
async function openCodex(project: string, resume?: string): Promise<Session> {
  const client = await codex();
  if (resume) await client.call("thread/resume", { threadId: resume });
  const id =
    resume ?? (await client.thread(bench, { policy: "untrusted", project }));
  const answered = new Set<unknown>();
  const open = () =>
    last(
      client.notifications("item/commandExecution/requestApproval"),
      (message) =>
        field(message, "params", "threadId") === id &&
        !answered.has(message["id"]) &&
        client.completed(id).length === before,
    );
  let before = 0;
  return {
    id: () => id,
    prompt: async (text) => {
      before = client.completed(id).length;
      await client.begin(id, text);
    },
    turns: () => client.completed(id).length,
    said: () =>
      JSON.stringify(
        last(
          client.notifications("item/completed"),
          (message) =>
            field(message, "params", "threadId") === id &&
            field(message, "params", "item", "type") === "agentMessage",
        ) ?? "",
      ),
    asked: () => open() !== undefined,
    reply: (allow) => {
      const ask = open();
      if (!ask) throw new Error("Nothing to answer");
      answered.add(ask["id"]);
      client.transport.send({
        id: ask["id"],
        result: { decision: allow ? "accept" : "decline" },
      });
    },
    interrupt: async () => {
      const started = last(
        client.notifications("turn/started"),
        (message) => field(message, "params", "threadId") === id,
      );
      await client.call("turn/interrupt", {
        threadId: id,
        turnId: String(field(started, "params", "turn", "id")),
      });
    },
    compact: async () => {
      const done = client.completed(id).length;
      await client.call("thread/compact/start", { threadId: id });
      await until("compact", () => client.completed(id).length > done);
    },
    end: async () => {
      await client.call("thread/archive", { threadId: id });
    },
    close: async () => {
      await client.call("thread/unsubscribe", { threadId: id });
    },
  };
}

function run(args: string[], input?: string) {
  const child = spawn(process.execPath, [cli, ...args], {
    env: matka.env,
    cwd: bench.project,
  });
  let text = "";
  child.stdout.on("data", (chunk) => (text += String(chunk)));
  child.stderr.on("data", (chunk) => (text += String(chunk)));
  child.stdin.on("error", () => undefined);
  child.stdin.end(input);
  const done = once(child, "close").then(([code]) => ({
    ...{ code: code as number | null, text: text.trim() },
  }));
  return { child, done, output: () => text };
}

let daemon: ReturnType<typeof run> | undefined;
let login: ReturnType<typeof run> | undefined;
const get = (name: unknown) => {
  const session = sessions.get(String(name));
  if (!session) throw new Error("No session " + String(name));
  return session;
};

const methods: Record<string, (input: Json) => Promise<unknown>> = {
  matka: ({ args }) => run(args as string[]).done,
  async login() {
    const started = run([
      ...["login", "--server", `http://127.0.0.1:${String(PORT)}`],
    ]);
    login = started;
    return until(
      "code",
      () => /[B-Z2-9]{4}-[B-Z2-9]{4}/u.exec(started.output())?.[0],
    );
  },
  loggedIn: () => login?.done ?? Promise.reject(new Error("No login")),
  async startDaemon() {
    const started = run(["daemon"]);
    daemon = started;
    await until("daemon", () => started.output().includes("Listening"));
  },
  async stopDaemon({ signal }) {
    daemon?.child.kill(signal as NodeJS.Signals);
    return daemon?.done;
  },
  network: async ({ up }) => {
    if (up) await network.up();
    else network.down();
  },
  sockets: () =>
    Promise.resolve({
      ...{ now: network.sockets, most: network.mostSockets },
      upgrades: network.upgrades,
    }),
  async open({ name, agent, resume, project }) {
    const id = typeof resume === "string" ? resume : undefined;
    const session = await (agent === "codex"
      ? openCodex(projectOf(project), id)
      : openClaude(projectOf(project), id));
    sessions.set(String(name), session);
    const before = session.turns();
    await session.prompt(
      REAL
        ? "Reply with the single word ready. Use no tools."
        : `IDENT-${String(name)} LAB:plain`,
    );
    await until("first turn", () => session.turns() > before, TURN_MS);
    return session.id();
  },
  prompt: async ({ name, text }) => {
    await get(name).prompt(String(text));
  },
  /** Types something and waits until the agent is done with it. */
  async turn({ name, text }) {
    const session = get(name);
    const before = session.turns();
    await session.prompt(String(text));
    await until("turn", () => session.turns() > before, TURN_MS);
  },
  state: ({ name }) => {
    const session = get(name);
    return Promise.resolve({
      turns: session.turns(),
      asked: session.asked(),
    });
  },
  reply: ({ name, allow }) => {
    get(name).reply(allow === true);
    return Promise.resolve();
  },
  /** What Codex itself says about a session. */
  codexStatus: async ({ name }) =>
    field(
      await (
        await codex()
      ).call("thread/read", {
        threadId: get(name).id(),
        includeTurns: false,
      }),
      "thread",
      "status",
    ),
  interrupt: ({ name }) => get(name).interrupt(),
  compact: ({ name }) => get(name).compact(),
  end: ({ name }) => get(name).end(),
  close: ({ name }) => get(name).close(),
  /** The stored end of this machine's access, as if it was paired long ago. */
  aged: ({ days }) => {
    const path = join(matka.home, ".matka/credentials.json");
    const stored = JSON.parse(readFileSync(path, "utf8")) as Json;
    const expiresAt = new Date(Date.now() + Number(days) * 86_400_000);
    writeFileSync(path, JSON.stringify({ ...stored, expiresAt }));
    return Promise.resolve();
  },
  said: ({ name }) => Promise.resolve(get(name).said()),
  /** What a file in the project contains, if it exists. */
  content: ({ file }) => {
    const path = join(bench.project, String(file));
    return Promise.resolve(
      existsSync(path) ? readFileSync(path, "utf8").trim() : null,
    );
  },
  /** One question to a new agent that is connected to Matka over MCP. */
  async helper({ agent, url, token, text }) {
    const home = join(bench.root, "helper-" + randomUUID().slice(0, 8));
    mkdirSync(home);
    const own = { HOME: home, CODEX_HOME: home, LAB_TOKEN: String(token) };
    if (agent === "claude") {
      mkdirSync(join(home, ".claude"));
      symlinkSync(
        join(labRoot, "sign-in/claude.json"),
        join(home, ".claude/.credentials.json"),
      );
      writeFileSync(
        join(home, "mcp.json"),
        JSON.stringify({
          mcpServers: {
            matka: {
              ...{ type: "http", url },
              headers: { Authorization: "Bearer ${LAB_TOKEN}" },
            },
          },
        }),
      );
    } else {
      symlinkSync(join(labRoot, "sign-in/codex.json"), join(home, "auth.json"));
      writeFileSync(
        join(home, "config.toml"),
        `model_reasoning_effort = "low"\n[mcp_servers.matka]\n` +
          `url = ${JSON.stringify(url)}\nbearer_token_env_var = "LAB_TOKEN"\n` +
          `default_tools_approval_mode = "approve"\n`,
      );
    }
    const child = spawn(
      String(agent),
      agent === "claude"
        ? [
            ...["-p", String(text), "--mcp-config", join(home, "mcp.json")],
            ...["--strict-mcp-config", "--allowedTools", "mcp__matka"],
            ...["--model", process.env["LAB_CLAUDE_MODEL"] ?? "sonnet"],
          ]
        : [
            ...["exec", "--skip-git-repo-check", "--ephemeral"],
            // The namespace is the sandbox. Codex's own cannot nest.
            ...["--sandbox", "danger-full-access", String(text)],
          ],
      {
        ...{ cwd: home, env: { ...process.env, ...own } },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    let output = "";
    child.stdout.on("data", (chunk) => (output += String(chunk)));
    let errors = "";
    child.stderr.on("data", (chunk) => (errors += String(chunk)));
    const timer = setTimeout(() => child.kill("SIGKILL"), TURN_MS);
    const [code] = (await once(child, "close")) as [number | null];
    clearTimeout(timer);
    return { code, text: output.trim(), errors: errors.slice(-1_500) };
  },
  made: ({ file, project }) =>
    Promise.resolve(existsSync(join(projectOf(project), String(file)))),
  /** Which sessions' conversations contain a text, read at the model. */
  reached({ text }) {
    const found = model.requests
      .filter(({ raw }) => raw.includes(JSON.stringify(text).slice(1, -1)))
      .flatMap(({ raw }) => [...raw.matchAll(IDENTITY)].map(([, one]) => one));
    return Promise.resolve([...new Set(found)].sort());
  },
  /** How often a text stands in one conversation, at most. */
  copies({ text }) {
    const wanted = JSON.stringify(text).slice(1, -1);
    return Promise.resolve(
      Math.max(
        0,
        ...model.requests.map(({ raw }) => raw.split(wanted).length - 1),
      ),
    );
  },
  /** Hooks as the lab's own recorder saw them, independently of Matka. */
  hooks: ({ session }) =>
    Promise.resolve(
      bench
        .hooks()
        .filter(({ payload }) => payload?.["session_id"] === session)
        .map(({ label }) => label),
    ),
  /**
   * A managed run whose program only prints numbered lines, so that every one
   * of them can be looked for. It reports its session like Claude Code does.
   */
  async printer({ name, lines }) {
    const directory = join(bench.root, "printer-" + String(name));
    mkdirSync(directory);
    const session = randomUUID();
    const start = JSON.stringify({
      ...{ session_id: session, hook_event_name: "SessionStart" },
      ...{ source: "startup", cwd: bench.project },
    });
    const program = `#!/bin/sh
printf '%s' '${start}' | '${process.execPath}' '${cli}' hook claude_code SessionStart
while [ ! -e '${directory}/go' ]; do sleep 0.1; done
i=0
while [ $i -lt ${String(lines)} ]; do
  echo "PRINTED ${String(name)} $i ."
  i=$((i + 1))
  [ $((i % 20)) -eq 0 ] && sleep 0.2
done
sleep 1
`;
    writeFileSync(join(directory, "claude"), program, { mode: 0o755 });
    // Not with spawnSync: this process is also the machine's network.
    const child = spawn(
      process.execPath,
      [cli, "run", "claude", "--detach", "--keep-output"],
      {
        cwd: bench.project,
        env: {
          ...matka.env,
          PATH: `${directory}:${matka.env["PATH"] ?? ""}`,
        },
      },
    );
    let output = "";
    for (const stream of [child.stdout, child.stderr])
      stream.on("data", (chunk) => (output += String(chunk)));
    const [status] = (await once(child, "exit")) as [number | null];
    const run = await until(
      "run",
      () => /run ([\da-f]{8})\./u.exec(output)?.[1],
    ).catch(() => undefined);
    if (status !== 0 || !run) throw new Error("Not started: " + output);
    return { run, session };
  },
  print: ({ name }) => {
    writeFileSync(join(bench.root, "printer-" + String(name), "go"), "");
    return Promise.resolve();
  },
  /** A hook that no agent started, like any local process could try. */
  hook: ({ agent, payload }) =>
    run(
      [...["hook", String(agent), String(field(payload, "hook_event_name"))]],
      JSON.stringify(payload),
    ).done,
};

/** What this machine's own credential can do to somebody else's question. */
methods["attack"] = async ({ runId, id }) => {
  const { token } = JSON.parse(
    readFileSync(join(matka.home, ".matka/credentials.json"), "utf8"),
  ) as { token: string };
  const origin = `http://127.0.0.1:${String(PORT)}`;
  const post = (path: string, body?: Json) =>
    fetch(origin + path, {
      method: body ? "POST" : "GET",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  const send = async (path: string, body?: Json) =>
    (await post(path, body)).status;
  const socket = async (credential: string, headers: Json = {}) => {
    const client = new UnixWebSocket(
      origin.replace("http", "ws") + "/v1/device/socket",
      {
        headers: {
          authorization: `Bearer ${credential}`,
          ...headers,
        } as Record<string, string>,
      },
    );
    try {
      return await new Promise<string | number | undefined>((done) => {
        client.on("error", () => undefined);
        client.on("unexpected-response", (_, response) => {
          done(response.statusCode);
        });
        client.on("message", (data: Buffer) => {
          const frame = JSON.parse(data.toString("utf8")) as Json;
          if (frame["type"] === "ready")
            client.send(JSON.stringify({ v: 1, type: "sync", ids: [id] }));
          else done(`${String(frame["type"])} ${String(frame["status"])}`);
        });
      });
    } finally {
      client.terminate();
    }
  };
  const report = await post("/v1/interventions/report", {
    ...{ v: 1, id, outcome: "closed", reason: "answered_locally" },
  });
  const request = {
    kind: "permission",
    category: "shell",
    allowed: ["deny"],
  };
  return {
    register: await send("/v1/interventions", {
      ...{ v: 1, id: randomUUID(), runId, request, ttlSeconds: 60 },
    }),
    report: `${String(report.status)} ${String(((await report.json()) as Json)["status"])}`,
    human: await send("/trpc/interventions.decide", {
      ...{ id, sessionId: runId },
      decision: { kind: "permission", action: "approve" },
    }),
    stream: await send("/v1/stream"),
    socketFrame: await socket(token),
    badToken: await socket("matka_dev_" + "x".repeat(43)),
    withOrigin: await socket(token, { origin: "http://localhost:3001" }),
  };
};

const control = createServer((socket) => {
  socket.on("error", () => undefined);
  createInterface({ input: socket }).on("line", (line) => {
    const { id, method, input } = JSON.parse(line) as {
      id: number;
      method: string;
      input: Json;
    };
    void Promise.resolve()
      .then(() => {
        const call = methods[method];
        if (!call) throw new Error("Unknown method " + method);
        return call(input);
      })
      .then(
        (result) => ({ id, result }),
        (error: unknown) => ({ id, error: String(error) }),
      )
      .then((reply) => socket.write(JSON.stringify(reply) + "\n"));
  });
  // The lab outside is gone, so nothing here is needed any more.
  socket.on("close", () => {
    codexServer?.kill("SIGKILL");
    process.exit(0);
  });
});
control.listen(join(bridge, "world.sock"));
await once(control, "listening");
writeFileSync(join(bridge, "ready"), "");
