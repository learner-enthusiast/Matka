import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { connect, type Socket } from "node:net";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { findAgent, namespace } from "../../agent-probe/lab/namespace.ts";

type Json = Record<string, unknown>;
export type AgentName = "claude" | "codex";
export const sleep = (ms: number) =>
  new Promise<void>((done) => setTimeout(done, ms));
export async function until<T>(
  what: string,
  read: () => T | Promise<T>,
  ms = 20_000,
): Promise<NonNullable<Exclude<T, false>>> {
  const end = Date.now() + ms;
  for (;;) {
    const value = await read();
    if (value) return value as NonNullable<Exclude<T, false>>;
    if (Date.now() > end) throw new Error("Timed out: " + what);
    await sleep(50);
  }
}

/** Steers scripts/agent-probe/lab/world.ts, one logical machine. */
export class World {
  readonly name: string;
  readonly bridge: string;
  private readonly child: ChildProcess;
  private socket: Socket | undefined;
  private next = 0;
  private readonly waiting = new Map<
    number,
    { resolve: (value: unknown) => void; reject: (error: Error) => void }
  >();

  constructor(
    name: string,
    root: string,
    /** With the person's own sign-in and real models. */
    real?: { port: number; signIn: Record<string, string> },
  ) {
    this.name = name;
    this.bridge = join(root, name);
    mkdirSync(join(this.bridge, "out"), { recursive: true });
    this.child = spawn(
      "bwrap",
      namespace({
        agents: { claude: findAgent("claude"), codex: findAgent("codex") },
        ...{ out: join(this.bridge, "out"), bridge: this.bridge },
        ...{ hostname: name, args: [] },
        ...(real
          ? {
              signIn: real.signIn,
              env: { LAB_REAL: "1", LAB_PORT: String(real.port) },
            }
          : {}),
        script: resolve(import.meta.dirname, "../../agent-probe/lab/world.ts"),
      }),
      { stdio: ["ignore", "inherit", "inherit"] },
    );
  }
  async ready() {
    await until("world", () => existsSync(join(this.bridge, "ready")), 60_000);
    const socket = connect(join(this.bridge, "world.sock"));
    this.socket = socket;
    createInterface({ input: socket }).on("line", (line) => {
      const { id, result, error } = JSON.parse(line) as {
        id: number;
        result?: unknown;
        error?: string;
      };
      const call = this.waiting.get(id);
      this.waiting.delete(id);
      if (error === undefined) call?.resolve(result);
      else call?.reject(new Error(`${this.name}: ${error}`));
    });
  }
  call<T = unknown>(method: string, input: Json = {}): Promise<T> {
    const id = ++this.next;
    return new Promise<unknown>((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      this.socket?.write(JSON.stringify({ id, method, input }) + "\n");
    }) as Promise<T>;
  }
  async matka(...args: string[]): Promise<string> {
    const { code, text } = await this.call<{ code: number; text: string }>(
      "matka",
      { args },
    );
    if (code !== 0) throw new Error(`matka-cli ${args.join(" ")}: ${text}`);
    return text;
  }
  /** Opens a session, and gives consent only as far as asked. */
  async open(
    name: string,
    agent: AgentName,
    consent: "none" | "track" | "share" | "remote" = "remote",
    resume?: string,
  ): Promise<string> {
    const id = await this.call<string>("open", { name, agent, resume });
    if (consent !== "none") await this.consent(id, consent);
    return id;
  }
  async consent(id: string, level: "track" | "share" | "remote") {
    await this.matka("track", id);
    if (level === "track") return;
    await this.matka("share", id, "--yes");
    if (level === "remote") await this.matka("remote", id, "--yes");
  }
  prompt = (name: string, text: string) => this.call("prompt", { name, text });
  turn = (name: string, text: string) => this.call("turn", { name, text });
  state = (name: string) =>
    this.call<{ turns: number; asked: boolean }>("state", { name });
  made = (file: string) => this.call<boolean>("made", { file });
  reached = (text: string) => this.call<string[]>("reached", { text });
  sockets = () =>
    this.call<{ now: number; most: number; upgrades: number }>("sockets");
  stop() {
    this.socket?.destroy();
    this.child.kill("SIGTERM");
  }
}
