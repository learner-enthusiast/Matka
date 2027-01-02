import { hostname, type } from "node:os";
import { stripVTControlCharacters } from "node:util";
import type { Api } from "../auth/api.ts";
import type { AuthService, Pairing } from "../auth/service.ts";
import type { Store } from "../auth/store.ts";
import type { DaemonClient } from "../local/client.ts";
import type { SetupEnvironment } from "../setup/agents.ts";
import { agentWords } from "./agents.ts";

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
  /** Shows progress of a command that keeps running. */
  notify?: (line: string) => void;
  /** Injected by tests. Otherwise the real daemon, environment and paths. */
  daemon?: DaemonClient;
  store?: Store;
  env?: NodeJS.ProcessEnv;
  setup?: SetupEnvironment;
  /** Where an agent would start. Otherwise the current folder. */
  cwd?: string;
  /** The size of the person's terminal, if there is one to give away. */
  terminal?: { columns: number; rows: number } | undefined;
  api?: (server: string) => Pick<Api, "messages">;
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
    ...(process.stdin.isTTY && process.stdout.isTTY
      ? {
          terminal: {
            columns: process.stdout.columns || 120,
            rows: process.stdout.rows || 40,
          },
        }
      : {}),
  };
}

export interface Result {
  code: number;
  // Public, display-safe text only. Never pass raw errors, input or payloads.
  message: string;
  kind?: "info" | "success" | "warning" | "result";
  exit?: boolean;
  /** A signal ended the command as intended, so it is not a failure. */
  stopped?: boolean;
  /** Interactive mode lets the person pick one, then runs its arguments. */
  choose?: Choice;
  /** Give the terminal to this managed run, then carry on. */
  attach?: string;
  /** Runs a program in this terminal, then ends with its code. */
  takeOver?: () => Promise<{ code: number; message: string }>;
  /** Show what this managed run printed. */
  logs?: string;
}
export interface Choice {
  title: string;
  /** What the person should know before choosing. */
  detail?: string;
  options: readonly { label: string; args: readonly string[] }[];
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
// Loaded lazily so --help and --version stay fast.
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

const pairingChanged = async (context: Context) => {
  await (await import("./transport.ts")).pairingChanged(context);
};

const DAEMON_USAGE = "daemon [--project-names | status | stop [--yes]]";
const MESSAGES_USAGE = "messages <session>";
const SETUP_USAGE = `setup [--agent ${agentWords}] [--dry-run]`;
const UNINSTALL_USAGE = `uninstall [--agent ${agentWords}]`;

const commands: readonly Command[] = [
  {
    name: "help",
    aliases: ["--help"],
    description: "Show available commands",
    usage: "help",
    execute: noArgs("help", (context) => ({
      code: 0,
      message: [
        "Usage: matka-cli [command | --help | --version]",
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
      const result = await (
        await authService(context)
      ).login({
        ...options,
        machineName: context.machine,
        os: context.os,
        cliVersion: context.version,
        signal: context.signal,
        onPairing: context.onPairing,
      });
      // A running daemon connects at once.
      if (result.code === 0) await pairingChanged(context);
      return result;
    },
  },
  {
    name: "status",
    description: "Show this machine, its pairing and the daemon",
    usage: "status",
    execute: noArgs("status", async (context) => {
      const [{ daemonLine }, { daemonClient }, auth] = await Promise.all([
        import("../setup/doctor.ts"),
        import("./sessions.ts"),
        authService(context),
      ]);
      // Independent answers: either may fail without hiding the other.
      const [result, daemon] = await Promise.all([
        auth.status(context.signal),
        daemonLine(daemonClient(context), context.signal).catch(() => ({
          text: "Daemon: its state could not be determined.",
        })),
      ]);
      return {
        ...result,
        message: [machineStatus(context), result.message, daemon.text].join(
          "\n",
        ),
      };
    }),
  },
  {
    name: "logout",
    description: "Revoke this machine's access",
    usage: "logout",
    execute: noArgs("logout", async (context) => {
      const { withdrawAll } = await import("./sharing.ts");
      const problem = await withdrawAll(context);
      const result = await (await authService(context)).logout();
      await pairingChanged(context);
      return problem
        ? { ...result, code: 1, message: `${result.message}\n${problem}` }
        : result;
    }),
  },
  {
    name: "daemon",
    description: "Receive agent events until stopped, or check or stop that",
    usage: DAEMON_USAGE,
    async execute(args, context) {
      const [action, ...rest] = args;
      if (action === "status" && !rest.length)
        return (await import("./runs.ts")).daemonStatus(context);
      if (action === "stop")
        return (await import("./runs.ts")).daemonStop(rest, context);
      const names = args.includes("--project-names");
      // Set by Matka itself when it starts one in the background.
      const detached = args.includes("--detached");
      if (
        context.mode === "interactive" ||
        args.length !== Number(names) + Number(detached)
      )
        return { code: 1, message: "Usage: " + DAEMON_USAGE };
      return (await import("./local.ts")).runDaemon(
        { keepProjectNames: names, mode: detached ? "detached" : "foreground" },
        context,
      );
    },
  },
  {
    name: "transport",
    description: "Show the daemon's connection to the server",
    usage: "transport status",
    async execute(args, context) {
      if (args.length !== 1 || args[0] !== "status")
        return { code: 1, message: "Usage: transport status" };
      return (await import("./transport.ts")).transportStatus(context);
    },
  },
  {
    name: "detach",
    aliases: ["--detach"],
    description: "Keep the daemon running in the background",
    usage: "detach",
    execute: noArgs("detach", async (context) =>
      (await import("./runs.ts")).detach(context),
    ),
  },
  {
    name: "run",
    description: "Start an agent that goes on without this terminal",
    usage: `run <${agentWords}> [--detach] [--keep-output] [agent arguments]`,
    execute: async (args, context) =>
      (await import("./runs.ts")).run(args, context),
  },
  {
    name: "resume",
    description: "Go on with an agent's earlier session, in the same history",
    usage: `resume <${agentWords}> <session ID> [--detach | --manual] [--keep-output]`,
    execute: async (args, context) =>
      (await import("./resume.ts")).resume(args, context),
  },
  {
    name: "attach",
    description: "Open an agent that Matka started",
    usage: "attach <run>",
    execute: async (args, context) =>
      (await import("./runs.ts")).attach(args, context),
  },
  {
    name: "stop",
    description: "End an agent that Matka started",
    usage: "stop <run> [--yes]",
    execute: async (args, context) =>
      (await import("./runs.ts")).stop(args, context),
  },
  {
    name: "launch",
    description: "Let your account start agents on this machine, or stop that",
    usage: "launch <status | allow | forbid>",
    execute: async (args, context) =>
      (await import("./launch.ts")).launch(args, context),
  },
  {
    name: "logs",
    description: "Read what an agent printed, if you chose to keep it",
    usage: "logs [run] [keep | pause | delete | upload | unupload]",
    execute: async (args, context) =>
      (await import("./logs.ts")).logs(args, context),
  },
  {
    name: "sessions",
    description: "List agent sessions on this machine",
    usage: "sessions",
    execute: noArgs("sessions", async (context) =>
      (await import("./sessions.ts")).listSessions(context),
    ),
  },
  ...(
    [
      ["track", "Track one session, metadata only"],
      ["untrack", "Stop tracking a session and delete its events"],
      ["events", "Show the events of a tracked session"],
      ["share", "Send a tracked session's metadata to your account"],
      ["unshare", "Stop sending a session and delete unsent events"],
      ["remote", "Answer a shared session's questions from the dashboard"],
      ["unremote", "Turn off remote answers for a session"],
    ] as const
  ).map(([name, description]) => ({
    name,
    description,
    usage: `${name} <session>${name === "remote" ? " [--prompts [--commands]]" : ""}${name === "share" || name === "remote" ? " [--yes]" : ""}`,
    execute: async (args: readonly string[], context: Context) =>
      (await import("./sessions.ts")).sessionCommand(name, args, context),
  })),
  {
    name: "messages",
    description: "Read the messages that connected agents left for a session",
    usage: MESSAGES_USAGE,
    async execute(args, context) {
      const [target, ...rest] = args;
      return target && !rest.length
        ? (await import("./messages.ts")).messages(target, context)
        : { code: 1, message: "Usage: " + MESSAGES_USAGE };
    },
  },
  {
    name: "setup",
    description: "Install Matka's hooks and skills for your agents",
    usage: SETUP_USAGE,
    async execute(args, context) {
      const { parseSetup, setup } = await import("./local.ts");
      const options = parseSetup(args, true);
      return options
        ? setup(options, context)
        : { code: 1, message: "Usage: " + SETUP_USAGE };
    },
  },
  {
    name: "uninstall",
    description: "Remove Matka's hooks and skills",
    usage: UNINSTALL_USAGE,
    async execute(args, context) {
      const { parseSetup, uninstall } = await import("./local.ts");
      const options = parseSetup(args, false);
      return options
        ? uninstall(options, context)
        : { code: 1, message: "Usage: " + UNINSTALL_USAGE };
    },
  },
  {
    name: "doctor",
    description: "Check agents, hooks and the daemon",
    usage: "doctor",
    execute: noArgs("doctor", async (context) =>
      (await import("./local.ts")).doctor(context),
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
    return {
      code: 1,
      message: "Unknown command. Run matka-cli --help for usage.",
    };
  try {
    return await command.execute(rest, context);
  } catch {
    return {
      code: 1,
      message: context.signal.aborted ? "Cancelled." : "Command failed.",
    };
  }
}
