import { hostname, type } from "node:os";
import { stripVTControlCharacters } from "node:util";
import type { AuthService, Pairing } from "../auth/service.ts";

export type Mode = "direct" | "interactive";
export interface Context {
  version: string;
  machine: string;
  os: string;
  mode: Mode;
  signal: AbortSignal;
  /** Injected by tests. Otherwise loaded on first use. */
  auth?: AuthService;
  onPairing?: (pairing: Pairing) => void;
}
export function localContext(
  version: string,
  mode: Mode,
  signal = new AbortController().signal,
): Context {
  return {
    version,
    machine: stripVTControlCharacters(hostname()).replace(
      /[^\p{L}\p{N}._-]/gu,
      "",
    ),
    os: type(),
    mode,
    signal,
  };
}

export interface Result {
  code: number;
  // Public, display-safe text only. Never pass raw errors, input or payloads.
  message: string;
  kind?: "info" | "success" | "warning" | "result";
  exit?: boolean;
}
export interface Command {
  name: string;
  description: string;
  usage: string;
  aliases?: readonly string[];
  available?: (context: Context) => boolean;
  execute: (
    args: readonly string[],
    context: Context,
  ) => Result | Promise<Result>;
}

// Commands with arguments validate them in their typed handler.
function noArgs(
  usage: string,
  handler: (context: Context) => Result | Promise<Result>,
): Command["execute"] {
  return (args, context) =>
    args.length ? { code: 1, message: "Usage: " + usage } : handler(context);
}
export function machineStatus(context: Context) {
  return [context.machine, context.os].filter(Boolean).join(" · ");
}
// Loaded lazily so --help, --version and future hooks stay fast.
async function authService(context: Context): Promise<AuthService> {
  if (context.auth) return context.auth;
  const { createAuthService } = await import("../auth/service.ts");
  return createAuthService();
}

const LOGIN_USAGE = "login [--server URL] [--open]";
function parseLogin(args: readonly string[]) {
  const options: { server?: string; open?: boolean } = {};
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    const value = args[index + 1];
    if (arg === "--open" && !options.open) options.open = true;
    else if (arg === "--server" && value && options.server === undefined) {
      options.server = value;
      index++;
    } else return undefined;
  }
  return options;
}

const commands: readonly Command[] = [
  {
    name: "help",
    aliases: ["--help"],
    description: "Show available commands",
    usage: "help",
    execute: noArgs("help", (context) => ({
      code: 0,
      message: [
        "Usage: matka [command | --help | --version]",
        ...availableCommands(context).map(
          (command) =>
            "  " +
            (context.mode === "interactive" ? "/" : "") +
            command.usage +
            "  " +
            command.description,
        ),
      ].join("\n"),
    })),
  },
  {
    name: "version",
    aliases: ["--version"],
    description: "Print version",
    usage: "version",
    execute: noArgs("version", (context) => ({
      code: 0,
      message: context.version,
    })),
  },
  {
    name: "login",
    description: "Pair this machine with your Matka account",
    usage: LOGIN_USAGE,
    async execute(args, context) {
      const options = parseLogin(args);
      if (!options) return { code: 1, message: "Usage: " + LOGIN_USAGE };
      return (await authService(context)).login({
        ...options,
        machineName: context.machine,
        os: context.os,
        cliVersion: context.version,
        signal: context.signal,
        onPairing: context.onPairing,
      });
    },
  },
  {
    name: "status",
    description: "Show this machine and its pairing",
    usage: "status",
    execute: noArgs("status", async (context) => {
      const result = await (await authService(context)).status(context.signal);
      return {
        ...result,
        message: machineStatus(context) + "\n" + result.message,
      };
    }),
  },
  {
    name: "logout",
    description: "Revoke this machine's access",
    usage: "logout",
    execute: noArgs("logout", async (context) =>
      (await authService(context)).logout(),
    ),
  },
  {
    name: "exit",
    description: "Close Matka",
    usage: "exit",
    available: (context) => context.mode === "interactive",
    execute: noArgs("exit", () => ({ code: 0, message: "", exit: true })),
  },
];
export function availableCommands(context: Context) {
  return commands.filter((command) => command.available?.(context) ?? true);
}
export function findCommand(name: string, context: Context) {
  return availableCommands(context).find(
    (command) => command.name === name || command.aliases?.includes(name),
  );
}
export function suggestions(line: string, context: Context) {
  if (!/^\/\S*$/u.test(line)) return [];
  const prefix = line.slice(1).toLowerCase();
  return availableCommands(context).filter((command) =>
    command.name.startsWith(prefix),
  );
}
export function parseLine(line: string) {
  const words = line.trim().split(/\s+/u);
  return [words[0]?.replace(/^\//u, "").toLowerCase() ?? "", ...words.slice(1)];
}
export async function execute(
  args: readonly string[],
  context: Context,
): Promise<Result> {
  const [name = "help", ...rest] = args;
  const command = findCommand(name, context);
  if (!command)
    return { code: 1, message: "Unknown command. Run matka --help for usage." };
  try {
    return await command.execute(rest, context);
  } catch {
    return {
      code: 1,
      message: context.signal.aborted ? "Cancelled." : "Command failed.",
    };
  }
}
