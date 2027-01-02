import { remoteSupport } from "@matka/protocol";
import {
  createNormalizer,
  hostedOnly,
  promptMeaning,
  shellLine,
  startMeaning,
  toolEvent,
  waitsForPermission,
  type Adapter,
} from "./adapter.ts";

export const gemini: Adapter = {
  agent: "gemini",
  name: "Gemini CLI",
  launch: {
    ...{ word: "gemini", programs: [{ name: "gemini" }], firstWins: true },
    host: {
      ...{
        args: (effort) => [...effort, "--acp"],
        resumes: "all",
        ...{ titleIsCommand: true, needsAskTool: true },
      },
      untold: "Gemini does not say in which folder of the project.",
    },
    directory: {
      ...{ folder: ".gemini", variable: "GEMINI_CLI_HOME", movesHome: true },
    },
    resume: (sessionId) => ["--resume", sessionId],
    prompt: (text) => ["-i", ` ${text}`],
    modes: { plan: ["--approval-mode", "plan"] },
    model: "--model",
    // Asking it would leave an empty conversation, so these are its aliases.
    models: {
      source: "version",
      items: [
        { id: "auto", name: "Auto" },
        { id: "pro", name: "Pro" },
        { id: "flash", name: "Flash" },
        { id: "flash-lite", name: "Flash-Lite" },
      ],
    },
    shellMark: "GEMINI_CLI",
    ...{ hooksInherit: true, endsReplaced: true, named: "at_start" },
    // /resume changes to another session without a word to the hooks.
    oneAtATime: false,
  },
  hookFile: {
    file: "settings.json",
    layout: {
      ...{ key: "hooks", events: "groups" },
      // Older versions keep them here, and later ones still accept it.
      beside: ["enabled", "disabled", "notifications"],
    },
    handler: (argv, seconds) => ({
      ...{ type: "command", command: shellLine(argv), timeout: seconds * 1000 },
    }),
  },
  nextStep:
    "Gemini CLI: restart it, then type $matka start in a session, or run matka-cli track.",
  command: "$matka",
  verifiedVersion: "0.41.2",
  capabilities: {
    ...{ toolFailure: false, turnFailure: false, hostedTools: false },
    remote: remoteSupport.gemini,
  },
  hooks: [
    ...["SessionStart", "BeforeAgent", "BeforeTool", "AfterTool"],
    ...["Notification", "AfterAgent"],
  ]
    .map((event) => ({ event, timeoutSeconds: 5 }))
    .concat({ event: "SessionEnd", timeoutSeconds: 3 }),
  limitations: [
    "Failed tools and failed turns are not reported as such.",
    "Tools of subagents look like those of the session.",
    "Gemini does not say when you change to another session with /resume inside it. Use matka-cli resume instead.",
    "A permission that you refuse is not reported, so the session seems to wait until its next prompt.",
    "Only sessions that Matka hosts can be answered from elsewhere. Start one with matka-cli run gemini --answers.",
    "A hosted Gemini can ask questions only in a folder that you trusted in Gemini itself.",
  ],
  ...hostedOnly,
  controlReply: (reason) => JSON.stringify({ decision: "deny", reason }),
  normalize: createNormalizer(
    "gemini",
    {
      SessionStart: (payload) => startMeaning(payload),
      BeforeAgent: promptMeaning,
      BeforeTool: (payload) => ({ event: toolEvent("tool.started", payload) }),
      AfterTool: (payload) => ({ event: toolEvent("tool.finished", payload) }),
      Notification: (payload) =>
        payload["notification_type"] === "ToolPermission"
          ? waitsForPermission
          : undefined,
      AfterAgent: () => ({ event: { type: "turn.completed" } }),
      SessionEnd: () => ({ event: { type: "session.ended" } }),
    },
    {
      hooks: {
        ...{ BeforeAgent: "UserPromptSubmit", AfterAgent: "Stop" },
        ...{ BeforeTool: "PreToolUse", AfterTool: "PostToolUse" },
      },
    },
  ),
};
