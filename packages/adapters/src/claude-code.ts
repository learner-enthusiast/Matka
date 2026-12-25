import { controlActionSchema, startSourceSchema } from "@matka/protocol";
import { z } from "zod";
import {
  blockPrompt,
  createNormalizer,
  read,
  toolEvent,
  type Adapter,
  type Payload,
} from "./adapter.ts";

/** Codex puts `turn_id` on its events. Claude Code uses `prompt_id`. */
const isClaude = (payload: Payload) => {
  read(z.undefined(), payload["turn_id"]);
};

export const claudeCode: Adapter = {
  agent: "claude_code",
  name: "Claude Code",
  command: "/matka",
  verifiedVersion: "2.1.358",
  capabilities: {
    toolFailure: true,
    turnFailure: true,
    hostedTools: true,
    remoteIntervention: false,
  },
  hooks: [
    ...(
      [
        ...["SessionStart", "UserPromptSubmit", "PreToolUse", "PostToolUse"],
        ...["PostToolUseFailure", "PermissionRequest", "SubagentStart"],
        ...["SubagentStop", "Stop", "StopFailure"],
      ] as const
    ).map((event) => ({ event, timeoutSeconds: 5 })),
    { event: "UserPromptExpansion", matcher: "matka", timeoutSeconds: 5 },
    { event: "Interrupt", timeoutSeconds: 3 },
    { event: "SessionEnd", timeoutSeconds: 3 },
  ],
  limitations: [
    "Hooks run in interactive sessions only after you trust the folder.",
    "Remote approvals and waking an idle session are disabled.",
  ],
  controlReply: blockPrompt,
  normalize: createNormalizer("claude_code", {
    SessionStart: (payload) => {
      isClaude(payload);
      const source = read(startSourceSchema, payload["source"]);
      return { event: { type: "session.started", source } };
    },
    UserPromptSubmit: (payload) => {
      isClaude(payload);
      // Fires before the command expands. A consumed command starts no turn,
      // and this text alone never proves that a person typed it.
      const command = /^\/matka(?:\s|$)/u.test(
        read(z.string(), payload["prompt"]),
      );
      return { event: command ? undefined : { type: "prompt.submitted" } };
    },
    UserPromptExpansion: (payload) => {
      isClaude(payload);
      // Only the personal skill installed by setup may control tracking.
      if (
        payload["expansion_type"] !== "slash_command" ||
        payload["command_name"] !== "matka" ||
        payload["command_source"] !== "userSettings"
      )
        return { event: undefined };
      const action = controlActionSchema.safeParse(payload["command_args"]);
      return { control: action.data };
    },
    PreToolUse: (payload) => ({ event: toolEvent("tool.started", payload) }),
    PostToolUse: (payload) => ({ event: toolEvent("tool.finished", payload) }),
    PostToolUseFailure: (payload) => ({
      event: { ...toolEvent("tool.finished", payload), failed: true },
    }),
    PermissionRequest: (payload) => ({
      event: toolEvent("permission.requested", payload),
    }),
    SubagentStart: () => ({ event: { type: "subagent.started" } }),
    SubagentStop: () => ({ event: { type: "subagent.finished" } }),
    Stop: (payload) => {
      isClaude(payload);
      return { event: { type: "turn.completed" } };
    },
    StopFailure: () => ({ event: { type: "turn.failed" } }),
    Interrupt: () => ({ event: { type: "turn.interrupted" } }),
    SessionEnd: () => ({ event: { type: "session.ended" } }),
  }),
};
