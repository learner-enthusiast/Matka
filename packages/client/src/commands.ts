import {
  remoteCommands,
  type NativeCommandId,
  type SessionAgent,
  type SessionSummary,
} from "@matka/protocol";
import { agentNames } from "./words.ts";

/** What `/model` and `/effort` change. */
export type Setting = "model" | "effort";
/**
 * Commands of the agents themselves, as their makers document them. Only those
 * with an `id` can be run from elsewhere, through a typed call that the live
 * lab proved in an open session. The others are listed so that a person learns
 * why not, and where to use them. See docs/native-commands.md.
 */
export type AgentCommand = {
  /** Without the slash. */
  name: string;
  aliases?: readonly string[];
  /** What it takes in the terminal. */
  args?: string;
  description: string;
  id?: NativeCommandId;
  /** What the person agrees to when it runs from here. */
  confirm?: string;
  /**
   * `side`: its own dialog, or an answer that only the terminal shows.
   * `setting`: Matka's own, the same for every agent. The machine says it in
   * the agent's words, with a new start of the same conversation.
   */
  kind?: "side" | "setting";
};
export type CommandCatalog = {
  /** Where its maker describes them. */
  source: string | null;
  /** When Matka last compared the list with that page. */
  checked: string;
  commands: readonly AgentCommand[];
};

const side = (name: string, ...aliases: string[]): AgentCommand => ({
  ...{ name, kind: "side", args: "[question]" },
  ...(aliases.length ? { aliases } : {}),
  description: "Ask something on the side, without adding to the conversation",
});
const about = {
  clear: "Start a new conversation in this terminal",
  compact: "Replace the conversation so far with a summary",
  context: "Show how full the context window is",
  fork: "Go on in a copy of the conversation",
  permissions: "Change what it may do without asking",
  plan: "Plan before changing anything",
  resume: "Switch to an earlier conversation",
  rewind: "Go back to an earlier point",
  usage: "Show usage and limits",
} as const;
const one = (
  name: keyof typeof about,
  more: Partial<AgentCommand> = {},
): AgentCommand => ({ name, description: about[name], ...more });
const checked = "2026-12-29";

const settings: readonly (AgentCommand & { name: Setting })[] = [
  {
    ...{ name: "model", kind: "setting", args: "[name]" },
    description: "Choose the model",
  },
  {
    ...{ name: "effort", kind: "setting", args: "[level]" },
    description: "Choose how hard the model thinks",
  },
];
const own: Record<SessionAgent, CommandCatalog> = {
  claude_code: {
    ...{ source: "https://code.claude.com/docs/en/commands", checked },
    commands: [
      side("btw"),
      one("clear"),
      one("compact", { args: "[instructions]" }),
      one("context"),
      one("permissions"),
      one("resume"),
      { name: "review", description: "Review code changes" },
      one("rewind", { aliases: ["checkpoint", "undo"] }),
      one("usage", { aliases: ["cost"] }),
    ],
  },
  codex: {
    source: "https://learn.chatgpt.com/docs/developer-commands",
    checked,
    commands: [
      one("compact", {
        id: "compact",
        confirm:
          "Codex replaces the conversation so far with a summary. This cannot be undone.",
      }),
      {
        ...{ name: "review", id: "review" },
        description: "Review the changes that are not committed",
        confirm:
          "Codex reads the changes that are not committed and writes a review into this conversation. It uses the model.",
      },
      side("side", "btw"),
      one("clear"),
      { name: "diff", description: "Show the changes in the project" },
      one("fork"),
      one("permissions"),
      one("resume"),
      { name: "status", description: "Show its settings and token usage" },
    ],
  },
  grok: {
    source: "https://docs.grok.com/build/modes-and-commands",
    checked,
    commands: [
      side("btw"),
      one("clear", { name: "new", aliases: ["clear"] }),
      one("compact", { args: "[context]" }),
      one("context"),
      one("fork"),
      one("plan", { args: "[description]" }),
      one("resume"),
      one("rewind"),
      one("usage"),
    ],
  },
  // Its maker's page about them leads to another product now.
  cursor: { source: null, checked, commands: [] },
  copilot: {
    source:
      "https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-command-reference",
    checked,
    commands: [
      side("ask", "btw"),
      one("clear", { aliases: ["new", "reset"] }),
      one("compact", { args: "[instructions]" }),
      one("context"),
      one("fork", { aliases: ["branch"] }),
      one("plan", { args: "[prompt]" }),
      one("resume", { aliases: ["continue"] }),
      { name: "review", description: "Review code changes" },
      one("rewind", { aliases: ["undo"] }),
      one("usage"),
    ],
  },
  antigravity: {
    source: "https://antigravity.google/docs/cli/reference",
    checked,
    commands: [
      side("btw"),
      one("clear", { aliases: ["new"] }),
      one("compact", { args: "[message]" }),
      one("context"),
      one("fork"),
      one("permissions"),
      one("resume"),
      one("rewind"),
      one("usage"),
    ],
  },
  gemini: {
    source: "https://geminicli.com/docs/reference/commands",
    checked,
    commands: [
      one("clear"),
      one("compact", { name: "compress" }),
      one("permissions"),
      one("plan"),
      one("resume"),
      one("rewind"),
      { name: "stats", description: "Show usage and statistics" },
    ],
  },
};

