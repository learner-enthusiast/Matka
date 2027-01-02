import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { REAL, until, type Bench, type Json } from "./bench.ts";
import type { Matka } from "./matka.ts";

export const events = [
  ...["SessionStart", "UserPromptSubmit", "PreToolUse", "PermissionRequest"],
  ...["PostToolUse", "SubagentStart", "SubagentStop", "Stop", "Interrupt"],
  "SessionEnd",
];
export const field = (value: unknown, ...path: string[]): unknown =>
  path.reduce<unknown>(
    (current, key) =>
      current && typeof current === "object"
        ? (current as Json)[key]
        : undefined,
    value,
  );

export type CodexOptions = {
  hooks?: "managed" | "none";
  /** Further managed hooks, as TOML. */
  extraHooks?: string;
  hookFields?: Record<string, string>;
  policy?: string;
  sandbox?: string;
  project?: string;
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
export function configure(
  bench: Bench,
  modelUrl: string,
  options: CodexOptions,
) {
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
    REAL
      ? `model_reasoning_effort = "low"\n${process.env["LAB_CODEX_MODEL"] ? `model = "${process.env["LAB_CODEX_MODEL"]}"\n` : ""}`
      : `model = "gpt-5.5"\nmodel_provider = "lab"\n${options.config ?? ""}\n` +
          `[model_providers.lab]\nname = "lab"\nbase_url = "${modelUrl}/v1"\n` +
          `wire_api = "responses"\n`,
  );
  return { home, env: { HOME: home, CODEX_HOME: join(home, ".codex") } };
}

/** What setup installed, for the managed policy that Codex trusts. */
export function installedHooks(matka: Matka): string {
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

export type Transport = {
  messages: (Json & { receivedAt: number })[];
  send(message: Json): void;
  close?: () => void;
};

/** One documented app-server client, over stdio or a WebSocket. */
export class Client {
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
  async initialize(experimentalApi = true) {
    await this.call("initialize", {
      clientInfo: { name: "matka_lab", title: "Lab", version: "0" },
      capabilities: { experimentalApi },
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
  async thread(bench: Bench, options: CodexOptions = {}): Promise<string> {
    const result = await this.call("thread/start", {
      cwd: options.project ?? bench.project,
      approvalPolicy: options.policy ?? "untrusted",
      // The surrounding namespace is the sandbox. Codex's own cannot nest.
      sandbox: options.sandbox ?? "danger-full-access",
    });
    return String(field(result, "thread", "id"));
  }
  async begin(thread: string, text: string, extra: Json[] = [], mode?: "plan") {
    const settings = {
      ...{ model: "gpt-5.5", reasoning_effort: null },
      developer_instructions: null,
    };
    const result = await this.call("turn/start", {
      threadId: thread,
      input: [{ type: "text", text }, ...extra],
      ...(mode ? { collaborationMode: { mode, settings } } : {}),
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
