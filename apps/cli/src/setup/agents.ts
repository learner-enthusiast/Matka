import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";
import { adapters, shellLine, type Adapter } from "@matka/adapters";
import type { AgentKind } from "@matka/protocol";
import { defaultDirectory, StorageError } from "../local/files.ts";
import {
  findProgram,
  versionOf,
  type Found,
  type Installation,
} from "./programs.ts";

export type SetupEnvironment = {
  env: NodeJS.ProcessEnv;
  home: string;
  /** Matka's own directory. */
  matkaHome: string;
  node: string;
  /** The built CLI that agents will run. */
  entry: string;
};
export function systemEnvironment(env = process.env): SetupEnvironment {
  return {
    env,
    home: homedir(),
    matkaHome: defaultDirectory(env),
    node: process.execPath,
    // As invoked, so a symlink that survives upgrades stays in use.
    entry: resolve(process.argv[1] ?? ""),
  };
}

/**
 * Whether others can run this entry later with node: the built file, or the
 * link named after the command that npm makes to it.
 */
export const isInstalled = ({ entry }: Pick<SetupEnvironment, "entry">) =>
  /\.[cm]?js$|\/matka-cli$/u.test(entry) && existsSync(entry);

export function compareVersions(a: string, b: string) {
  const [left, right] = [a, b].map((text) => text.split(".").map(Number));
  for (let index = 0; index < 3; index++) {
    const difference = (left?.[index] ?? 0) - (right?.[index] ?? 0);
    if (difference) return difference;
  }
  return 0;
}

export type Support =
  | Extract<Found, { state: "missing" }>
  /** Older than what the lab verified, or unreadable. Not installed. */
  | { state: "unsupported"; version: string | undefined }
  /** Several versions, of which the person has to choose one. */
  | { state: "ambiguous"; version: undefined; candidates: Installation[] }
  | {
      state: "newer" | "verified";
      version: string;
      /** Further installations, which Matka does not use. */
      others: Installation[];
    };

export async function detect(
  adapter: Adapter,
  environment: SetupEnvironment,
): Promise<Support> {
  const found = await findProgram(adapter, environment);
  if (found.state === "missing") return found;
  if (found.state === "ambiguous") return { ...found, version: undefined };
  const version = await versionOf(found.program.path, environment);
  const order = version
    ? compareVersions(version, adapter.verifiedVersion)
    : -1;
  if (!version || order < 0) return { state: "unsupported", version };
  const { others } = found;
  return { state: order > 0 ? "newer" : "verified", version, others };
}

/** User-scope locations, from docs/agent-capabilities.md. */
export function locations(agent: AgentKind, { env, home }: SetupEnvironment) {
  const { launch, hookFile, skill } = adapters[agent];
  const { folder, variable, movesHome } = launch.directory;
  const moved = variable && env[variable];
  if (moved && !isAbsolute(moved))
    throw new StorageError(`${variable} must be an absolute path.`);
  const directory =
    moved && !movesHome ? moved : join(moved ? moved : home, folder);
  return {
    directory,
    settings: join(directory, hookFile.file),
    ...(skill
      ? {
          skill: join(skill.within === "home" ? home : directory, skill.folder),
        }
      : {}),
  };
}

export type InstalledHook = {
  event: string;
  matcher?: string | undefined;
  handler: Record<string, unknown>;
};

/** How an agent runs Matka for one of its events. */
function argvFor(
  agent: AgentKind,
  event: string,
  { env, matkaHome, node, entry }: SetupEnvironment,
) {
  for (const path of [node, entry, matkaHome])
    if (!isAbsolute(path) || /\p{Cc}|\$\{/u.test(path))
      throw new StorageError("Matka is installed at a path it cannot use.");
  return [
    ...[node, entry, "hook", agent, event],
    // An agent may be started without this variable.
    ...(env["MATKA_HOME"] ? ["--home", matkaHome] : []),
  ];
}

/** The command that an agent tells what it shows, and where it can stand. */
export function stateCommandFor(
  agent: AgentKind,
  environment: SetupEnvironment,
) {
  const { stateCommand } = adapters[agent];
  if (!stateCommand) return undefined;
  const { file, event, places } = stateCommand;
  return {
    settings: join(locations(agent, environment).directory, file),
    command: {
      type: "command",
      command: shellLine(argvFor(agent, event, environment)),
    },
    places,
  };
}

/** The exact hook entries for one agent. */
export function hooksFor(
  agent: AgentKind,
  environment: SetupEnvironment,
): InstalledHook[] {
  const { hooks, hookFile } = adapters[agent];
  return hooks.map(({ event, matcher, timeoutSeconds }) => {
    const argv = argvFor(agent, event, environment);
    const handler = hookFile.handler(argv, timeoutSeconds);
    return { event, ...(matcher ? { matcher } : {}), handler };
  });
}

/** Skills only make the command discoverable. The hook does the work. */
export function skillFor(agent: AgentKind): Record<string, string> {
  const { command, skill } = adapters[agent];
  if (!skill) return {};
  const body = `
Matka handles \`${command} start\`, \`${command} stop\` and \`${command} status\` in a hook, before they reach you. If you can read this, the hook did not run.

Tell the user that Matka did not handle the command, and that they can run \`matka-cli doctor\` in their own terminal. Do not run any command, and do not claim that tracking was started or stopped.
`;
  const front = [
    "name: matka",
    "description: Start, stop or check Matka tracking for this session.",
    ...skill.front,
  ];
  return {
    "SKILL.md": ["---", ...front, "---", body].join("\n"),
    ...skill.files,
  };
}
