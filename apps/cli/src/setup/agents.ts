import { execFile } from "node:child_process";
import { constants } from "node:fs";
import { access, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { delimiter, isAbsolute, join, resolve } from "node:path";
import { promisify } from "node:util";
import { adapters, type Adapter } from "@matka/adapters";
import type { AgentKind } from "@matka/protocol";
import { defaultDirectory, StorageError } from "../local/files.ts";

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

const VERSION = /\d+\.\d+\.\d+/u;
export function compareVersions(a: string, b: string) {
  const [left, right] = [a, b].map((text) => text.split(".").map(Number));
  for (let index = 0; index < 3; index++) {
    const difference = (left?.[index] ?? 0) - (right?.[index] ?? 0);
    if (difference) return difference;
  }
  return 0;
}

export async function findBinary(name: string, path: string | undefined) {
  for (const directory of (path ?? "").split(delimiter)) {
    if (!isAbsolute(directory)) continue;
    const file = join(directory, name);
    try {
      await access(file, constants.X_OK);
      if ((await stat(file)).isFile()) return file;
    } catch {
      // Not in this directory.
    }
  }
  return undefined;
}

export type Support =
  | { state: "missing" }
  /** Older than what the lab verified, or unreadable. Not installed. */
  | { state: "unsupported"; version: string | undefined }
  | { state: "newer" | "verified"; version: string };

export async function detect(
  { agent, verifiedVersion }: Adapter,
  { env }: SetupEnvironment,
): Promise<Support> {
  const name = agent === "codex" ? "codex" : "claude";
  const binary = await findBinary(name, env["PATH"]);
  if (!binary) return { state: "missing" };
  let version: string | undefined;
  try {
    const { stdout } = await promisify(execFile)(binary, ["--version"], {
      env,
      timeout: 10_000,
      maxBuffer: 64 * 1024,
    });
    version = VERSION.exec(stdout)?.[0];
  } catch {
    // Reported as unsupported.
  }
  const order = version ? compareVersions(version, verifiedVersion) : -1;
  if (!version || order < 0) return { state: "unsupported", version };
  return { state: order > 0 ? "newer" : "verified", version };
}

function configured(value: string | undefined, fallback: string, name: string) {
  if (!value) return fallback;
  if (!isAbsolute(value))
    throw new StorageError(`${name} must be an absolute path.`);
  return value;
}

/** User-scope locations, from docs/agent-capabilities.md. */
export function locations(agent: AgentKind, { env, home }: SetupEnvironment) {
  if (agent === "codex") {
    const directory = configured(
      env["CODEX_HOME"],
      join(home, ".codex"),
      "CODEX_HOME",
    );
    return {
      settings: join(directory, "hooks.json"),
      // Codex reads personal skills from the home directory only.
      skill: join(home, ".agents/skills/matka"),
    };
  }
  const directory = configured(
    env["CLAUDE_CONFIG_DIR"],
    join(home, ".claude"),
    "CLAUDE_CONFIG_DIR",
  );
  return {
    settings: join(directory, "settings.json"),
    skill: join(directory, "skills/matka"),
  };
}

export type InstalledHook = {
  event: string;
  matcher?: string | undefined;
  handler: Record<string, unknown>;
};

const quote = (text: string) => `'${text.replaceAll("'", String.raw`'\''`)}'`;

/** The exact hook entries for one agent. */
export function hooksFor(
  agent: AgentKind,
  { env, matkaHome, node, entry }: SetupEnvironment,
): InstalledHook[] {
  for (const path of [node, entry, matkaHome])
    if (!isAbsolute(path) || /\p{Cc}|\$\{/u.test(path))
      throw new StorageError("Matka is installed at a path it cannot use.");
  return adapters[agent].hooks.map(({ event, matcher, timeoutSeconds }) => {
    const args = [
      ...[entry, "hook", agent, event],
      // An agent may be started without this variable.
      ...(env["MATKA_HOME"] ? ["--home", matkaHome] : []),
    ];
    const handler =
      agent === "claude_code"
        ? // Claude Code starts this directly, without a shell.
          { type: "command", command: node, args, timeout: timeoutSeconds }
        : {
            type: "command",
            command: [node, ...args].map(quote).join(" "),
            timeout: timeoutSeconds,
          };
    return { event, ...(matcher ? { matcher } : {}), handler };
  });
}

/** Skills only make the command discoverable. The hook does the work. */
export function skillFor(agent: AgentKind): Record<string, string> {
  const { command } = adapters[agent];
  const body = `
Matka handles \`${command} start\`, \`${command} stop\` and \`${command} status\` in a hook, before they reach you. If you can read this, the hook did not run.

Tell the user that Matka did not handle the command, and that they can run \`matka doctor\` in their own terminal. Do not run any command, and do not claim that tracking was started or stopped.
`;
  const front = [
    "name: matka",
    "description: Start, stop or check Matka tracking for this session.",
  ];
  return agent === "claude_code"
    ? {
        "SKILL.md": [
          ...["---", ...front],
          'argument-hint: "start | stop | status"',
          // Keeps the model and scheduled prompts from using the command.
          "disable-model-invocation: true",
          ...["---", body],
        ].join("\n"),
      }
    : {
        "SKILL.md": ["---", ...front, "---", body].join("\n"),
        "agents/openai.yaml": "policy:\n  allow_implicit_invocation: false\n",
      };
}
