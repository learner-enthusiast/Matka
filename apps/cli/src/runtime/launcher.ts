import { spawn } from "node:child_process";
import { constants } from "node:os";
import { z } from "zod";
import { existsSync } from "node:fs";
import { LogStore, logsPath } from "../logs/store.ts";
import { Runs } from "./runs.ts";
import { captureVariables } from "./tmux.ts";

/** How long an agent may take to end after its terminal was closed. */
const GRACE_MS = 3_000;

/** The receiver sees text only, so the size comes from here. */
function noteSize(home: string, id: string) {
  if (!existsSync(logsPath(home))) return;
  try {
    const store = new LogStore(home);
    const { columns, rows } = process.stdout;
    store.resize(id, { columns, rows });
    store.close();
  } catch {
    // Only the drawing of later output suffers from this.
  }
}

/**
 * `matka managed HOME RUN PROGRAM [ARGUMENT]...`, the only program in a run's
 * tmux. It starts the agent on this terminal and records how it ended. When
 * the agent ends, so does the terminal. No shell is ever left behind.
 */
export async function runManaged(args: readonly string[]): Promise<number> {
  const [home, id, program, ...rest] = args;
  if (!home || !program || !z.uuid().safeParse(id).success || !id) return 2;
  const runs = new Runs(home);
  if (!runs.running(id)) return 2;
  const own = runs.get(id);
  const env: NodeJS.ProcessEnv = { ...process.env, MATKA_RUN: id };
  for (const name of Object.values(captureVariables))
    Reflect.deleteProperty(env, name);
  process.stdout.on("resize", () => {
    noteSize(home, id);
  });
  const code = await runHere(program, rest, { env });
  if (own) runs.ended(own, code);
  runs.close();
  return code;
}

/** Runs an agent on this terminal. Returns how it ended. */
export function runHere(
  program: string,
  args: readonly string[],
  options: { env: NodeJS.ProcessEnv; cwd?: string },
) {
  return new Promise<number>((resolve) => {
    const agent = spawn(program, args, { ...options, stdio: "inherit" });
    let timer: NodeJS.Timeout | undefined;
    const pass = (signal: NodeJS.Signals) => () => {
      agent.kill(signal);
      timer ??= setTimeout(() => agent.kill("SIGKILL"), GRACE_MS);
    };
    // The terminal sends Ctrl+C to the agent itself, which decides.
    process.on("SIGINT", () => undefined);
    process.on("SIGQUIT", () => undefined);
    process.on("SIGHUP", pass("SIGHUP"));
    process.on("SIGTERM", pass("SIGTERM"));
    agent.on("error", () => {
      resolve(127);
    });
    agent.on("exit", (status, signal) => {
      clearTimeout(timer);
      resolve(status ?? 128 + (signal ? constants.signals[signal] : 0));
    });
  });
}
