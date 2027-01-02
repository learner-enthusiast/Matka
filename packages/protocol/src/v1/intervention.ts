import { z } from "zod";
import type { SessionAgent } from "./local.ts";
import { toolCategorySchema } from "./tools.ts";

/**
 * Questions that an agent asked and a person may answer from elsewhere. Unlike
 * events, these carry text. They exist only for sessions whose owner turned on
 * remote answers. See docs/remote-answers.md.
 */
export const INTERVENTION_VERSION = 1;
export const MAX_INTERVENTION_BYTES = 64 * 1024;
export const MAX_ANSWER_LENGTH = 4_000;
export const MAX_MESSAGE_LENGTH = 8_000;
export const MAX_DETAIL_LENGTH = 4_000;
/** Open questions of one machine. */
export const MAX_OPEN_INTERVENTIONS = 32;
/** Sessions of one machine that take a message at any time, twice over. */
export const MAX_OPEN_PROMPTS = 256;

export const interventionKindSchema = z.enum([
  /** The agent wants to use a tool. */
  "permission",
  /** The agent asked the person something. */
  "question",
  /** The agent finished its turn and can take another message. */
  "reply",
  /**
   * Nothing was asked. The session's owner lets others send it a message at
   * any time, and this is the place for the next one.
   */
  "prompt",
]);
export type InterventionKind = z.infer<typeof interventionKindSchema>;

/**
 * Commands of an agent itself that can be run from elsewhere, each through a
 * typed call of that agent. Anything else that begins with a slash is text.
 */
export const nativeCommandIdSchema = z.enum(["compact", "review"]);
export type NativeCommandId = z.infer<typeof nativeCommandIdSchema>;

type RemoteSupport = Readonly<Record<InterventionKind, boolean>>;
/** Only for sessions that Matka hosts. See docs/remote-answers.md. */
const hosted: RemoteSupport = {
  ...{ permission: true, question: false, reply: false, prompt: true },
};
/** What the live lab proved for each agent. Everything else is refused. */
export const remoteSupport: Record<SessionAgent, RemoteSupport> = {
  claude_code: { permission: true, question: true, reply: false, prompt: true },
  codex: { permission: true, question: false, reply: true, prompt: true },
  ...{ grok: hosted, cursor: hosted, copilot: hosted },
  ...{ antigravity: hosted, gemini: hosted },
};
/**
 * Agents that can be answered from elsewhere only where Matka itself is what
 * they ask, because their own screen leaves no way in.
 */
export const answersWhenHosted = (agent: SessionAgent): boolean =>
  remoteSupport[agent] === hosted;

/** Its commands that the live lab ran in an open session of each agent. */
export const remoteCommands: Record<SessionAgent, readonly NativeCommandId[]> =
  {
    ...{ claude_code: [], codex: ["compact", "review"], grok: [] },
    ...{ cursor: [], copilot: [], antigravity: [], gemini: [] },
  };
/** After this long nobody expects a command to run any more. */
export const COMMAND_SECONDS = 60;

/** Text that shows what it is: no control or invisible formatting. */
const visible = (max: number) =>
  z
    .string()
    .min(1)
    .max(max)
    .regex(/^(?:[\n\t]|[^\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}])+$/u);

const optionSchema = z.strictObject({
  label: visible(200),
  description: visible(500).optional(),
});
export const agentQuestionSchema = z.strictObject({
  text: visible(1_000),
  header: visible(60).optional(),
  options: z.array(optionSchema).max(8),
  /** More than one option may be chosen. */
  multiple: z.boolean(),
});
export type AgentQuestion = z.infer<typeof agentQuestionSchema>;

export const permissionActionSchema = z.enum(["approve", "deny"]);
export const interventionRequestSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("permission"),
    category: toolCategorySchema,
    /** What would run or change, with recognized secrets hidden. */
    detail: visible(MAX_DETAIL_LENGTH).optional(),
    hidden: z.literal(true).optional(),
    subagent: z.literal(true).optional(),
    /** `approve` is absent when the person could not see what they approve. */
    allowed: z.array(permissionActionSchema).min(1).max(2),
  }),
  z.strictObject({
    kind: z.literal("question"),
    questions: z.array(agentQuestionSchema).min(1).max(4),
  }),
  z.strictObject({ kind: z.literal("reply") }),
  z.strictObject({
    kind: z.literal("prompt"),
    /** Its own commands that its owner also lets others run. */
    commands: z.array(nativeCommandIdSchema).min(1).max(8).optional(),
  }),
]);
export type InterventionRequest = z.infer<typeof interventionRequestSchema>;

/** What a person typed. Matka's own commands need the session's terminal. */
const typed = (max: number) =>
  z
    .string()
    .max(max)
    .regex(/^(?:[\n\t]|[^\p{Cc}\p{Cs}])+$/u)
    .refine((text) => text.trim() !== "");
