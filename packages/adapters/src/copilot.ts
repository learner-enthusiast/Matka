import { remoteSupport } from "@matka/protocol";
import {
  blockPrompt,
  createNormalizer,
  localOnly,
  promptMeaning,
  renaming,
  shellLine,
  startMeaning,
  toolEvent,
  waitsForPermission,
  type Adapter,
  type Meaning,
  type Payload,
} from "./adapter.ts";

/**
 * A subagent reports under a session ID of its own, which nobody opened. Its
 * start and end are reported by the session that it works for.
 */
const ofMain =
  (toMeaning: (payload: Payload) => Meaning | undefined) =>
  (payload: Payload) =>
    payload.agent_id === payload.session_id ? undefined : toMeaning(payload);

export const copilot: Adapter = {
  agent: "copilot",
  name: "Copilot CLI",
  launch: {
    ...{ word: "copilot", programs: [{ name: "copilot" }], firstWins: false },
    directory: { folder: ".copilot", variable: "COPILOT_HOME" },
    resume: (sessionId) => ["--resume", sessionId],
    shellMark: "COPILOT_AGENT_SESSION_ID",
    ...{ hooksInherit: true, endsReplaced: true, named: "first_prompt" },
    // /new leaves the session before it running, and /resume changes views.
    oneAtATime: false,
  },
  hookFile: {
    // Copilot reads every file there, so nothing of the person is touched.
    file: "hooks/matka.json",
    layout: { key: "hooks", events: "entries" },
    base: { version: 1 },
    // Copilot refuses every tool when a hook before it fails, which it would
    // if Matka or this Node were gone. So the shell always reports success.
    handler: (argv, timeoutSec) => ({
      ...{ type: "command", command: `${shellLine(argv)} || true`, timeoutSec },
    }),
  },
  nextStep:
    "Copilot CLI: restart it, then type $matka start in a session, or run matka track.",
  command: "$matka",
  verifiedVersion: "1.0.112",
  capabilities: {
    ...{ toolFailure: false, turnFailure: false, hostedTools: false },
    remote: remoteSupport.copilot,
  },
  // Not PermissionRequest: it also runs for what Copilot allows by itself.
  hooks: [
    ...["SessionStart", "UserPromptSubmit", "PreToolUse", "PostToolUse"],
    ...["PostToolUseFailure", "Notification", "SubagentStop", "Stop"],
  ]
    .map((event) => ({ event, timeoutSeconds: 5 }))
    .concat({ event: "SessionEnd", timeoutSeconds: 3 }),
  limitations: [
    "Copilot names a session to its hooks only with the first prompt.",
    "Sessions that you open with /new in a run of Matka are found, but not tracked by themselves.",
    "Which tools subagents use is not reported, nor that a command failed.",
    "A permission that you refuse with Esc is not reported, so the session seems to wait until its next prompt.",
    "Nothing can be answered or sent from the dashboard.",
  ],
  ...localOnly,
  controlReply: blockPrompt,
  normalize: createNormalizer(
    "copilot",
    {
      SessionStart: ofMain((payload) =>
        startMeaning(payload, { new: "startup" }),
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
        payload["notification_type"] === "permission_prompt"
          ? waitsForPermission
          : undefined,
      ),
      SubagentStop: ofMain(() => ({ event: { type: "subagent.finished" } })),
      Stop: ofMain(() => ({ event: { type: "turn.completed" } })),
      SessionEnd: ofMain(() => ({ event: { type: "session.ended" } })),
    },
    { translate: renaming({ sessionId: "session_id" }) },
  ),
};
