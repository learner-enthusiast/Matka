import { execFile, spawn } from "node:child_process";
import { join } from "node:path";
import {
  defaultDirectory,
  ensurePrivateDirectory,
  StorageError,
} from "../local/files.ts";
import { findBinary } from "../setup/programs.ts";
import {
  installedIn,
  installTmux,
  type InstallOptions,
} from "./tmux-install.ts";

/** Below this, options that Matka relies on are missing. */
const MINIMUM = [3, 2] as const;
/** tmux refuses longer commands, with a message that explains nothing. */
export const MAX_COMMAND_BYTES = 12_000;
const SESSION = "matka";
const COMMAND_MS = 5_000;

export type Tmux = { path: string; version: string };

/** Filled by the installation of the package. */
export const packagedTools = join(import.meta.dirname, "../../vendor");
/** Filled on first use, when the installation could not do it. */
const ownTools = (env: NodeJS.ProcessEnv) =>
  join(defaultDirectory(env), "tools");

async function usable(path: string, env: NodeJS.ProcessEnv) {
  const { output } = await execute(path, ["-V"], env);
  const [, major, minor] =
    /^tmux (?:next-)?(\d+)\.(\d+)/u.exec(output)?.map(Number) ?? [];
  if (major === undefined || minor === undefined) return undefined;
  if (major < MINIMUM[0] || (major === MINIMUM[0] && minor < MINIMUM[1]))
    return undefined;
  return { path, version: `${String(major)}.${String(minor)}` };
}

/** The person's own tmux if it is recent enough, or else Matka's. */
export async function findTmux(env: NodeJS.ProcessEnv): Promise<Tmux> {
  const installed = await findBinary("tmux", env["PATH"]);
  const candidates = [
    ...(installed ? [installed] : []),
    installedIn(packagedTools),
    installedIn(ownTools(env)),
  ];
  for (const path of candidates) {
    const tmux = await usable(path, env);
    if (tmux) return tmux;
  }
  throw new StorageError(
    `This needs tmux ${MINIMUM.join(".")} or later, ${installed ? `and ${installed} is not` : "which is not installed"}.`,
  );
}

/** Installs Matka's own tmux if there is no usable one. */
export async function obtainTmux(
  env: NodeJS.ProcessEnv,
  directory?: string,
  options: InstallOptions = {},
): Promise<Tmux> {
  try {
    return await findTmux(env);
  } catch (missing) {
    if (!(missing instanceof StorageError)) throw missing;
    try {
      // This may be the first thing that Matka stores for this person.
      if (!directory) await ensurePrivateDirectory(defaultDirectory(env));
      const path = await installTmux(directory ?? ownTools(env), options);
      const tmux = await usable(path, env);
      if (tmux) return tmux;
    } catch (error) {
      if (!(error instanceof StorageError)) throw error;
      throw new StorageError(
        `${missing.message} ${error.message} Try again, or install tmux yourself.`,
      );
    }
    throw new StorageError(
      `${missing.message} The downloaded one does not run on this computer. Install tmux yourself.`,
    );
  }
}

/** Without what an outer tmux or another managed run left behind. */
export function cleanEnvironment(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const inherited = new Set(["TMUX", "TMUX_PANE", "MATKA_RUN"]);
  return Object.fromEntries(
    Object.entries(env).filter(([name]) => !inherited.has(name)),
  );
}

function execute(
  path: string,
  args: readonly string[],
  env: NodeJS.ProcessEnv,
  cwd?: string,
) {
  return new Promise<{ ok: boolean; output: string }>((resolve) => {
    execFile(
      path,
      args,
      {
        env: cleanEnvironment(env),
        timeout: COMMAND_MS,
        maxBuffer: 64 * 1024,
        ...(cwd === undefined ? {} : { cwd }),
      },
      (error, stdout) => {
        resolve({ ok: !error, output: stdout.trim() });
      },
    );
  });
}

/** Every run has a server of its own, so no command can reach another one. */
export const socketFor = (home: string, name: string) =>
  join(home, "run", "t", name);
/** Neither the person's settings nor their default server are used. */
const serverAt = (socket: string) => ["-f", "/dev/null", "-S", socket];

