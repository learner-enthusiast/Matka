import { z } from "zod";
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