const withSettings = (agent: SessionAgent): CommandCatalog => ({
  ...own[agent],
  commands: [...settings, ...own[agent].commands],
});
export const agentCommands: Record<SessionAgent, CommandCatalog> = {
  claude_code: withSettings("claude_code"),
  codex: withSettings("codex"),
  grok: withSettings("grok"),
  cursor: withSettings("cursor"),
  copilot: withSettings("copilot"),
  antigravity: withSettings("antigravity"),
  gemini: withSettings("gemini"),
};

/** `/model opus` or `/effort high`, with nothing after it to choose there. */
export function readSetting(
  text: string,
): { setting: Setting; value: string } | undefined {
  const [, name, value = ""] =
    /^\s*\/(model|effort)(?:\s+(\S.*?))?\s*$/isu.exec(text) ?? [];
  const found = settings.find((one) => one.name === name?.toLowerCase());
  return found && { setting: found.name, value };
}
export const settingOf = ({ name }: AgentCommand): Setting | undefined =>
  settings.find((one) => one.name === name)?.name;

/** The word after a slash that starts the text, or undefined for prose. */
export function slashWord(text: string): string | undefined {
  return /^\s*\/([^\s/]*)/u.exec(text)?.[1]?.toLowerCase();
}
/** Those that fit what was typed. The ones that begin with it come first. */
export function findCommands(
  agent: SessionAgent,
  word: string,
): readonly AgentCommand[] {
  const rank = ({ name, aliases = [], description }: AgentCommand) =>
    [name, ...aliases].some((each) => each.startsWith(word))
      ? 0
      : description.toLowerCase().includes(word)
        ? 1
        : 2;
  return agentCommands[agent].commands
    .map((command) => ({ command, rank: rank(command) }))
    .filter((each) => each.rank < 2)
    .sort((a, b) => a.rank - b.rank)
    .map(({ command }) => command);
}

/** Why it cannot be run from here now, or nothing. */
export function commandProblem(
  { id, kind, name }: AgentCommand,
  session: Pick<
    SessionSummary,
    "agent" | "commands" | "machineConnected" | "status"
  >,
): string {
  const { agent } = session;
  const called = agentNames[agent];
  if (kind === "side")
    return `Only in the terminal. ${called} shows the answer there and offers no way to ask from outside. Matka does not imitate it.`;
  if (kind === "setting") {
    if (name === "effort" && agent === "gemini")
      return `${called} has no levels of effort.`;
    return session.machineConnected ? "" : "The machine is not connected.";
  }
  if (!id || !remoteCommands[agent].includes(id))
    return `Only in the terminal. Matka knows no checked way to run it in an open ${called} session.`;
  if (!session.commands.includes(id))
    return "Not allowed for this session. To allow it, run “matka-cli remote <session> --prompts --commands” on its machine.";
  if (!session.machineConnected) return "The machine is not connected.";
  if (!["idle", "interrupted", "failed"].includes(session.status))
    return `${called} is working. /${name} needs an idle session.`;
  return "";
}
/** What to do with text that looks like a command but is sent as a message. */
export const literalNote = (agent: SessionAgent) =>
  `As a message, ${agentNames[agent]} gets this as plain text. It runs no command.`;
