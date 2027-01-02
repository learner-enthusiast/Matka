import { remoteSupport } from "@matka/protocol";
import { z } from "zod";
import {
  createNormalizer,
  hostedOnly,
  promptMeaning,
  read,
  shellLine,
  toolEvent,
  type Adapter,
  type Meaning,
  type Payload,
} from "./adapter.ts";
import { byLevel, linesLike } from "./models.ts";

/** Agents that Cursor runs elsewhere are not sessions of this terminal. */
const inTerminal = (meaning: Meaning) => (payload: Payload) =>
  payload["is_background_agent"] === true ? undefined : meaning;

export const cursor: Adapter = {
  agent: "cursor",
  name: "Cursor CLI",
  launch: {
    word: "cursor",
    // Grok Build can take over both names, and is another program.
    programs: ["cursor-agent", "agent"].map((name) => ({
      ...{ name, target: /\/cursor-agent$/u },
    })),
    ...{ firstWins: false, shellMark: "CURSOR_AGENT" },
    // Its own variables move conversations, but never the hooks.
    host: {
      args: (effort) => [...effort, "acp"],
      resumes: "hosted",
      needsAskTool: true,
    },
    directory: { folder: ".cursor" },
    resume: (sessionId) => ["--resume", sessionId],
    prompt: (text) => [` ${text}`],
    silentPrompt: true,
    modes: { plan: ["--plan"] },
    ...{ model: "--model", savesModel: true },
    models: {
      // Also those that it then refuses, because the plan lacks them.
      ...{ source: "version", args: ["models"] },
      read: byLevel(
        linesLike(/^(\S+) - (.+?)(?: \((?:current|default)[^)]*\))?$/u),
      ),
    },
    ...{ hooksInherit: true, endsReplaced: true, named: "at_start" },
    ...{ oneAtATime: false, resumesSilently: true, unmarkedSubagents: true },
    asksSilently: { tool: "Shell" },
    // The desktop app runs the hooks of the same file.
    hookMark: "CURSOR_INVOKED_AS",
  },
  hookFile: {
    file: "hooks.json",
    layout: { key: "hooks", events: "entries" },
    base: { version: 1 },
    handler: (argv, timeout) => ({ command: shellLine(argv), timeout }),
  },
  nextStep:
    "Cursor CLI: restart it, then type $matka start in a session, or run matka-cli track.",
  command: "$matka",
  verifiedVersion: "2026.12.15",
  capabilities: {
    ...{ toolFailure: true, turnFailure: true, hostedTools: false },
    remote: remoteSupport.cursor,
  },
  hooks: [
    ...["sessionStart", "beforeSubmitPrompt", "preToolUse", "postToolUse"],
    ...["postToolUseFailure", "stop"],
  ]
    .map((event) => ({ event, timeoutSeconds: 5 }))
    .concat({ event: "sessionEnd", timeoutSeconds: 3 }),
  limitations: [
    "Hooks run only after you trust the folder.",
    "Cursor does not show what Matka answers to $matka start. Look at matka-cli sessions.",
    "Cursor does not say when it asks whether a command may run. Matka notices after about three seconds that the command does not start.",
    "When Cursor asks about a web page or an MCP tool, the session looks as if it was working.",
    "A resumed session is known only once you send it a prompt.",
    "Sessions of the Cursor desktop app and what subagents do are not reported.",
    "With --print, Cursor reports its tools and its end, but no prompts and no turns.",
    "Only sessions that Matka hosts can be answered from elsewhere. Start one with matka-cli run cursor --answers.",
  ],
  ...hostedOnly,
  controlReply: (message) =>
    JSON.stringify({ continue: false, user_message: message }),
  normalize: createNormalizer(
    "cursor",
    {
      // Only a new conversation has one.
      sessionStart: inTerminal({
        event: { type: "session.started", source: "startup" },
      }),
      beforeSubmitPrompt: promptMeaning,
      preToolUse: (payload) => ({
        event: toolEvent("tool.started", payload),
      }),
      postToolUse: (payload) => ({
        event: toolEvent("tool.finished", payload),
      }),
      postToolUseFailure: (payload) => ({
        event: { ...toolEvent("tool.finished", payload), failed: true },
      }),
      stop: (payload) => {
        const types = {
          completed: "turn.completed",
          aborted: "turn.interrupted",
          error: "turn.failed",
        } as const;
        const status = z.enum(["completed", "aborted", "error"]);
        return { event: { type: types[read(status, payload["status"])] } };
      },
      sessionEnd: inTerminal({ event: { type: "session.ended" } }),
    },
    {
      hooks: {
        ...{ sessionStart: "SessionStart", sessionEnd: "SessionEnd" },
        ...{ beforeSubmitPrompt: "UserPromptSubmit", stop: "Stop" },
        ...{ preToolUse: "PreToolUse", postToolUse: "PostToolUse" },
        postToolUseFailure: "PostToolUseFailure",
      },
    },
  ),
};
