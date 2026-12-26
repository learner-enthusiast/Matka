import {
  batchKindSchema,
  batchRejectionSchema,
  batchSchema,
  MAX_BODY_BYTES,
  type BatchKind,
  type BatchRejection,
} from "@matka/protocol";
import { z } from "zod";

export const queueKinds = ["critical", "events", "terminal"] as const;
export type QueueKind = (typeof queueKinds)[number];
export const queueNames: Record<QueueKind, string> = {
  critical: "matka-critical",
  events: "matka-events",
  terminal: "matka-terminal",
};

export const batchJobSchema = z.strictObject({
  v: z.literal(1),
  /** From the connection that delivered it, never from the message. */
  device: z.strictObject({
    deviceId: z.uuid(),
    credentialId: z.uuid(),
    userId: z.uuid(),
  }),
  id: batchSchema.shape.id,
  digest: batchSchema.shape.digest,
  kind: batchKindSchema,
  runId: z.uuid(),
  /** Empty once the batch was refused for good. */
  body: z.string().max(MAX_BODY_BYTES),
});
export type BatchJob = z.infer<typeof batchJobSchema>;

/** Neither may contain a colon. Different devices can never collide. */
export const jobId = (deviceId: string, batchId: string) =>
  `${deviceId}_${batchId}`;

/** What people wait for overtakes everything else. */
const urgent =
  /"type":"(?:permission\.requested|session\.ended|turn\.failed)"/u;
export const queueFor = ({ kind, body }: { kind: BatchKind; body: string }) =>
  kind === "terminal" ? kind : urgent.test(body) ? "critical" : "events";
/** Where a batch of this kind may be. */
export const queuesOf = (kind: BatchKind): readonly QueueKind[] =>
  kind === "terminal" ? ["terminal"] : ["events", "critical"];

const REJECTED = "rejected:";
export const rejectionText = (reason: BatchRejection) => REJECTED + reason;
/** Undefined for any other failure, which another attempt may solve. */
export const rejectionOf = (text: string | undefined) =>
  text?.startsWith(REJECTED)
    ? batchRejectionSchema.safeParse(text.slice(REJECTED.length)).data
    : undefined;
