import {
  commandNoticeSchema,
  commandRefusalSchema,
  commandSubmissionSchema,
  type CommandNotice,
  type CommandRefusal,
  type CommandSubmission,
} from "@matka/protocol";
import { Queue, UnrecoverableError, Worker, type Job } from "bullmq";
import type { Redis } from "ioredis";
import { producerConnection, workerConnection } from "./connection.ts";
import { queueDefaults } from "./producer.ts";

/** Apart from the queues of batches, so no log can hold up an answer. */
export const commandQueueNames = {
  ingestion: "matka-command-ingestion",
  delivery: "matka-command-delivery",
} as const;
const MAX_WAITING = 10_000;
/** In this time a command is queued for delivery once at most. */
const REPEAT_SECONDS = 15;
const REFUSED = "refused:";

export type CommandQueueOptions = { url: string; prefix?: string };
export type SubmissionState =
  | "queued"
  /** Neither here nor refused. PostgreSQL knows whether it was stored. */
  | "unknown"
  | "conflict"
  | "full"
  | "unavailable"
  | { refused: CommandRefusal };

const refusalOf = (text: string | undefined) =>
  text?.startsWith(REFUSED)
    ? commandRefusalSchema.safeParse(text.slice(REFUSED.length)).data
    : undefined;

/** One name for one submission of one person or connection. */
const submissionId = ({ actor, id }: CommandSubmission) =>
  `${actor.kind === "human" ? actor.userId : actor.connectionId}_${id}`;

/** Puts commands into the queue. Being queued promises nothing yet. */
export class CommandProducer {
  private readonly redis: Redis;
  private readonly ingestion: Queue<CommandSubmission>;
  private readonly delivery: Queue<CommandNotice>;
  constructor({ url, prefix = queueDefaults.prefix }: CommandQueueOptions) {
    this.redis = producerConnection(url);
    const common = { connection: this.redis, prefix };
    this.ingestion = new Queue(commandQueueNames.ingestion, {
      ...common,
      defaultJobOptions: {
        ...{ attempts: 8, backoff: { type: "jitter" } },
        removeOnComplete: true,
        removeOnFail: { age: 24 * 3600, count: 1_000 },
      },
    });
    this.delivery = new Queue(commandQueueNames.delivery, {
      ...common,
      defaultJobOptions: {
        ...{ attempts: 3, backoff: { type: "jitter" } },
        removeOnComplete: { age: REPEAT_SECONDS },
        removeOnFail: { age: REPEAT_SECONDS },
      },
    });
    for (const queue of [this.ingestion, this.delivery])
      queue.on("error", () => undefined);
  }

  async submit(input: CommandSubmission): Promise<SubmissionState> {
    const submission = commandSubmissionSchema.parse(input);
    if (this.redis.status !== "ready") return "unavailable";
    try {
      if ((await this.ingestion.getWaitingCount()) >= MAX_WAITING)
        return "full";
      const jobId = submissionId(submission);
      await this.ingestion.add(submission.request.type, submission, { jobId });
      const found = await this.ingestion.getJob(jobId);
      // A worker was faster.
      if (!found) return "queued";
      if (JSON.stringify(found.data) !== JSON.stringify(submission))
        return "conflict";
      const refused = refusalOf(found.failedReason);
      if (refused) return { refused };
      if (await found.isFailed())
        await found.retry("failed", { resetAttemptsMade: true });
      return "queued";
    } catch {
      return "unavailable";
    }
  }

  /** False when Redis did not take it. The outbox still has it. */
  async deliver(notice: CommandNotice): Promise<boolean> {
    if (this.redis.status !== "ready") return false;
    try {
      // With the time, because finished jobs disappear only with the next one.
      const turn = Math.floor(Date.now() / (REPEAT_SECONDS * 1_000));
      const jobId = `${notice.commandId}_${String(turn)}`;
      await this.delivery.add("deliver", notice, { jobId });
      return true;
    } catch {
      return false;
    }
  }

  async counts() {
    const [ingestion, delivery] = await Promise.all(
      [this.ingestion, this.delivery].map((queue) =>
        queue.getJobCounts("waiting", "active", "delayed", "failed"),
      ),
    );
    return { ingestion, delivery };
  }

  async close() {
    if (this.redis.status === "ready")
      await Promise.all(
        [this.ingestion, this.delivery].map((queue) =>
          queue.close().catch(() => undefined),
        ),
      );
    this.redis.disconnect();
  }
}

export type CommandWorkerOptions = CommandQueueOptions & {
  concurrency: number;
  submit: (
    submission: CommandSubmission,
  ) => Promise<
    { status: "stored" } | { status: "refused"; reason: CommandRefusal }
  >;
  /** Passes it on once. It never waits for a machine that is not there. */
  deliver: (notice: CommandNotice) => Promise<void>;
  failed?: (error: unknown) => void;
  stalledMs?: number;
};

export class CommandWorkers {
  private readonly redis: Redis;
  private readonly workers: Worker[];
  constructor(options: CommandWorkerOptions) {
    const { url, prefix = queueDefaults.prefix, concurrency } = options;
    this.redis = workerConnection(url);
    const settings = {
      ...{ connection: this.redis, prefix, concurrency, maxStalledCount: 5 },
      ...(options.stalledMs === undefined
        ? {}
        : {
            lockDuration: options.stalledMs,
            stalledInterval: options.stalledMs,
          }),
      settings: {
        backoffStrategy: (attempt: number) =>
          Math.ceil(Math.random() * Math.min(30_000, 250 * 2 ** attempt)) + 50,
      },
    };
    const guarded = async <T>(action: () => Promise<T>) => {
      try {
        return await action();
      } catch (error) {
        options.failed?.(error);
        // Without the message, which could contain parts of the query.
        throw new Error("command failed");
      }
    };
    this.workers = [
      new Worker(
        commandQueueNames.ingestion,
        async (job: Job<unknown>) => {
          const { data } = commandSubmissionSchema.safeParse(job.data);
          if (!data || job.id !== submissionId(data))
            throw new UnrecoverableError(REFUSED + "invalid");
          const result = await guarded(() => options.submit(data));
          if (result.status === "refused")
            throw new UnrecoverableError(REFUSED + result.reason);
        },
        settings,
      ),
      new Worker(
        commandQueueNames.delivery,
        async (job: Job<unknown>) => {
          const { data } = commandNoticeSchema.safeParse(job.data);
          if (!data) throw new UnrecoverableError("invalid");
          await guarded(() => options.deliver(data));
        },
        settings,
      ),
    ];
    for (const worker of this.workers) worker.on("error", () => undefined);
  }
  async ready() {
    await Promise.all(this.workers.map((worker) => worker.waitUntilReady()));
  }
  async close(force = false) {
    await Promise.all(this.workers.map((worker) => worker.close(force)));
    this.redis.disconnect();
  }
}