const message = typed(MAX_MESSAGE_LENGTH).refine(
  (text) => !/^\s*[$/]matka\b/iu.test(text),
);
export const interventionDecisionSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("permission"),
    action: permissionActionSchema,
  }),
  z.strictObject({
    kind: z.literal("question"),
    /** One for each question, in the same order. */
    answers: z.array(typed(MAX_ANSWER_LENGTH)).min(1).max(4),
  }),
  z.strictObject({ kind: z.literal("reply"), text: message }),
  z.strictObject({ kind: z.literal("prompt"), text: message }),
  /** Uses the same place as a message, so it reaches the same live session. */
  z.strictObject({
    kind: z.literal("command"),
    command: nativeCommandIdSchema,
  }),
]);
export type InterventionDecision = z.infer<typeof interventionDecisionSchema>;

/** Whether an answer fits what was asked. */
export function fits(
  request: InterventionRequest,
  decision: InterventionDecision,
): boolean {
  if (request.kind === "permission")
    return (
      decision.kind === "permission" &&
      request.allowed.includes(decision.action)
    );
  if (request.kind === "question")
    return (
      decision.kind === "question" &&
      decision.answers.length === request.questions.length
    );
  if (decision.kind === "command")
    return (
      request.kind === "prompt" &&
      (request.commands?.includes(decision.command) ?? false)
    );
  return decision.kind === request.kind;
}

// Machine API

export const remoteRequestSchema = z.strictObject({
  v: z.literal(INTERVENTION_VERSION),
  enabled: z.boolean(),
});
export type RemoteRequest = z.infer<typeof remoteRequestSchema>;
export const remoteResponseSchema = z.object({ status: z.literal("updated") });

export const registerRequestSchema = z.strictObject({
  v: z.literal(INTERVENTION_VERSION),
  /** Chosen by the machine, so a repeated request changes nothing. */
  id: z.uuid(),
  runId: z.uuid(),
  request: interventionRequestSchema,
  /** A duration, because the two clocks can disagree. */
  ttlSeconds: z.int().min(5).max(3_600),
});
export type RegisterRequest = z.infer<typeof registerRequestSchema>;
export const registerResponseSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("registered"), expiresAt: z.iso.datetime() }),
  z.object({
    status: z.literal("refused"),
    /** `unknown_run`: its first event has not arrived yet. */
    reason: z.enum([
      ...["unknown_run", "run_closed", "disabled", "conflict", "limit"],
    ] as const),
  }),
]);
export type RegisterResponse = z.infer<typeof registerResponseSchema>;
export const registerHttpStatus = {
  registered: 200,
  refused: 409,
} as const satisfies Record<RegisterResponse["status"], number>;

export const cancelReasonSchema = z.enum([
  /** Someone answered in the agent itself. */
  "answered_locally",
  /** The agent went on, or its own prompt was interrupted. */
  "session_moved_on",
  "session_ended",
  /** A command needs an idle session, and nobody expects it to run later. */
  "busy",
  "sharing_ended",
  "remote_off",
  "daemon_stopped",
  /** The agent stopped waiting for Matka. */
  "receiver_gone",
  "timed_out",
  "access_revoked",
]);
export type CancelReason = z.infer<typeof cancelReasonSchema>;

/**
 * What became of a question on the machine. `received` and `handed_off` say
 * that an answer arrived and that the agent was given it, never that the agent
 * acted on it.
 */
export const reportRequestSchema = z.discriminatedUnion("outcome", [
  z.strictObject({
    v: z.literal(INTERVENTION_VERSION),
    id: z.uuid(),
    outcome: z.enum(["received", "handed_off", "uncertain"]),
  }),
  z.strictObject({
    v: z.literal(INTERVENTION_VERSION),
    id: z.uuid(),
    /** Nothing was given to the agent, and nothing will be. */
    outcome: z.literal("closed"),
    reason: cancelReasonSchema,
  }),
]);
export type ReportRequest = z.infer<typeof reportRequestSchema>;
export const reportResponseSchema = z.object({
  status: z.enum(["recorded", "unknown"]),
});
export type ReportResponse = z.infer<typeof reportResponseSchema>;

// Device socket

export const deviceFrameSchema = z.discriminatedUnion("type", [
  /** Sent on connecting. Afterwards the server answers for these again. */
  z.strictObject({
    v: z.literal(INTERVENTION_VERSION),
    type: z.literal("sync"),
    ids: z.array(z.uuid()).max(MAX_OPEN_INTERVENTIONS),
  }),
]);
export type DeviceFrame = z.infer<typeof deviceFrameSchema>;
export const serverFrameSchema = z.discriminatedUnion("type", [
  z.object({
    v: z.literal(INTERVENTION_VERSION),
    type: z.literal("ready"),
  }),
  z.object({
    v: z.literal(INTERVENTION_VERSION),
    type: z.literal("decision"),
    id: z.uuid(),
    runId: z.uuid(),
    /** Unique for each attempt. The question's ID removes duplicates. */
    deliveryId: z.uuid(),
    decision: interventionDecisionSchema,
  }),
  z.object({
    v: z.literal(INTERVENTION_VERSION),
    type: z.literal("closed"),
    id: z.uuid(),
    status: z.enum(["expired", "cancelled", "unknown"]),
  }),
]);
export type ServerFrame = z.infer<typeof serverFrameSchema>;
/** Reasons for the server to close a device socket. */
export const socketCloseCodes = {
  /** Access ended. Do not reconnect. */
  unauthorized: 4401,
  /** The same machine connected again. */
  replaced: 4409,
  invalid: 4400,
  tooSlow: 4408,
} as const;
