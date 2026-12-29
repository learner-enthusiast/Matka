import { z } from "zod";
import { signalSchema } from "./dashboard.ts";
import { batchKindSchema, batchRejectionSchema, batchSchema } from "./batch.ts";

/** Between Matka's own processes, over PostgreSQL. It carries no content. */
export const BATCH_CHANNEL = "matka_batches";
export const batchNoticeSchema = z.strictObject({
  deviceId: z.uuid(),
  userId: z.uuid(),
  runId: z.uuid(),
  id: batchSchema.shape.id,
  digest: batchSchema.shape.digest,
  kind: batchKindSchema,
  /** Null when it was stored. */
  rejected: batchRejectionSchema.nullable(),
});
export type BatchNotice = z.infer<typeof batchNoticeSchema>;

/**
 * What a transaction changed, for the server processes that did not run it.
 * Sent with the commit. IDs only, so whoever hears it reads the rows itself.
 */
export const CHANGE_CHANNEL = "matka_changes";
/** So that a notice always fits into one notification. */
export const MAX_CHANGES = 30;
export const deviceNoticeSchema = z.discriminatedUnion("type", [
  /** An answer is ready, or a question closed. */
  z.strictObject({ type: z.literal("intervention"), id: z.uuid() }),
  /** A request to start, resume or stop an agent is ready, or was closed. */
  z.strictObject({ type: z.literal("launch"), id: z.uuid() }),
  /** The machine lost its access. */
  z.strictObject({ type: z.literal("revoked") }),
]);
export type DeviceNotice = z.infer<typeof deviceNoticeSchema>;
export const changeSchema = z.discriminatedUnion("to", [
  z.strictObject({
    to: z.literal("user"),
    userId: z.uuid(),
    signal: signalSchema,
  }),
  z.strictObject({
    to: z.literal("device"),
    deviceId: z.uuid(),
    notice: deviceNoticeSchema,
  }),
  /** Output of one run was stored, or deleted by its owner. */
  z.strictObject({
    to: z.literal("terminal"),
    sessionId: z.uuid(),
    what: z.enum(["stored", "deleted"]),
  }),
]);
export type Change = z.infer<typeof changeSchema>;
export const changeNoticeSchema = z.strictObject({
  /** The process that ran the transaction and already knows. */
  from: z.uuid(),
  changes: z.array(changeSchema).min(1).max(MAX_CHANGES),
});
export type ChangeNotice = z.infer<typeof changeNoticeSchema>;
