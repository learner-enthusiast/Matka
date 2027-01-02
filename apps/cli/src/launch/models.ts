import { spawn } from "node:child_process";
import { join } from "node:path";
import { adapters, type Model } from "@matka/adapters";
import {
  launchModelsSchema,
  type AgentKind,
  type LaunchModels,
} from "@matka/protocol";
import { ensurePrivateDirectory } from "../local/files.ts";
import type { SetupEnvironment } from "../setup/agents.ts";
import { findProgram } from "../setup/programs.ts";

const TIMEOUT_MS = 20_000;
const MAX_OUTPUT = 4 * 1024 * 1024;

/** What is told of them, and what only this machine needs. */
export type KnownModels = { offered: LaunchModels | null; items: Model[] };
const NONE: KnownModels = { offered: null, items: [] };
const known = (source: LaunchModels["source"], items: Model[]): KnownModels => {
  const offered = launchModelsSchema.safeParse({
    source,
    items: items.map(({ id, name, efforts, needsEffort }) => ({
      ...{ id, name },
      ...(efforts ? { efforts } : {}),
      ...(needsEffort ? { needsEffort } : {}),
    })),
  }).data;
  return offered ? { offered, items } : NONE;
};

/**
 * Asks the agent itself which models can be chosen, since only it knows what
 * its sign-in and plan include. None when it does not say.
 */
export async function modelsOf(
  agent: AgentKind,
  environment: SetupEnvironment,
): Promise<KnownModels> {
  const adapter = adapters[agent];
  const { models } = adapter.launch;
  const { source } = models;
  if ("items" in models) return known(source, [...models.items]);
  try {
    const found = await findProgram(adapter, environment);
    if (found.state !== "found") return NONE;
    // An empty folder, so that no project's settings are read.
    const cwd = join(environment.matkaHome, "run", "ask");
    await ensurePrivateDirectory(cwd);
    const items = await ask(found.program.path, models, {
      ...{ cwd, env: environment.env },
    });
    return known(source, items);
  } catch {
    return NONE;
  }
}

function ask(
  program: string,
  {
    args,
    input,
    read,
  }: Extract<
    (typeof adapters)[AgentKind]["launch"]["models"],
    { args: unknown }
  >,
  place: { cwd: string; env: NodeJS.ProcessEnv },
) {
  return new Promise<ReturnType<typeof read>>((resolve) => {
    const child = spawn(program, args, {
      ...place,
      stdio: [input ? "pipe" : "ignore", "pipe", "ignore"],
      // A group of its own, so that its helpers end with it.
      detached: true,
    });
    let output = "";
    let isOver = false;
    const finish = (items: ReturnType<typeof read>) => {
      if (isOver) return;
      isOver = true;
      clearTimeout(timer);
      try {
        if (child.pid) process.kill(-child.pid, "SIGKILL");
      } catch {
        // It ended by itself.
      }
      resolve(items);
    };
    const timer = setTimeout(() => {
      finish([]);
    }, TIMEOUT_MS);
    child.once("error", () => {
      finish([]);
    });
    child.stdout?.setEncoding("utf8").on("data", (text: string) => {
      output += text;
      if (output.length > MAX_OUTPUT) finish([]);
      else if (input && text.includes("\n")) {
        const items = read(output);
        if (items.length) finish(items);
      }
    });
    child.once("close", (code) => {
      finish(input || code === 0 ? read(output) : []);
    });
    // It may end before it has read them.
    child.stdin?.on("error", () => undefined);
    for (const line of input?.(place.cwd) ?? [])
      child.stdin?.write(JSON.stringify(line) + "\n");
  });
}
