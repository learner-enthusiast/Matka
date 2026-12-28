import { once } from "node:events";
import { createServer } from "node:net";
import { spawn, type ChildProcess } from "node:child_process";
import { createInterface } from "node:readline";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { parseControl } from "../src/control.ts";
import type { Agent } from "../src/events.ts";

export type Json = Record<string, unknown>;
export type HookRecord = {
  kind: "start" | "end" | "signal";
  label: string;
  at: number;
  pid: number;
  signal?: string;
  payload?: Json;
};
export type Behavior = {
  delayMs?: number;
  stdout?: string;
  stderr?: string;
  exit?: number;
  onlyPrompt?: string;
};

/** With the person's own sign-in and real models, which take their time. */
export const REAL = process.env["LAB_REAL"] === "1";
export const labRoot = process.env["LAB_ROOT"] ?? "";
if (!labRoot) throw new Error("Start the lab with lab/launch.ts");

export const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function until<T>(
  what: string,
  read: () => T | undefined | false,
  timeoutMs = REAL ? 180_000 : 15_000,
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = read();
    if (value) return value;
    if (Date.now() > deadline) throw new Error("Timed out: " + what);
    await sleep(20);
  }
}

/** A project plus the hook log and hook answers for one experiment. */
export class Bench {
  readonly root: string;
  readonly project: string;
  readonly log: string;
  constructor() {
    this.root = mkdtempSync(join(labRoot, "work/x"));
    this.project = join(this.root, "project");
    this.log = join(this.root, "log");
    mkdirSync(this.project);
    mkdirSync(this.log);
  }
  hook(label: string) {
    return [
      process.execPath,
      join(import.meta.dirname, "hook.ts"),
      this.log,
      label,
    ];
  }
  answer(label: string, behavior?: Behavior) {
    const file = join(this.log, label + ".json");
    if (behavior) writeFileSync(file, JSON.stringify(behavior));
    else rmSync(file, { force: true });
  }
  hooks(label?: string, kind: HookRecord["kind"] = "start"): HookRecord[] {
    const file = join(this.log, "hooks.jsonl");
    if (!existsSync(file)) return [];
    return readFileSync(file, "utf8")
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line) as HookRecord)
      .filter((record) => record.kind === kind)
      .filter((record) => !label || record.label === label);
  }
  sequence = () => this.hooks().map(({ label }) => label);
  made = (name: string) => existsSync(join(this.project, name));
}

/** A child process that speaks one JSON object per line. */
export class JsonProcess {
  readonly child: ChildProcess;
  readonly messages: (Json & { receivedAt: number })[] = [];
  stderr = "";
  exitedAt: number | undefined;
  onMessage: (message: Json) => void = () => undefined;

  constructor(command: string, args: string[], cwd: string, env: Json = {}) {
    this.child = spawn(command, args, {
      cwd,
      env: { ...process.env, ...env } as NodeJS.ProcessEnv,
      stdio: ["pipe", "pipe", "pipe"],
    });
    this.child.stderr?.on("data", (chunk) => (this.stderr += String(chunk)));
    this.child.stdin?.on("error", () => undefined);
    this.child.on("exit", () => (this.exitedAt = Date.now()));
    if (!this.child.stdout) throw new Error("No stdout");
    createInterface({ input: this.child.stdout }).on("line", (line) => {
      if (!line.startsWith("{")) return;
      const message = JSON.parse(line) as Json;
      this.messages.push({ ...message, receivedAt: Date.now() });
      this.onMessage(message);
    });
  }
  send(message: Json) {
    this.child.stdin?.write(JSON.stringify(message) + "\n");
  }
  async close() {
    this.child.stdin?.end();
    await until("exit", () => this.exitedAt, 15_000);
  }
  async kill(signal: NodeJS.Signals) {
    this.child.kill(signal);
    await until("exit", () => this.exitedAt, 15_000);
  }
}

/** Replaces every volatile value, so committed evidence has synthetic IDs. */
export function sanitize(value: unknown): unknown {
  const seen = new Map<string, string>();
  const text = JSON.stringify(value)
    .replace(/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/gu, (id) => {
      const number = String(seen.size + 1).padStart(12, "0");
      const known = seen.get(id) ?? `00000000-0000-4000-8000-${number}`;
      seen.set(id, known);
      return known;
    })
    .replace(/(?<![\da-f])a[\da-f]{16}(?![\da-f])/gu, "a0000000000000001")
    .replaceAll(labRoot, "/lab")
    .replaceAll(resolve(import.meta.dirname, "../../.."), "/repo")
    .replaceAll(process.execPath, "/node")
    .replace(/\/lab\/work\/x\w{6}/gu, "/synthetic")
    .replace(/home-lab-work-x\w{6}-project/gu, "synthetic-project")
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/gu, "person@example.com")
    .replace(/\d{4}-\d\d-\d\dT[\d:.]+Z/gu, "2000-01-01T00:00:00.000Z")
    .replace(/\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d/gu, "2000-01-01T00-00-00")
    .replace(/\/20\d\d\/\d\d\/\d\d\//gu, "/2000/01/01/");
  return JSON.parse(text) as unknown;
}

type Experiment = () => Promise<Json>;

/** Runs this shard's experiments one at a time and writes a sanitized report. */
export async function runLab(
  experiments: Record<string, Experiment>,
  payloads: () => unknown,
  /** As the program says in here, where it may not be the one outside. */
  version?: string,
) {
  const names = process.argv.slice(2);
  const direct = process.env["LAB_DIRECT"] === "1";
  const [index = 0, count = 1] = (process.env["LAB_SHARD"] ?? "0/1")
    .split("/")
    .map(Number);
  // Slow experiments run only when they are named.
  const chosen = Object.entries(experiments)
    .filter(([name]) =>
      names.length
        ? names.includes(name)
        : direct === name.startsWith("direct") && !name.startsWith("slow"),
    )
    .filter((_, position) => position % count === index);
  const results: Json = {};
  for (const [name, experiment] of chosen)
    try {
      results[name] = await experiment();
    } catch (error) {
      results[name] = { failed: String(error) };
    }
  writeFileSync(
    join(labRoot, "out/report.json"),
    JSON.stringify(sanitize({ results, payloads: payloads(), version })),
  );
  // Agents killed mid-turn may leave children; the namespace ends with us.
  process.exit(0);
}

export const isAlive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

/** A Unix socket outside the project, and a client command that uses it. */
export async function socketListener(bench: Bench) {
  const path = join(bench.root, "m.sock");
  const client = join(bench.root, "hook-client.mjs");
  let received = "";
  const server = createServer((socket) =>
    socket.on("data", (chunk) => (received += String(chunk))),
  ).listen(path);
  await once(server, "listening");
  writeFileSync(
    client,
    `import{connect}from"node:net";const s=connect(${JSON.stringify(path)},()=>s.end("hello"));s.on("error",()=>{})`,
  );
  return {
    command: [process.execPath, client],
    received: () => received,
    close: () => server.close(),
  };
}

/** Sessions whose own prompt hook reported an exact start command. */
export const activatedSessions = (agent: Agent, bench: Bench) => [
  ...new Set(
    bench
      .hooks("UserPromptSubmit")
      .filter(
        ({ payload }) =>
          parseControl(agent, String(payload?.["prompt"])) === "start",
      )
      .map(({ payload }) => String(payload?.["session_id"])),
  ),
];

/** The first payload seen for each event, as material for fixtures. */
export const firstPayloads = (records: readonly HookRecord[]) => {
  const byEvent: Json = {};
  for (const { label, payload } of records) byEvent[label] ??= payload;
  return byEvent;
};
