import { spawn } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { startModel, type Step } from "../../agent-probe/lab/model.ts";
import { sleep, type AgentName } from "./world-client.ts";

type Json = Record<string, unknown>;
export type Answer = {
  /** The tool's structured result, if it had one. */
  data?: Json;
  /** Matka's error code, or `NOT_OFFERED` when there is no such tool. */
  error?: string;
  text: string;
};
type Call = { tool: string; input: Json };
type Setup = {
  url: string;
  scopes: readonly string[];
  clientId: string;
  /** Only where the identity is simulated. Otherwise the agent signs in. */
  token?: string;
};

const LIMIT = 200_000;
const strip = (text: string) => text.replace(/\u001b\[[0-9;?]*[A-Za-z]/gu, "");

/**
 * A real Claude Code or Codex that is connected to Matka over MCP. It has a
 * home of its own, so nothing of the person's agents is read or changed. The
 * scripted model decides which tool it calls. The agent makes the call itself
 * and hands the result back to the model, which is where it is read here.
 */
export class Coordinator {
  readonly agent: AgentName;
  private readonly home: string;
  private readonly env: Record<string, string>;
  private model!: Awaited<ReturnType<typeof startModel>>;
  private next: Call | undefined;
  /** Names of the tools that the agent offered to the model last time. */
  offered: string[] = [];

  constructor(agent: AgentName, name: string, root: string) {
    this.agent = agent;
    this.home = join(root, "coordinator-" + name);
    mkdirSync(join(this.home, ".codex"), { recursive: true });
    mkdirSync(join(this.home, "work"));
    // Both agents open a browser through one of these.
    const opener = `#!/bin/sh\nprintf '%s' "$1" > '${join(this.home, "url")}'\n`;
    for (const file of ["xdg-open", "open-url"]) {
      writeFileSync(join(this.home, file), opener);
      chmodSync(join(this.home, file), 0o755);
    }
    this.env = {
      ...{ HOME: this.home, CODEX_HOME: join(this.home, ".codex") },
      PATH: `${this.home}:${process.env["PATH"] ?? ""}`,
      ...{ BROWSER: join(this.home, "open-url"), DISPLAY: ":99" },
      ...{ LANG: "C.UTF-8", ANTHROPIC_API_KEY: "synthetic" },
      ...{ CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1" },
      ...{ DISABLE_AUTOUPDATER: "1", ENABLE_TOOL_SEARCH: "false" },
    };
  }

  private run(args: string[], seconds = 60, terminal = false) {
    const command = terminal
      ? [
          "python3",
          join(import.meta.dirname, "terminal.py"),
          String(seconds),
          this.agent,
          ...args,
        ]
      : [this.agent, ...args];
    const child = spawn(command[0] ?? "", command.slice(1), {
      ...{ cwd: join(this.home, "work"), env: this.env },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let text = "";
    for (const stream of [child.stdout, child.stderr])
      stream.on("data", (chunk) => {
        if (text.length < LIMIT) text += String(chunk);
      });
    const timer = setTimeout(() => child.kill("SIGKILL"), seconds * 1_000);
    const done = new Promise<{ code: number | null; text: string }>((ok) =>
      child.on("close", (code) => {
        clearTimeout(timer);
        ok({ code, text: strip(text) });
      }),
    );
    return { done, output: () => strip(text) };
  }

  async start() {
    this.model = await startModel(({ results, tools, marker }): Step => {
      if (tools.length) this.offered = tools;
      const call = this.next;
      if (marker !== "call" || !call || !tools.length) return { text: "title" };
      if (results) return { text: "done" };
      return this.agent === "claude"
        ? { tool: `mcp__matka__${call.tool}`, input: call.input }
        : { tool: call.tool, namespace: "mcp__matka", input: call.input };
    });
    this.env["ANTHROPIC_BASE_URL"] = this.model.url;
  }

  /** As the dashboard describes it. */
  async configure({ url, scopes, clientId, token }: Setup) {
    if (this.agent === "claude") {
      await this.run(["mcp", "remove", "--scope", "user", "matka"]).done;
      const { code, text } = await this.run([
        ...["mcp", "add-json", "--scope", "user", "matka"],
        JSON.stringify({
          ...{ type: "http", url },
          ...(token
            ? { headers: { Authorization: `Bearer ${token}` } }
            : {
                oauth: {
                  ...{ clientId, callbackPort: 8765, scopes: scopes.join(" ") },
                },
              }),
        }),
      ]).done;
      if (code !== 0) throw new Error("claude mcp add: " + text);
      return;
    }
    writeFileSync(
      join(this.home, ".codex/config.toml"),
      [
        'model = "gpt-5.5"',
        'model_provider = "lab"',
        // Otherwise it asks the system for a keyring.
        'mcp_oauth_credentials_store = "file"',
        "[mcp_servers.matka]",
        `url = ${JSON.stringify(url)}`,
        // The scripted model answers at once, before the tools have loaded.
        // With this, Codex waits for them.
        "required = true",
        // The person's own choice in Codex. Matka still checks every call.
        'default_tools_approval_mode = "approve"',
        ...(token
          ? ['bearer_token_env_var = "LAB_TOKEN"']
          : [
              `scopes = ${JSON.stringify(scopes)}`,
              "[mcp_servers.matka.oauth]",
              `client_id = ${JSON.stringify(clientId)}`,
              'callback_url = "http://127.0.0.1/callback"',
            ]),
        "[model_providers.lab]",
        'name = "lab"',
        `base_url = "${this.model.url}/v1"`,
        'wire_api = "responses"',
      ].join("\n") + "\n",
    );
    if (token) this.env["LAB_TOKEN"] = token;
  }

  /** Starts the agent's own sign-in. `consent` is what the person does. */
  async signIn(consent: (url: string) => Promise<void>) {
    const file = join(this.home, "url");
    rmSync(file, { force: true });
    const login = this.run(["mcp", "login", "matka"], 90, true);
    for (let n = 0; n < 200 && !existsSync(file); n++) await sleep(100);
    if (!existsSync(file))
      throw new Error("No browser was opened: " + login.output());
    await sleep(100);
    await consent(readFileSync(file, "utf8"));
    const { code, text } = await login.done;
    if (code !== 0)
      throw new Error("Sign-in: " + text.replace(/https?:\S+/gu, "URL"));
  }

  /** One turn in a new conversation, in which the agent calls one tool. */
  async call(tool: string, input: Json = {}): Promise<Answer> {
    this.next = { tool, input };
    const before = this.model.requests.length;
    const prompt = "LAB:call";
    const { code, text } = await this.run(
      this.agent === "claude"
        ? [
            ...["-p", prompt, "--allowedTools", "mcp__matka"],
            ...["--output-format", "json"],
          ]
        : ["exec", "--skip-git-repo-check", "--sandbox", "read-only", prompt],
    ).done;
    this.next = undefined;
    const last = this.model.requests
      .slice(before)
      .filter(({ results }) => results > 0)
      .at(-1);
    if (!last)
      throw new Error(
        `${this.agent} made no call (${String(code)}): ${text.slice(-600)}`,
      );
    return this.read(last.raw);
  }

  private read(raw: string): Answer {
    const body = JSON.parse(raw) as { messages?: Json[]; input?: Json[] };
    const found: string[] = [];
    const collect = (value: unknown): void => {
      if (typeof value === "string") found.push(value);
      else if (Array.isArray(value)) value.forEach(collect);
      else if (value && typeof value === "object")
        for (const key of ["text", "content", "output"])
          collect((value as Json)[key]);
    };
    for (const item of body.messages ?? body.input ?? []) {
      if (String(item["type"]).endsWith("_output")) collect(item["output"]);
      if (Array.isArray(item["content"]))
        for (const part of item["content"] as Json[])
          if (part["type"] === "tool_result") collect(part["content"]);
    }
    const text = found.join("\n");
    const start = text.indexOf("{");
    let value: Json | undefined;
    // Codex puts a line about the duration before the result.
    for (let end = text.length; start >= 0 && end > start && !value;) {
      try {
        value = JSON.parse(text.slice(start, end)) as Json;
      } catch {
        end = text.lastIndexOf("}", end - 2) + 1;
      }
    }
    const error = value?.["error"] as { code?: string } | undefined;
    if (error?.code) return { error: error.code, text };
    if (!value || /no such tool|unsupported call|unknown tool/iu.test(text))
      return { error: "NOT_OFFERED", text };
    return { data: value, text };
  }

  /** What the agent keeps on disk, to look for tokens. */
  stop() {
    this.model.close();
  }
}
