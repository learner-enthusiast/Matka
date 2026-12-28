import { homedir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";
import { adapters, type Adapter } from "@matka/adapters";
import type { AgentKind } from "@matka/protocol";
import { defaultDirectory, StorageError } from "../local/files.ts";
import { findProgram, versionOf, type Installation } from "./programs.ts";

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

export function compareVersions(a: string, b: string) {
  const [left, right] = [a, b].map((text) => text.split(".").map(Number));
  for (let index = 0; index < 3; index++) {
    const difference = (left?.[index] ?? 0) - (right?.[index] ?? 0);
    if (difference) return difference;
  }
  return 0;
}

export type Support =
  | { state: "missing" }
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

/** The exact hook entries for one agent. */
export function hooksFor(
  agent: AgentKind,
  { env, matkaHome, node, entry }: SetupEnvironment,
): InstalledHook[] {
  for (const path of [node, entry, matkaHome])
    if (!isAbsolute(path) || /\p{Cc}|\$\{/u.test(path))
      throw new StorageError("Matka is installed at a path it cannot use.");
  const { hooks, hookFile } = adapters[agent];
  return hooks.map(({ event, matcher, timeoutSeconds }) => {
    const argv = [
      ...[node, entry, "hook", agent, event],
      // An agent may be started without this variable.
      ...(env["MATKA_HOME"] ? ["--home", matkaHome] : []),
    ];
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

Tell the user that Matka did not handle the command, and that they can run \`matka doctor\` in their own terminal. Do not run any command, and do not claim that tracking was started or stopped.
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