const options: readonly (readonly string[])[] = [
  ["set-option", "-g", "status", "off"],
  ["set-option", "-g", "escape-time", "10"],
  ["set-option", "-g", "history-limit", "10000"],
  ["set-option", "-g", "focus-events", "on"],
  ["set-option", "-g", "extended-keys", "on"],
  ["set-option", "-g", "automatic-rename", "off"],
  // The prefix can only detach and scroll. It can open neither a shell nor
  // tmux's command prompt.
  ["unbind-key", "-a", "-T", "prefix"],
  ["unbind-key", "-a", "-T", "root"],
  ["bind-key", "d", "detach-client"],
  ["bind-key", "[", "copy-mode"],
  ["bind-key", "C-b", "send-prefix"],
];

/** What the receiver has to know. The launcher keeps it from the agent. */
export const captureVariables = {
  node: "MATKA_CAPTURE_NODE",
  entry: "MATKA_CAPTURE_ENTRY",
  home: "MATKA_CAPTURE_HOME",
  run: "MATKA_CAPTURE_RUN",
} as const;
/**
 * tmux runs this with a shell. It is always the same text: paths come from the
 * environment of the run's own tmux, so nothing in them can be interpreted.
 */
const CAPTURE = `exec "$${captureVariables.node}" "$${captureVariables.entry}" capture "$${captureVariables.home}" "$${captureVariables.run}"`;
const pipe = ["pipe-pane", "-O", "-t", `=${SESSION}:`];

/** Starts one receiver, and ends the one before. Without it, only ends it. */
export const receive = async (tmux: Tmux, socket: string, on: boolean) =>
  (
    await execute(
      tmux.path,
      [...serverAt(socket), ...pipe, ...(on ? [CAPTURE] : [])],
      process.env,
    )
  ).ok;
export async function sizeOf(tmux: Tmux, socket: string) {
  const { output } = await execute(
    tmux.path,
    [
      ...[...serverAt(socket), "display-message", "-p", "-t", `=${SESSION}:`],
      "#{pane_width} #{pane_height}",
    ],
    process.env,
  );
  const [columns, rows] = output.split(" ").map(Number);
  return columns && rows ? { columns, rows } : undefined;
}

/** tmux takes a semicolon at the end of an argument as its own separator. */
const literal = (argument: string) => argument.replace(/;$/u, String.raw`\;`);

/**
 * Runs one program in a new private server, which ends with it. Arguments are
 * passed on as they are, without a shell. False if the server already runs.
 */
export async function host(
  tmux: Tmux,
  options_: {
    socket: string;
    command: readonly string[];
    env: NodeJS.ProcessEnv;
    /** Inherited, since tmux would expand a directory given as an option. */
    cwd: string;
    size?: { columns: number; rows: number } | undefined;
    /** Also hands everything that is printed to a receiver, from the start. */
    capture?: boolean;
  },
): Promise<boolean> {
  const { socket, command, env, cwd, size, capture = false } = options_;
  const bytes = command.reduce((sum, one) => sum + Buffer.byteLength(one), 0);
  if (bytes > MAX_COMMAND_BYTES)
    throw new StorageError("These arguments are too long for a managed run.");
  const args = [
    ...serverAt(socket),
    "start-server",
    ...options.flatMap((option) => [";", ...option]),
    ...[";", "new-session", "-d", "-s", SESSION],
    ...["-x", String(size?.columns ?? 120), "-y", String(size?.rows ?? 40)],
    ...["--", ...command.map(literal)],
    // In the same turn, so tmux has not read anything from the program yet.
    ...(capture ? [";", ...pipe, CAPTURE] : []),
  ];
  return (await execute(tmux.path, args, env, cwd)).ok;
}

export const isAlive = async (tmux: Tmux, socket: string) =>
  (
    await execute(
      tmux.path,
      [...serverAt(socket), "has-session", "-t", `=${SESSION}`],
      process.env,
    )
  ).ok;

/** Ends the program and its server, and nothing else. */
export const end = async (tmux: Tmux, socket: string) =>
  (await execute(tmux.path, [...serverAt(socket), "kill-server"], process.env))
    .ok;

/** Gives this terminal to the program until it ends or the person detaches. */
export function attach(tmux: Tmux, socket: string): Promise<boolean> {
  return new Promise((resolve) => {
    const child = spawn(
      tmux.path,
      [...serverAt(socket), "attach-session", "-t", `=${SESSION}`],
      { stdio: "inherit", env: cleanEnvironment(process.env) },
    );
    // Ctrl+C belongs to the agent while it has the terminal.
    const ignore = () => undefined;
    process.on("SIGINT", ignore);
    const done = (ok: boolean) => {
      process.off("SIGINT", ignore);
      resolve(ok);
    };
    child.on("error", () => {
      done(false);
    });
    child.on("close", (code) => {
      done(code === 0);
    });
  });
}
