import { z } from "zod";
import { runEventBodySchema } from "./ingestion.ts";
import {
  cancelReasonSchema,
  interventionDecisionSchema,
  interventionRequestSchema,
  nativeCommandIdSchema,
} from "./intervention.ts";
import {
  agentStatusSchema,
  hookNameSchema,
  sequenceSchema,
  sessionAgentSchema,
} from "./local.ts";

/** What the signed-in dashboard reads and sends. */
export const SESSIONS_PATH = "/sessions";
/** Starts an agent on a machine. Shows a request with `?request=`. */
export const NEW_AGENT_PATH = "/sessions/new";
export const ACTIVITY_PATH = "/activity";
export const MAX_PAGE = 100;
/** Silence after which a session's state is called unknown. */
export const STALE_MS = 30 * 60_000;

/** Opaque. Only a cursor from the previous page is meaningful. */
const cursor = z
  .string()
  .regex(/^[A-Za-z0-9_-]{1,200}$/u)
  .optional();
const limit = z.int().min(1).max(MAX_PAGE).default(25);
const time = z.iso.datetime();

export const sessionStatusSchema = z.enum([
  ...["working", "waiting_for_input", "idle", "ended"],
] as const);

export const sessionListInputSchema = z.strictObject({
  cursor,
  limit,
  status: z.array(sessionStatusSchema).max(4).optional(),
  agent: sessionAgentSchema.optional(),
  deviceId: z.uuid().optional(),
  /** Only sessions that still send events. */
  tracking: z.enum(["active", "all"]).default("all"),
  /** Part of a machine's name, or of the agent's session ID. */
  search: z.string().trim().min(1).max(100).optional(),
});
export type SessionListInput = z.input<typeof sessionListInputSchema>;

export const machineSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  revoked: z.boolean(),
});
export const sessionSummarySchema = z.object({
  id: z.uuid(),
  agent: sessionAgentSchema,
  agentSessionId: z.string(),
  machine: machineSchema,
  /** Without it, answers and messages wait until the machine is back. */
  machineConnected: z.boolean(),
  status: sessionStatusSchema,
  /** `ended` means that nothing more arrives, not that the agent stopped. */
  tracking: z.enum(["active", "ended"]),
  /** Nothing was heard for a while, so the status may be outdated. */
  stale: z.boolean(),
  startedAt: time,
  lastEventAt: time,
  endedAt: time.nullable(),
  endReason: z.string().nullable(),
  /** Questions that block the agent. An offer to an idle session is none. */
  waiting: z.int().nonnegative(),
  /**
   * Answer this with a `prompt` to send the agent a message that it did not
   * ask for. Null when its owner did not allow that. Each takes one message.
   */
  promptInputId: z.uuid().nullable(),
  /** The agent's own commands that the same place takes instead. */
  commands: z.array(nativeCommandIdSchema),
  lastEvent: runEventBodySchema.nullable(),
});
export type SessionSummary = z.infer<typeof sessionSummarySchema>;
export const sessionPageSchema = z.object({
  items: z.array(sessionSummarySchema),
  nextCursor: z.string().nullable(),
});

export const sessionInputSchema = z.strictObject({ sessionId: z.uuid() });
export const eventListInputSchema = z.strictObject({
  sessionId: z.uuid(),
  cursor,
  limit,
});
export const timelineEventSchema = z.object({
  id: z.uuid(),
  seq: sequenceSchema,
  occurredAt: time,
  receivedAt: time,
  status: agentStatusSchema,
  source: z.union([hookNameSchema, z.literal("matka")]),
  /** Null when what was stored cannot be read. */
  event: runEventBodySchema.nullable(),
});
export type TimelineEvent = z.infer<typeof timelineEventSchema>;
/** What the agents of one or all machines did, newest first. */
export const activityInputSchema = z.strictObject({
  cursor,
  limit,
  deviceId: z.uuid().optional(),
});
export type ActivityInput = z.input<typeof activityInputSchema>;
export const activityEntrySchema = timelineEventSchema.extend({
  sessionId: z.uuid(),
  agent: sessionAgentSchema,
  agentSessionId: z.string(),
  machine: machineSchema,
});
export type ActivityEntry = z.infer<typeof activityEntrySchema>;
export const activityPageSchema = z.object({
  items: z.array(activityEntrySchema),
  nextCursor: z.string().nullable(),
});
/** Newest first, strictly by sequence. */
export const eventPageSchema = z.object({
  items: z.array(timelineEventSchema),
  nextCursor: z.string().nullable(),
});

