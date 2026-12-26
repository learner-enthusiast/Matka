import type { BatchKind, BatchRejection } from "@matka/protocol";
import { Queue } from "bullmq";
import type { Redis } from "ioredis";
import { producerConnection } from "./connection.ts";
import {
  jobId,
  queueFor,
  queueKinds,
  queueNames,
  queuesOf,
  rejectionOf,
  type BatchJob,
  type QueueKind,
} from "./jobs.ts";
import { PendingBytes } from "./pending.ts";

const MIB = 1024 * 1024;
export const queueDefaults = {
  prefix: "matka",
  /** Redis holds no more than this for each queue. */
  pendingBytes: { critical: 32 * MIB, events: 64 * MIB, terminal: 128 * MIB },
  attempts: 8,
};
export type QueueOptions = {
  url: string;
  prefix?: string;
  pendingBytes?: Partial<Record<QueueKind, number>>;
  attempts?: number;
};

export type Enqueued =
  | "accepted"
  /** The same ID with other content. */
  | "conflict"
  | "full"
  /** Redis cannot be used. The machine keeps the batch. */
  | "unavailable"
  | { rejected: BatchRejection };
export type JobState = "pending" | "unknown" | Exclude<Enqueued, "accepted">;

/** Puts batches into the queue and tells what became of them. */
export class BatchProducer {
  private readonly redis: Redis;
  private readonly queues: Record<QueueKind, Queue<BatchJob>>;
  private readonly pending: Record<QueueKind, PendingBytes>;
  private readonly limits: Record<QueueKind, number>;

  constructor(options: QueueOptions) {
    const { prefix, attempts } = { ...queueDefaults, ...options };
    this.redis = producerConnection(options.url);
    this.limits = { ...queueDefaults.pendingBytes, ...options.pendingBytes };
    const each = <T>(make: (kind: QueueKind) => T): Record<QueueKind, T> => ({
      critical: make("critical"),
      events: make("events"),
      terminal: make("terminal"),
    });
    this.pending = each((kind) => new PendingBytes(this.redis, prefix, kind));
    this.queues = each((kind) => {
      const queue = new Queue<BatchJob>(queueNames[kind], {
        ...{ connection: this.redis, prefix },
        defaultJobOptions: {
          attempts,
          backoff: { type: "jitter" },
          // PostgreSQL has the receipt.
          removeOnComplete: true,
          // For looking into it, and so that a refusal is remembered.
          removeOnFail: { age: 24 * 3600, count: 1_000 },
        },
      });
      queue.on("error", () => undefined);
      return queue;
    });
  }

  /** `accepted` means that Redis has it, not that it is stored for good. */
  async enqueue(job: BatchJob): Promise<Enqueued> {
    const kind = queueFor(job);
    const id = jobId(job.device.deviceId, job.id);
    const queue = this.queues[kind];
    const pending = this.pending[kind];
    // The queue would wait for the first connection without an end.
    if (this.redis.status !== "ready") return "unavailable";
    try {
      const size = Buffer.byteLength(job.body);
      const space = await pending.reserve(id, size, this.limits[kind]);
      if (space === "full") return "full";
      // For an answer that leaves nothing of this batch in the queue.
      const refuse = async (answer: Enqueued) => {
        if (space === "reserved") await pending.release(id);
        return answer;
      };
      await queue.add(job.kind, job, { jobId: id });
      // An ID that exists already is not added again, whatever it contains.
      const found = await queue.getJob(id);
      if (!found) return "accepted";
      if (found.data.digest !== job.digest) return await refuse("conflict");
      if (!(await found.isFailed())) return "accepted";
      const reason = rejectionOf(found.failedReason);
      if (reason) return await refuse({ rejected: reason });
      // It gave up during an outage. The machine asks for another try.
      await found.retry("failed", { resetAttemptsMade: true });
      return "accepted";
    } catch {
      return "unavailable";
    }
  }

  /** For a machine that waits for its confirmation. */
  async state(
    deviceId: string,
    batch: { id: string; digest: string; kind: BatchKind },
  ): Promise<JobState> {
    if (this.redis.status !== "ready") return "unavailable";
    try {
      for (const kind of queuesOf(batch.kind)) {
        const job = await this.queues[kind].getJob(jobId(deviceId, batch.id));
        if (!job) continue;
        if (job.data.digest !== batch.digest) return "conflict";
        if (!(await job.isFailed())) return "pending";
        const reason = rejectionOf(job.failedReason);
        // Sending it again starts another try.
        return reason ? { rejected: reason } : "unknown";
      }
      return "unknown";
    } catch {
      return "unavailable";
    }
  }

  /** Numbers only, for monitoring. */
  async counts(): Promise<Record<string, Record<string, number>>> {
    return Object.fromEntries(
      await Promise.all(
        queueKinds.map(async (kind) => {
          const [jobs, bytes] = await Promise.all([
            this.queues[kind].getJobCounts(
              "waiting",
              "active",
              "delayed",
              "failed",
            ),
            this.pending[kind].total(),
          ]);
          return [kind, { ...jobs, bytes }] as const;
        }),
      ),
    );
  }

  async close() {
    // Closing a queue that was never connected would wait for that.
    if (this.redis.status !== "ready") {
      this.redis.disconnect();
      return;
    }
    await Promise.all(
      queueKinds.map((kind) =>
        this.queues[kind].close().catch(() => undefined),
      ),
    );
    this.redis.disconnect();
  }
}
