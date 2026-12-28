import { execFileSync, spawn, spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { until, type Bench } from "./bench.ts";

const cli = resolve(import.meta.dirname, "../../../apps/cli/dist/main.js");

/** The built Matka CLI, set up in the experiment's own home. */
export class Matka {
  readonly home: string;
  readonly env: NodeJS.ProcessEnv;
  private readonly bench: Bench;
  private stop: (() => Promise<number | null>) | undefined;
  constructor(bench: Bench, agent?: string) {
    this.bench = bench;
    this.home = join(bench.root, "home");
    mkdirSync(this.home, { recursive: true });
    this.env = { ...process.env, HOME: this.home };
    const only = agent ? ["--agent", agent] : [];
    execFileSync(process.execPath, [cli, "setup", ...only], { env: this.env });
  }
  run(...args: string[]) {
    const { status, stdout, stderr } = spawnSync(
      process.execPath,
      [cli, ...args],
      { env: this.env, cwd: this.bench.project, encoding: "utf8" },
    );
    return { code: status, text: (stdout + stderr).trim() };
  }
  async startDaemon() {
    const child = spawn(process.execPath, [cli, "daemon"], {
      env: this.env,
      stdio: ["ignore", "ignore", "pipe"],
    });
    let output = "";
    child.stderr.on("data", (chunk) => (output += String(chunk)));
    await until("daemon", () => output.includes("Listening"));
    const exit = new Promise<number | null>((done) => child.on("exit", done));
    this.stop = () => {
      child.kill("SIGTERM");
      return exit;
    };
  }
  /** Pairs this home. Somebody outside approves the code. */
  async login(server: string, showCode: (code: string) => void) {
    const child = spawn(process.execPath, [cli, "login", "--server", server], {
      env: this.env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let output = "";
    child.stdout.on("data", (chunk) => (output += String(chunk)));
    child.stderr.on("data", (chunk) => (output += String(chunk)));
    const exit = new Promise<number | null>((done) => child.on("exit", done));
    showCode(
      await until(
        "code",
        () => /[B-Z2-9]{4}-[B-Z2-9]{4}/u.exec(output)?.[0],
        15_000,
      ),
    );
    const code = await exit;
    if (code !== 0) throw new Error("Login failed: " + output);
  }
  stopDaemon = async () => this.stop?.();
  /** Event names without sequence numbers and times, or the refusal. */
  events(session: string): string[] {
    const { code, text } = this.run("events", session);
    return code
      ? [text]
      : text.split("\n").map((line) => line.split("  ").slice(2).join(" "));
  }
  /** Status and tracking of one session, as the list shows them. */
  listed(session: string) {
    const line = this.run("sessions")
      .text.split("\n")
      .find((text) => text.includes(session.slice(-8)));
    return line?.split("  ").slice(1, 3).join(", ") ?? "not listed";
  }
}
