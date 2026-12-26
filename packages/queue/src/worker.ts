import type { BatchRejection } from "@matka/protocol";
import { Job, Queue, UnrecoverableError, Worker } from "bullmq";
import type { Redis } from "ioredis";
import { workerConnection } from "./connection.ts";
import {
  batchJobSchema,
  jobId,
  queueKinds,
  queueNames,
  rejectionText,
  type BatchJob,
  type QueueKind,
} from "./jobs.ts";
import { PendingBytes } from "./pending.ts";
import { queueDefaults } from "./producer.ts";

const MAX_BACKOFF_MS = 30_000;
const SWEEP_MS = 60_000;

export type Processed =
  | { status: "persisted" }
  | { status: "rejected"; reason: BatchRejection }
  /** Not yet possible. It is tried again. */
  | { status: "later" };
export type WorkerOptions = {
  url: string;
  prefix?: string;
  /** How many jobs of each queue run at once in this process. */
  concurrency: Record<QueueKind, number>;
  /** Throws when it does not know the outcome, such as in an outage. */
  process: (job: BatchJob) => Promise<Processed>;
  /** Runs after the outcome is certain. Its failure changes nothing. */
  finished?: (
    job: BatchJob,
    outcome: Exclude<Processed, { status: "later" }>,
  ) => Promise<void>;
  failed?: (job: BatchJob, error: unknown, attempt: number) => void;
  /** Tests shorten these. */
  stalledMs?: number;
  sweepMs?: number;
};

class NotYet extends Error {}

/**
 * Takes batches from the queues whenever it has capacity. The database decides
 * how fast that is, not the machines that send.
 */
export class BatchWorkers {
  private readonly redis: Redis;
  private readonly workers: Worker<BatchJob>[];
  private readonly queues: { queue: Queue<BatchJob>; pending: PendingBytes }[];
  private readonly timer: NodeJS.Timeout;
  private orphans = new Set<string>();

  constructor(options: WorkerOptions) {
    const { url, concurrency, prefix = queueDefaults.prefix } = options;
    this.redis = workerConnection(url);
    const connection = this.redis;
    this.queues = [];
    this.workers = queueKinds.map((kind) => {
      const pending = new PendingBytes(this.redis, prefix, kind);
      const queue = new Queue<BatchJob>(queueNames[kind], {
        ...{ connection, prefix },
      });
      queue.on("error", () => undefined);
      this.queues.push({ queue, pending });
      const worker = new Worker<BatchJob>(
        queueNames[kind],
        (job) => this.work(job, pending, options),
        {
          ...{ connection, prefix, concurrency: concurrency[kind] },
          ...(options.stalledMs === undefined
            ? {}
            : {
                lockDuration: options.stalledMs,
                stalledInterval: options.stalledMs,
              }),
          // A worker that was killed is not the job's fault.
          maxStalledCount: 5,
          settings: {
            backoffStrategy: (attempt) =>
              Math.ceil(
                Math.random() * Math.min(MAX_BACKOFF_MS, 250 * 2 ** attempt),
              ) + 50,
          },
        },
      );
      worker.on("error", () => undefined);
      return worker;
    });
    this.timer = setInterval(() => {
      void this.sweep().catch(() => undefined);
    }, options.sweepMs ?? SWEEP_MS);
    this.timer.unref();
  }

  private async work(
    job: Job<BatchJob>,
    pending: PendingBytes,
    { process, finished, failed }: WorkerOptions,
  ) {
    const parsed = batchJobSchema.safeParse(job.data);
    const { data } = parsed;
    // The name must fit too, or one device could write over another's batch.
    if (!data || job.id !== jobId(data.device.deviceId, data.id))
      throw new UnrecoverableError(rejectionText("invalid"));
    let outcome: Processed;
    try {
      outcome = await process(data);
    } catch (error) {
      failed?.(data, error, job.attemptsMade + 1);
      // Without the message, which could contain parts of the query.
      throw new NotYet("storage failed");
    }
    if (outcome.status === "later") throw new NotYet("not yet possible");
    // From here on the content is no longer needed in Redis.
    if (outcome.status === "rejected")
      await job.updateData({ ...data, body: "" });
    await pending.release(job.id);
    await finished?.(data, outcome).catch(() => undefined);
    if (outcome.status === "rejected")
      throw new UnrecoverableError(rejectionText(outcome.reason));
  }

  /** Gives back the space of jobs that disappeared between two steps. */
  private async sweep() {
    const orphans = new Set<string>();
    for (const { queue, pending } of this.queues)
      for (const id of await pending.ids()) {
        if (await queue.getJob(id)) continue;
        // One that is being added right now is missing only once.
        if (this.orphans.has(id)) await pending.release(id);
        else orphans.add(id);
      }
    this.orphans = orphans;
  }

  async ready() {
    await Promise.all(this.workers.map((worker) => worker.waitUntilReady()));
  }
  /** Lets running jobs finish. Everything else stays in the queue. */
  async close(force = false) {
    clearInterval(this.timer);
    await Promise.all(this.workers.map((worker) => worker.close(force)));
    await Promise.all(this.queues.map(({ queue }) => queue.close()));
    this.redis.disconnect();
  }
}
