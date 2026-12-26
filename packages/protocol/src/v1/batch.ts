import { z } from "zod";

/**
 * How a paired machine hands over stored batches on its one connection.
 * Accepted means queued. Only persisted means that PostgreSQL has committed
 * the batch, and only then may the machine delete its copy.
 */
export const BATCH_VERSION = 1;
/** Of the body, in bytes. */
export const MAX_BODY_BYTES = 256 * 1024;

export const batchKindSchema = z.enum(["events", "terminal"]);
export type BatchKind = z.infer<typeof batchKindSchema>;

const encoder = new TextEncoder();
const identity = {
  v: z.literal(BATCH_VERSION),
  /** Chosen once by the machine. Every retry repeats it. */
  id: z.uuid(),
  /** SHA-256 of the kind, a newline and the body, in hexadecimal. */
  digest: z.string().regex(/^[a-f0-9]{64}$/u),
};
export const batchSchema = z.strictObject({
  ...identity,
  type: z.literal("batch"),
  kind: batchKindSchema,
  /** JSON as text, so that a retry repeats every byte. */
  body: z
    .string()
    .min(2)
    .max(MAX_BODY_BYTES)
    .refine((body) => encoder.encode(body).length <= MAX_BODY_BYTES),
});
export type Batch = z.infer<typeof batchSchema>;
/** What the digest covers. */
export const digestInput = ({ kind, body }: Pick<Batch, "kind" | "body">) =>
  `${kind}\n${body}`;

/** Names what the batch ended with, which the database can look up. */
export const batchStatusSchema = z.strictObject({
  ...identity,
  type: z.literal("batch_status"),
  runId: z.uuid(),
  last: z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("events"), eventId: z.uuid() }),
    z.strictObject({
      kind: z.literal("terminal"),
      streamId: z.uuid(),
      seq: z.int().positive(),
    }),
  ]),
});
export type BatchStatus = z.infer<typeof batchStatusSchema>;
export const batchRequestSchema = z.discriminatedUnion("type", [
  batchSchema,
  batchStatusSchema,
]);
export type BatchRequest = z.infer<typeof batchRequestSchema>;

const wait = z.int().min(0).max(3_600_000);
export const batchRetryReasonSchema = z.enum([
  ...["queue_full", "unavailable", "rate_limited", "too_many", "unknown_run"],
] as const);
/** Sending the same batch again cannot succeed. */
export const batchRejectionSchema = z.enum([
  ...["invalid", "digest_mismatch", "conflict", "gap", "run_closed"],
  ...["not_allowed", "unauthorized"],
] as const);
export type BatchRejection = z.infer<typeof batchRejectionSchema>;
export const batchReplySchema = z.discriminatedUnion("type", [
  z.strictObject({
    ...identity,
    type: z.literal("batch_accepted"),
    /** Ask again no sooner than this. */
    retryAfterMs: wait.optional(),
  }),
  z.strictObject({ ...identity, type: z.literal("batch_persisted") }),
  /** Neither queued nor stored. Send it again. */
  z.strictObject({ ...identity, type: z.literal("batch_unknown") }),
  z.strictObject({
    ...identity,
    type: z.literal("batch_retry"),
    reason: batchRetryReasonSchema,
    retryAfterMs: wait,
  }),
  z.strictObject({
    ...identity,
    type: z.literal("batch_rejected"),
    reason: batchRejectionSchema,
  }),
]);
export type BatchReply = z.infer<typeof batchReplySchema>;
