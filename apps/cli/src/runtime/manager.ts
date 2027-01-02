import { existsSync } from "node:fs";
import { mkdir, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { adapters } from "@matka/adapters";
import type { AgentKind, LocalResult } from "@matka/protocol";
import { DaemonError, type DaemonClient } from "../local/client.ts";
import {
  defaultDirectory,
  ensurePrivateDirectory,
  StorageError,
} from "../local/files.ts";
import { endpoint } from "../local/transport.ts";
import { isInstalled, type SetupEnvironment } from "../setup/agents.ts";
import { programFor } from "../setup/programs.ts";
import type { HostOptions } from "../host/host.ts";
import { Runs, type Run } from "./runs.ts";
import { LogStore, logsPath } from "../logs/store.ts";
import {
  attach,
  captureVariables,
  end,
  findTmux,
  host,
  isAlive,
  obtainTmux,
  receive,
  sizeOf,
  socketFor,
  type Tmux,
} from "./tmux.ts";

const START_MS = 10_000;
/** A run that has not started by then never will. */
const LAUNCH_MS = 10_000;
const SETTLE_MS = 800;
const DAEMON = "daemon";

export type Outcome = { code: number; message: string };

/** Opens the store for one task, so no command keeps the file open. */
async function withRuns<T>(home: string, action: (runs: Runs) => Promise<T>) {
  await ensurePrivateDirectory(home);
  const runs = new Runs(home);
  try {
    return await action(runs);
  } finally {
    runs.close();
  }
}

async function privateSockets(home: string) {
  await ensurePrivateDirectory(home);
  await ensurePrivateDirectory(endpoint(home).directory);
  const directory = join(home, "run", "t");
  await mkdir(directory, { recursive: true, mode: 0o700 });
  await ensurePrivateDirectory(directory);
}

function builtEntry(environment: SetupEnvironment) {
  if (!isInstalled(environment))
    throw new StorageError(
      "Running in the background needs an installed Matka. Install it with npm install -g matka-cli.",
    );
  return environment.entry;
}

/** tmux leaves its socket behind. Removes those of runs that have ended. */
async function sweep(runs: Runs, home: string) {
  const open = new Set([DAEMON, ...runs.open().map(({ short }) => short)]);
  const directory = join(home, "run", "t");
  for (const name of await readdir(directory))
    if (!open.has(name) && /^[\da-f]{8}$/u.test(name))
      await rm(join(directory, name), { force: true });
}

/** Those that are alive. Records the end of any whose tmux is gone. */
async function reconcile(runs: Runs, home: string, tmux: Tmux | undefined) {
  const alive: Run[] = [];
  for (const run of runs.open()) {
    const young =
      run.state === "starting" && Date.now() - run.startedAt < LAUNCH_MS;
    const socket = socketFor(home, run.short);
    // Without tmux nobody can tell, so nothing is claimed to have ended.
    if (young || !tmux || (await isAlive(tmux, socket))) alive.push(run);
    else runs.ended(run, null);
  }
  return alive;
}
export const liveRuns = async (environment: SetupEnvironment) => {
  const { matkaHome: home, env } = environment;
  // Most people never start one. Then there is nothing to open.
  if (!existsSync(join(home, "runs.db"))) return [];
  const tmux = await findTmux(env).catch(() => undefined);
  return withRuns(home, (runs) => reconcile(runs, home, tmux));
};

// The daemon

const statusOf = (client: DaemonClient) =>
  client.request("status", {}, {}).catch((error: unknown) => {
    if (error instanceof DaemonError && error.code === "not_running")
      return undefined;
    throw error;
  });

export type Detached = {
  outcome: "started" | "moved" | "running";
  status: LocalResult<"status">;
};
/**
 * Makes sure that a daemon runs which outlives this terminal. One in another
 * terminal is asked to give way, which it refuses while it is in use.
 */
export async function ensureDetached(
  client: DaemonClient,
  environment: SetupEnvironment,
): Promise<Detached> {
  const { matkaHome: home, env, node } = environment;
  const tmux = await obtainTmux(env);
  const before = await statusOf(client);
  if (before?.mode === "detached")
    return { outcome: "running", status: before };
  const entry = builtEntry(environment);
  await privateSockets(home);
  let projectNames = false;
  if (before) {
    ({ projectNames } = await client.request("stop", {
      handover: true,
      force: false,
    }));
    const deadline = Date.now() + START_MS;
    while ((await statusOf(client)) && Date.now() < deadline) await delay(50);
  }
  const socket = socketFor(home, DAEMON);
  // Several commands may do this at once. One tmux and one daemon win.
  const start = () =>
    host(tmux, {
      ...{ socket, env, cwd: home },
      command: [
        ...[node, entry, "daemon", "--detached"],
        ...(projectNames ? ["--project-names"] : []),
      ],
    });
  let isOurs = await start();
  const deadline = Date.now() + START_MS;
  while (Date.now() < deadline) {
    const status = await statusOf(client);
    if (status?.mode === "detached")
      return { outcome: before ? "moved" : "started", status };
    await delay(50);
    // One that was just stopped still sends its last events from there.
    isOurs ||= await start();
  }
  throw new StorageError(
    "The daemon did not start in the background. Run matka-cli daemon to see why.",
  );
}

// Runs

/** Starts an agent in a tmux of its own, with this terminal's environment. */
export async function startRun(
  agent: AgentKind,
  args: readonly string[],
  environment: SetupEnvironment,
  options: {
    cwd: string;
    size?: { columns: number; rows: number } | undefined;
    /** Keep on this computer what it prints. */
    keepOutput?: boolean;
    /** Goes on with this conversation, in the run that it had. */
    resume?: { sessionId: string; profile: string | undefined };
    /** Matka hosts the agent, which then asks Matka and not its own screen. */
    hosted?: Omit<HostOptions, "args">;
    /** Told of the run before anything is started. It may throw to stop. */
    planned?: (run: Run) => void;
  },
): Promise<{ run: Run; isLive: boolean }> {
  const { matkaHome: home, env, node } = environment;
  const tmux = await obtainTmux(env);
  const program = await programFor(adapters[agent], environment);
  const entry = builtEntry(environment);
  await privateSockets(home);
  return withRuns(home, async (runs) => {
    const { cwd, size, keepOutput = false, resume } = options;
    // Notices runs whose terminal is gone, so that they count as ended.
    if (resume) await reconcile(runs, home, tmux);
    const { run, isLive } = resume
      ? runs.resume({ agent, ...resume })
      : { run: runs.create(agent), isLive: false };
    if (isLive) return { run, isLive };
    try {
      options.planned?.(run);
    } catch (error) {
      runs.ended(run, null);
      throw error;
    }
    if (keepOutput)
      withLogs(home, (logs) => {
        logs.keep(run.id, size ?? { columns: 120, rows: 40 }, true);
      });
    // Nobody chose to keep what is printed from now on.
    else if (resume) readLogs(home, (logs) => logs.finish(run.id));
    await sweep(runs, home);
    const started = await host(tmux, {
      ...{ socket: socketFor(home, run.short), cwd, size },
      // Always set, so that it can also be turned on later.
      env: {
        ...env,
        [captureVariables.node]: node,
        [captureVariables.entry]: entry,
        [captureVariables.home]: home,
        [captureVariables.run]: run.id,
      },
      capture: keepOutput,
      command: options.hosted
        ? [
            ...[node, entry, "hosted", home, run.id, program],
            JSON.stringify({ ...options.hosted, args }),
          ]
        : [node, entry, "managed", home, run.id, program, ...args],
    }).catch((error: unknown) => {
      runs.ended(run, null);
      throw error;
    });
    if (started) return { run, isLive };
    runs.ended(run, null);
    throw new StorageError("tmux could not start the agent.");
  });
}

/**
 * The run after a moment, since an agent that cannot start ends at once and
 * nobody is there to read what it printed.
 */
export const settle = async (run: Run, { matkaHome }: SetupEnvironment) => {
  await delay(SETTLE_MS);
  return withRuns(matkaHome, (runs) =>
    Promise.resolve(runs.get(run.id) ?? run),
  );
};

/** As it is recorded now, whether it is alive or has ended. */
export const runById = (id: string, { matkaHome }: SetupEnvironment) =>
  withRuns(matkaHome, (runs) => Promise.resolve(runs.get(id)));

/** Accepts the ID of a run or of its session, whole or its last eight. */
export async function findRun(
  text: string,
  environment: SetupEnvironment,
): Promise<Run | undefined> {
  const matches = (id: string | null) =>
    id !== null && (id === text || (text.length === 8 && id.endsWith(text)));
  const found = (await liveRuns(environment)).filter(
    ({ id, session }) => matches(id) || matches(session),
  );
  if (found.length > 1)
    throw new StorageError(
      "Several runs match, so nothing was done. Use the full ID.",
    );
  return found[0];
}

export async function stopRun(run: Run, environment: SetupEnvironment) {
  const { matkaHome: home, env } = environment;
  const tmux = await findTmux(env);
  const socket = socketFor(home, run.short);
  await end(tmux, socket);
  return withRuns(home, async (runs) => {
    // The launcher gives the agent a moment, then records how it ended.
    const deadline = Date.now() + 5_000;
    while (runs.get(run.id)?.state !== "ended" && Date.now() < deadline)
      await delay(50);
    if (await isAlive(tmux, socket)) return false;
    runs.ended(run, null);
    return true;
  });
}

function withLogs<T>(home: string, action: (logs: LogStore) => T): T {
  const logs = new LogStore(home);
  try {
    return action(logs);
  } finally {
    logs.close();
  }
}
/** Undefined when nothing was ever kept. */
export const readLogs = <T>(home: string, action: (logs: LogStore) => T) =>
  existsSync(logsPath(home)) ? withLogs(home, action) : undefined;

/** Turns keeping the output of a live run on, or pauses it. */
export async function keepOutput(
  run: Run,
  on: boolean,
  { matkaHome: home, env }: SetupEnvironment,
): Promise<boolean> {
  const tmux = await findTmux(env);
  const socket = socketFor(home, run.short);
  if (!on) {
    const paused = withLogs(home, (logs) => logs.pause(run.id));
    await receive(tmux, socket, false);
    return paused;
  }
  const size = await sizeOf(tmux, socket);
  if (!size) return false;
  withLogs(home, (logs) => {
    logs.keep(run.id, size);
  });
  return receive(tmux, socket, true);
}
/** Deletes what was kept, and keeps no more. */
export async function forgetOutput(
  id: string,
  { matkaHome: home, env }: SetupEnvironment,
): Promise<boolean> {
  // First, so the receiver cannot store what it still has.
  const removed = readLogs(home, (logs) => logs.remove(id)) ?? false;
  const run = await withRuns(home, (runs) => Promise.resolve(runs.get(id)));
  if (run && run.state !== "ended")
    await receive(await findTmux(env), socketFor(home, run.short), false);
  return removed;
}
/** A receiver that was killed is replaced. The gap is marked. */
export async function replaceReceiver(run: Run, home: string) {
  const tmux = await findTmux(process.env);
  await receive(tmux, socketFor(home, run.short), true);
}

/** Gives this terminal to a run, and says afterwards what became of it. */
export async function attachTo(
  id: string,
  home = defaultDirectory(),
): Promise<Outcome> {
  try {
    const tmux = await findTmux(process.env);
    return await withRuns(home, async (runs) => {
      const run = runs.get(id);
      if (!run) return { code: 1, message: "That run is gone." };
      const socket = socketFor(home, run.short);
      if (run.state !== "ended") await attach(tmux, socket);
      const name = `${adapters[run.agent].name} run ${run.short}`;
      if (await isAlive(tmux, socket))
        return {
          code: 0,
          message: `${name} goes on in the background. Return with matka-cli attach ${run.short}.`,
        };
      // The launcher writes this just after the terminal is gone.
      const deadline = Date.now() + 1_000;
      while (runs.get(id)?.state !== "ended" && Date.now() < deadline)
        await delay(25);
      runs.ended(run, null);
      const code = runs.get(id)?.exitCode ?? null;
      return code === 0
        ? { code, message: `${name} ended.` }
        : {
            code: code ?? 1,
            message: `${name} ended${code === null ? " unexpectedly" : ` with code ${String(code)}`}.`,
          };
    });
  } catch (error) {
    if (error instanceof StorageError)
      return { code: 1, message: error.message };
    throw error;
  }
}
