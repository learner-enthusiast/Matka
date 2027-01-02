import { remoteSupport } from "@matka/protocol";
import { z } from "zod";
import {
  blockPrompt,
  createNormalizer,
  hostedOnly,
  promptMeaning,
  read,
  renaming,
  shellLine,
  startMeaning,
  toolEvent,
  waitsForPermission,
  type Adapter,
  type Meaning,
  type Payload,
} from "./adapter.ts";
import { linesLike } from "./models.ts";

/**
 * A subagent reports under a session ID of its own, which nobody opened. It
 * is not another session, so nothing of it is kept.
 */
const ofMain =
  (toMeaning: (payload: Payload) => Meaning | undefined) =>
  (payload: Payload) =>
    payload["subagentType"] === undefined ? toMeaning(payload) : undefined;

export const grok: Adapter = {
  agent: "grok",
  name: "Grok Build",
  launch: {
    word: "grok",
    // Other programs have this name too.
    programs: [{ name: "grok", target: /\/(?:agent-host|grok)-[^/]*$/u }],
    ...{ firstWins: true, shellMark: "GROK_AGENT" },
    // Options for a level of effort belong to this command of its own.
    host: {
      args: (effort) => ["agent", ...effort, "stdio"],
      resumes: "all",
    },
    directory: { folder: ".grok", variable: "GROK_HOME" },
    resume: (sessionId) => ["--resume", sessionId],
    prompt: (text) => [` ${text}`],
    modes: { plan: ["--permission-mode", "plan"] },
    ...{ model: "--model", savesModel: true },
    effort: {
      args: (level) => ["--reasoning-effort", level],
      levels: ["none", "minimal", "low", "medium", "high", "xhigh", "max"],
    },
    models: {
      ...{ source: "account", args: ["models"] },
      read: linesLike(/^\s+[*-] (\S+)/u),
    },
    ...{ hooksInherit: true, endsReplaced: true, named: "at_start" },
    // Its dashboard and /new keep other sessions running in one process.
    oneAtATime: false,
  },
  hookFile: {
    // Grok reads every file there, so nothing of the person is touched.
    file: "hooks/matka.json",
    layout: { key: "hooks", events: "groups" },
    handler: (argv, timeout) => ({
      ...{ type: "command", command: shellLine(argv), timeout },
    }),
  },
  nextStep:
    "Grok Build: restart it, then type $matka start in a session, or run matka-cli track.",
  command: "$matka",
  verifiedVersion: "2.0.25",
  capabilities: {
    ...{ toolFailure: false, turnFailure: false, hostedTools: false },
    remote: remoteSupport.grok,
  },
  hooks: [
    ...["SessionStart", "UserPromptSubmit", "PreToolUse", "PostToolUse"],
    ...["PostToolUseFailure", "Notification", "Stop"],
  ]
    .map((event) => ({ event, timeoutSeconds: 5 }))
    .concat({ event: "SessionEnd", timeoutSeconds: 3 }),
  limitations: [
    "Hooks run only after you trust the folder.",
    "After $matka start, Grok asks what to do with the stopped prompt. Choose Discard. The command matka-cli track does the same without that question.",
    "What subagents do is not reported, nor that a command failed.",
    "Only sessions that Matka hosts can be answered from elsewhere. Start one with matka-cli run grok --answers.",
  ],
  ...hostedOnly,
  controlReply: blockPrompt,
  normalize: createNormalizer(
    "grok",
    {
      SessionStart: ofMain((payload) =>
        startMeaning(payload, { new: "startup", load: "resume" }),
      ),
      UserPromptSubmit: ofMain(promptMeaning),
      PreToolUse: ofMain((payload) => ({
        event: toolEvent("tool.started", payload),
      })),
      PostToolUse: ofMain((payload) => ({
        event: toolEvent("tool.finished", payload),
      })),
      PostToolUseFailure: ofMain((payload) => ({
        event: { ...toolEvent("tool.finished", payload), failed: true },
      })),
      Notification: ofMain((payload) =>
        payload["notificationType"] === "permission_prompt"
          ? waitsForPermission
          : undefined,
      ),
      // Quitting reports another one, sometimes after the end of the session.
      Stop: ofMain((payload) =>
        read(z.string(), payload["reason"]) === "end_turn"
          ? { event: { type: "turn.completed" } }
          : undefined,
      ),
      SessionEnd: ofMain(() => ({ event: { type: "session.ended" } })),
    },
    {
      translate: renaming({
        ...{ sessionId: "session_id", toolName: "tool_name" },
        toolUseId: "tool_use_id",
      }),
    },
  ),
};