export const interventionStateSchema = z.enum([
  /** Nobody has answered. */
  "waiting",
  /** Stored, but the machine has not been reached. */
  "submitted",
  /** Sent to the machine, which has not confirmed it. */
  "sent",
  /** The machine has it. */
  "received",
  /** The agent was given it. */
  "handed_off",
  /** It may or may not have reached the agent. It is not sent again. */
  "uncertain",
  /** It never reached the agent, and never will. */
  "not_delivered",
  "expired",
  "cancelled",
]);
export type InterventionState = z.infer<typeof interventionStateSchema>;
export const interventionViewSchema = z.object({
  id: z.uuid(),
  sessionId: z.uuid(),
  agent: sessionAgentSchema,
  agentSessionId: z.string(),
  machine: machineSchema,
  request: interventionRequestSchema,
  state: interventionStateSchema,
  /** A connected agent asked the person to decide. Only while it waits. */
  escalated: z.literal(true).optional(),
  /** Why it was cancelled or not delivered, if the machine said so. */
  reason: cancelReasonSchema.nullable(),
  decision: interventionDecisionSchema.nullable(),
  createdAt: time,
  expiresAt: time,
  answeredAt: time.nullable(),
  /** The server's clock, so a countdown does not depend on the browser's. */
  now: time,
});
export type InterventionView = z.infer<typeof interventionViewSchema>;

export const interventionListInputSchema = z.strictObject({
  cursor,
  limit,
  scope: z.enum(["open", "all"]).default("open"),
  sessionId: z.uuid().optional(),
});
export const interventionPageSchema = z.object({
  items: z.array(interventionViewSchema),
  nextCursor: z.string().nullable(),
});
export const interventionInputSchema = z.strictObject({ id: z.uuid() });
export const decideInputSchema = z.strictObject({
  id: z.uuid(),
  /** The session on the person's screen. A mismatch is refused. */
  sessionId: z.uuid(),
  decision: interventionDecisionSchema,
});
export type DecideInput = z.infer<typeof decideInputSchema>;
export const decideOutputSchema = z.object({
  /** `repeated`: this same answer was already stored. */
  status: z.enum([
    ...["recorded", "repeated", "already_answered", "expired"],
    ...["cancelled", "unavailable"],
  ] as const),
  intervention: interventionViewSchema,
});
export type DecideOutput = z.infer<typeof decideOutputSchema>;

export const auditListInputSchema = z.strictObject({ cursor, limit });
export const auditEntrySchema = z.object({
  id: z.uuid(),
  at: time,
  action: z.enum([
    ...["requested", "answered", "delivery_attempted", "received"],
    ...["handed_off", "cancelled", "expired", "rejected"],
    "delivery_uncertain",
  ] as const),
  actor: z.enum(["human", "device", "system", "rule", "supervisor"]),
  interventionId: z.uuid(),
  sessionId: z.uuid(),
  kind: z.enum(["permission", "question", "reply"]),
  agent: sessionAgentSchema,
  machine: machineSchema,
  /** For an answered permission. Text answers are not repeated here. */
  outcome: z.enum(["approve", "deny"]).nullable(),
  /** The agent's own command that somebody chose. */
  command: nativeCommandIdSchema.nullable(),
  reason: cancelReasonSchema.nullable(),
});
export type AuditEntry = z.infer<typeof auditEntrySchema>;
export const auditPageSchema = z.object({
  items: z.array(auditEntrySchema),
  nextCursor: z.string().nullable(),
});

/**
 * One line of the live stream. It says what to read again and carries no
 * content, so a late or lost signal can never show something outdated.
 */
export const signalSchema = z.discriminatedUnion("type", [
  /** Sent once listening. Read everything again after it. */
  z.object({ type: z.literal("ready") }),
  z.object({ type: z.literal("session"), sessionId: z.uuid() }),
  z.object({
    type: z.literal("intervention"),
    sessionId: z.uuid(),
    id: z.uuid(),
  }),
  z.object({ type: z.literal("devices") }),
  /** A request to start, resume or stop an agent went on. */
  z.object({ type: z.literal("launch"), id: z.uuid() }),
]);
export type Signal = z.infer<typeof signalSchema>;
