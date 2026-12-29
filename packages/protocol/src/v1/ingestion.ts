import { z } from "zod";
import {
  sessionAgentSchema,
  agentSessionIdSchema,
  agentStatusSchema,
  hookNameSchema,
  sequenceSchema,
  startSourceSchema,
  subagentFinished,
  subagentIdSchema,
  subagentStarted,
} from "./local.ts";
import { toolCategorySchema } from "./tools.ts";

/**
 * What a paired machine sends about one session that its owner chose to share.
 * Authentication supplies the device and its owner, so neither has a field.
 */
export const INGEST_VERSION = 1;
export const MAX_BATCH_EVENTS = 100;
export const MAX_BATCH_BYTES = 256 * 1024;

// Milliseconds, as JavaScript and timestamptz both keep them. The range stops
// dates that PostgreSQL would refuse.
const time = z.iso
  .datetime({ precision: 3 })
  .refine((value) => value >= "2020" && value < "2100");

const tool = {
  category: toolCategorySchema,
  subagent: z.literal(true).optional(),
  by: subagentIdSchema.optional(),
};
export const runEventBodySchema = z.discriminatedUnion("type", [
  /** Always the first event. Carries the status at that moment. */
  z.strictObject({ type: z.literal("tracking.started") }),
  /**
   * The same conversation goes on in the same run. Matka saw nothing of it
   * between `since` and this event. Nothing else may follow the end of a run.
   */
  z.strictObject({
    type: z.literal("tracking.resumed"),
    since: time,
    /** Why it was not followed any more. */
    after: z.lazy(() => trackingEndReasonSchema),
  }),
  z.strictObject({
    type: z.literal("session.started"),
    source: startSourceSchema,
  }),
  z.strictObject({ type: z.literal("prompt.submitted") }),
  z.strictObject({ type: z.literal("tool.started"), ...tool }),
  z.strictObject({
    type: z.literal("tool.finished"),
    ...tool,
    /** Absence proves nothing for Codex, which does not report failures. */
    failed: z.literal(true).optional(),
    started: subagentIdSchema.optional(),
  }),
  z.strictObject({ type: z.literal("permission.requested"), ...tool }),
  z.strictObject({ type: z.literal("permission.answered") }),
  subagentStarted,
  subagentFinished,
  z.strictObject({ type: z.literal("turn.completed") }),
  z.strictObject({ type: z.literal("turn.failed") }),
  z.strictObject({ type: z.literal("turn.interrupted") }),
  z.strictObject({ type: z.literal("session.ended") }),
]);
export type RunEventBody = z.infer<typeof runEventBodySchema>;

export const runEventSchema = z
  .strictObject({
    id: z.uuid(),
    seq: sequenceSchema,
    occurredAt: time,
    /** The hook that reported it. Never set for Matka's own events. */
    hook: hookNameSchema.optional(),
    /** The session's status after this event, as the machine saw it. */
    status: agentStatusSchema,
    event: runEventBodySchema,
  })
  .refine(({ hook, event }) => !hook || !event.type.startsWith("tracking."))
  .refine(
    ({ status, event }) => status !== "ended" || event.type === "session.ended",
  );
export type RunEvent = z.infer<typeof runEventSchema>;

/**
 * One conversation that is shared. Resuming it or sharing it again goes on
 * with the same run, so it keeps its ID, its start and its history.
 */
export const sharedRunSchema = z.strictObject({
  id: z.uuid(),
  agent: sessionAgentSchema,
  /** The agent's own ID. Neither unique nor proof of anything. */
  agentSessionId: agentSessionIdSchema,
  startedAt: time,
});
export type SharedRun = z.infer<typeof sharedRunSchema>;

/** False for text that is not a sequence, because refinements see it too. */
const follows = (previous: string, next: string) =>
  /^\d{1,19}$/u.test(previous) &&
  /^\d{1,19}$/u.test(next) &&
  BigInt(previous) + 1n === BigInt(next);

/** One run per request. All of its events are committed, or none. */
export const ingestRequestSchema = z.strictObject({
  v: z.literal(INGEST_VERSION),
  run: sharedRunSchema,
  events: z
    .array(runEventSchema)
    .min(1)
    .max(MAX_BATCH_EVENTS)
    .refine(
      (events) =>
        new Set(events.map(({ id }) => id)).size === events.length &&
        events.every(({ seq, event }, index) => {
          const previous = events[index - 1];
          return (
            (!previous || follows(previous.seq, seq)) &&
            (seq === "1") === (event.type === "tracking.started")
          );
        }),
    ),
});
export type IngestRequest = z.infer<typeof ingestRequestSchema>;

export const ingestResponseSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("committed"),
    /** Everything up to here is stored. */
    committedSeq: sequenceSchema,
    accepted: z.int().nonnegative(),
    duplicates: z.int().nonnegative(),
  }),
  /** Earlier events are missing. Send again from `expectedSeq`. */
  z.object({ status: z.literal("gap"), expectedSeq: sequenceSchema }),
  /** Permanent. Sending the same events again cannot succeed. */
  z.object({
    status: z.literal("conflict"),
    /** Never says whether another machine owns the run. */
    reason: z.enum(["run_mismatch", "event_mismatch", "run_closed"]),
  }),
]);
export type IngestResponse = z.infer<typeof ingestResponseSchema>;
export const ingestHttpStatus = {
  committed: 200,
  gap: 409,
  conflict: 409,
} as const satisfies Record<IngestResponse["status"], number>;

export const trackingEndReasonSchema = z.enum([
  ...["session_ended", "resumed", "untracked", "unshared", "expired"],
  ...["daemon_stopped", "queue_full", "storage_failed"],
] as const);
export type TrackingEndReason = z.infer<typeof trackingEndReasonSchema>;

/**
 * Says that no more events will follow. It adds no event, so withdrawn events
 * leave no gap, and it does not claim that the agent's session ended.
 */
export const endRunRequestSchema = z.strictObject({
  v: z.literal(INGEST_VERSION),
  runId: z.uuid(),
  endedAt: time,
  reason: trackingEndReasonSchema,
});
export type EndRunRequest = z.infer<typeof endRunRequestSchema>;
export const endRunResponseSchema = z.object({
  /** `unknown` when this machine has no such run on the server. */
  status: z.enum(["ended", "unknown"]),
});
export type EndRunResponse = z.infer<typeof endRunResponseSchema>;

/**
 * Asks for the run of a conversation that this machine shared before but no
 * longer knows enough about. The server then expects nothing for that run but
 * `tracking.resumed`, so whatever is still under way for it comes too late.
 */
export const continueRunRequestSchema = z.strictObject({
  v: z.literal(INGEST_VERSION),
  agent: sessionAgentSchema,
  agentSessionId: agentSessionIdSchema,
  /** Chooses one of several. */
  runId: z.uuid().optional(),
});
export type ContinueRunRequest = z.infer<typeof continueRunRequestSchema>;
export const MAX_KNOWN_RUNS = 20;
export const continueRunResponseSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("none") }),
  z.object({
    status: z.literal("found"),
    runId: z.uuid(),
    startedAt: time,
    lastSeq: sequenceSchema,
    lastEventAt: time,
    endReason: trackingEndReasonSchema,
  }),
  /** Older versions began a new run each time. A person has to choose. */
  z.object({
    status: z.literal("several"),
    runs: z
      .array(z.object({ runId: z.uuid(), startedAt: time, lastEventAt: time }))
      .max(MAX_KNOWN_RUNS),
  }),
]);
export type ContinueRunResponse = z.infer<typeof continueRunResponseSchema>;
