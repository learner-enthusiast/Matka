import {
  controlActionSchema,
  remoteSupport,
  startSourceSchema,
  type LifecycleEvent,
} from "@matka/protocol";
import { z } from "zod";
import {
  blockPrompt,
  createNormalizer,
  read,
  toolEvent,
  type Adapter,
  type Payload,
} from "./adapter.ts";
import { createDescriber } from "./intervention.ts";

/** Turn events always carry `turn_id`, which Claude Code never sends. */
const inTurn = (toEvent: (payload: Payload) => LifecycleEvent) => {
  return (payload: Payload) => {
    read(z.string().min(1), payload["turn_id"]);
    return { event: toEvent(payload) };
  };
};

export const codex: Adapter = {
  agent: "codex",
  name: "Codex",
  command: "$matka",
  verifiedVersion: "0.180.0",
  capabilities: {
    toolFailure: false,
    turnFailure: false,
    hostedTools: false,
    remote: remoteSupport.codex,
  },
  hooks: [
    ...(
      [
        ...["SessionStart", "UserPromptSubmit", "PreToolUse", "PostToolUse"],
        ...["SubagentStart", "SubagentStop", "Stop"],
      ] as const
    ).map((event) => ({ event, timeoutSeconds: 5 })),
    // Codex holds back its own prompt until this hook ends, so the wait is
    // short. Without remote answers it ends at once.
    { event: "PermissionRequest", timeoutSeconds: 130 },
    // Codex allows at most three seconds for these two.
    { event: "Interrupt", timeoutSeconds: 3 },
    { event: "SessionEnd", timeoutSeconds: 3 },
  ],
  limitations: [
    "Hooks run only after you review them with /hooks in Codex.",
    "Failed tools and failed turns are not reported, nor are hosted tools such as web search.",
    "Any program running as you can submit the exact $matka command.",
    "With remote answers on, Codex shows its own permission prompt only after two minutes without an answer.",
    "A session can be sent a message from the dashboard only while Codex runs it in its shared local server, which is the default.",
  ],
  waitMs: 120_000,
  describe: createDescriber({ questions: false }),
  // Codex takes them through its shared local server.
  passOn: () => undefined,
  controlReply: blockPrompt,
  normalize: createNormalizer("codex", {
    SessionStart: (payload) => ({
      event: {
        type: "session.started",
        source: read(startSourceSchema, payload["source"]),
      },
    }),
    UserPromptSubmit: (payload) => {
      read(z.string().min(1), payload["turn_id"]);
      const prompt = read(z.string(), payload["prompt"]);
      // The entire prompt has to be the command. Anything around it, such as
      // a quotation or pasted text, makes it an ordinary prompt.
      const word = /^\$matka (\S+)\s*$/u.exec(prompt)?.[1];
      const action = controlActionSchema.safeParse(word);
      return action.success
        ? { control: action.data }
        : { event: { type: "prompt.submitted" } };
    },
    PreToolUse: inTurn((payload) => toolEvent("tool.started", payload)),
    PostToolUse: inTurn((payload) => toolEvent("tool.finished", payload)),
    PermissionRequest: inTurn((payload) =>
      toolEvent("permission.requested", payload),
    ),
    SubagentStart: inTurn(() => ({ type: "subagent.started" })),
    SubagentStop: inTurn(() => ({ type: "subagent.finished" })),
    Stop: inTurn(() => ({ type: "turn.completed" })),
    Interrupt: inTurn(() => ({ type: "turn.interrupted" })),
    SessionEnd: () => ({ event: { type: "session.ended" } }),
  }),
};
