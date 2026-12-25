import { hostname, type } from "node:os";
import { stripVTControlCharacters } from "node:util";

export type Mode = "direct" | "interactive";
export interface Context {
  version: string;
  machine: string;
  os: string;
  mode: Mode;
  signal: AbortSignal;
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
  handler: (context: Context) => Result,
): Command["execute"] {
  return (args, context) =>
    args.length ? { code: 1, message: "Usage: " + usage } : handler(context);
}
export function machineStatus(context: Context) {
  return [context.machine, context.os].filter(Boolean).join(" · ");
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
    name: "status",
    description: "Show local machine and operating system",
    usage: "status",
    execute: noArgs("status", (context) => ({
      code: 0,
      message: machineStatus(context),
    })),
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
