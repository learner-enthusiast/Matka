import {
  BATCH_VERSION,
  batchNoticeSchema,
  batchRequestSchema,
  type Batch,
  type BatchNotice,
  type BatchReply,
  type BatchStatus,
} from "@matka/protocol";
import type { BatchJob, Enqueued, JobState } from "@matka/queue";
import {
  batchDigest,
  readBatch,
  type BatchService,
  type DevicePrincipal,
} from "@matka/services/auth";

export const ingressDefaults = {
  /** Unanswered messages of one connection. A machine sends four at most. */
  inFlight: 8,
  /** For each machine, on average and at once. */
  bytesPerSecond: 512 * 1024,
  burstBytes: 4 * 1024 * 1024,
  busyMs: 5_000,
};
type Budget = { bytes: number; at: number };
type Send = (reply: BatchReply) => void;

/** Where accepted batches go. The queue of a worker, or the database itself. */
export interface BatchStore {
  enqueue(job: BatchJob): Promise<Enqueued | "persisted" | "not_yet">;
  state(
    deviceId: string,
    batch: { id: string; digest: string; kind: Batch["kind"] },
  ): Promise<JobState>;
}
/**
 * Stores batches at once, in this process. For a server without Redis, which
 * only development allows.
 */
export const directStore = (
  batches: Pick<BatchService, "store">,
): BatchStore => ({
  async enqueue({ device, ...batch }) {
    const result = await batches.store({ kind: "device", ...device }, batch);
    if (result.status === "persisted") return "persisted";
    return result.status === "later" ? "not_yet" : { rejected: result.reason };
  },
  // Nothing waits here, so PostgreSQL alone knows what became of it.
  state: () => Promise.resolve("unknown"),
});

/**
 * Takes batches from authenticated connections and passes them to the queue.
 * It knows nothing about sockets. It never holds a batch itself: either the
 * store has it, or the machine keeps it.
 */
export class BatchIngress {
  private readonly connections = new Map<string, Set<Send>>();
  private readonly budgets = new Map<string, Budget>();
  private readonly options: typeof ingressDefaults;
  private readonly deps: {
    producer: BatchStore;
    batches: Pick<BatchService, "admit" | "isStored">;
    options?: Partial<typeof ingressDefaults>;
    now?: () => number;
  };
  constructor(deps: BatchIngress["deps"]) {
    this.deps = deps;
    this.options = { ...ingressDefaults, ...deps.options };
  }

  /** `receive` resolves with false when the message makes no sense. */
  connect(principal: DevicePrincipal, send: Send) {
    const { deviceId } = principal;
    const set = this.connections.get(deviceId) ?? new Set<Send>();
    set.add(send);
    this.connections.set(deviceId, set);
    let open = true;
    let busy = 0;
    const answer: Send = (reply) => {
      if (open) send(reply);
    };
    return {
      receive: async (input: unknown): Promise<boolean> => {
        const { data: message } = batchRequestSchema.safeParse(input);
        if (!message) return false;
        if (busy >= this.options.inFlight) {
          answer(later(message, "too_many", this.options.busyMs));
          return true;
        }
        busy += 1;
        try {
          answer(
            message.type === "batch"
              ? await this.accept(principal, message)
              : await this.status(principal, message),
          );
        } catch {
          // The database, for example. The machine keeps what it has.
          answer(later(message, "unavailable", this.options.busyMs));
        } finally {
          busy -= 1;
        }
        return true;
      },
      close: () => {
        open = false;
        set.delete(send);
        if (!set.size && this.connections.get(deviceId) === set)
          this.connections.delete(deviceId);
      },
    };
  }

  /** From the worker, by way of PostgreSQL. Ignores anything unexpected. */
  notice(payload: string): BatchNotice | undefined {
    let json: unknown;
    try {
      json = JSON.parse(payload);
    } catch {
      return undefined;
    }
    const { data: notice } = batchNoticeSchema.safeParse(json);
    if (!notice) return undefined;
    const { id, digest, rejected } = notice;
    const head = { v: BATCH_VERSION, id, digest } as const;
    for (const send of this.connections.get(notice.deviceId) ?? [])
      send(
        rejected
          ? { ...head, type: "batch_rejected", reason: rejected }
          : { ...head, type: "batch_persisted" },
      );
    return notice;
  }

  private async accept(
    principal: DevicePrincipal,
    batch: Batch,
  ): Promise<BatchReply> {
    const { id, digest, kind, body } = batch;
    if (batchDigest(batch) !== digest) return refuse(batch, "digest_mismatch");
    const content = readBatch(batch);
    if (!content) return refuse(batch, "invalid");
    const wait = this.spend(principal.deviceId, Buffer.byteLength(body));
    if (wait) return later(batch, "rate_limited", wait);
    const problem = await this.deps.batches.admit(principal, content);
    if (problem?.status === "rejected") return refuse(batch, problem.reason);
    if (problem?.status === "later") return later(batch, problem.reason, 1_000);
    const { deviceId, credentialId, userId } = principal;
    const result = await this.deps.producer.enqueue({
      ...{ v: 1, device: { deviceId, credentialId, userId } },
      ...{ id, digest, kind, runId: content.runId, body },
    });
    if (result === "accepted") return accepted(batch);
    if (result === "persisted")
      return { v: BATCH_VERSION, type: "batch_persisted", id, digest };
    if (result === "not_yet") return later(batch, "unknown_run", 1_000);
    if (result === "conflict")
      // Perhaps a refused copy of this one is still in the queue. PostgreSQL
      // knows which of them it has.
      return (await this.isStored(principal, batch, content))
        ? { v: BATCH_VERSION, type: "batch_persisted", id, digest }
        : refuse(batch, "conflict");
    if (result === "full")
      return later(batch, "queue_full", this.options.busyMs);
    if (result === "unavailable")
      return later(batch, "unavailable", this.options.busyMs);
    return refuse(batch, result.rejected);
  }

  private isStored(
    principal: DevicePrincipal,
    { v, id, digest }: Batch,
    content: NonNullable<ReturnType<typeof readBatch>>,
  ): Promise<boolean> {
    // Events are not found by their content, so nothing is claimed for them.
    if (content.kind !== "terminal") return Promise.resolve(false);
    const { runId, stream, records } = content.body;
    return this.deps.batches.isStored(principal, {
      ...{ type: "batch_status", v, id, digest, runId },
      last: {
        ...{ kind: "terminal", streamId: stream.id },
        seq: records.at(-1)?.seq ?? 1,
      },
    });
  }

  /** PostgreSQL first, since its answer is the only final one. */
  private async status(
    principal: DevicePrincipal,
    message: BatchStatus,
  ): Promise<BatchReply> {
    const { id, digest, last } = message;
    if (await this.deps.batches.isStored(principal, message))
      return { v: BATCH_VERSION, type: "batch_persisted", id, digest };
    const state = await this.deps.producer.state(principal.deviceId, {
      ...{ id, digest, kind: last.kind },
    });
    if (state === "pending")
      return { ...accepted(message), retryAfterMs: this.options.busyMs };
    if (state === "unknown")
      // It may have been stored between the two questions.
      return {
        ...{ v: BATCH_VERSION, id, digest },
        type: (await this.deps.batches.isStored(principal, message))
          ? "batch_persisted"
          : "batch_unknown",
      };
    if (state === "conflict") return refuse(message, "conflict");
    if (state === "full" || state === "unavailable")
      return later(message, "unavailable", this.options.busyMs);
    return refuse(message, state.rejected);
  }

  /** Zero when the machine may send this much now, or how long to wait. */
  private spend(deviceId: string, bytes: number): number {
    const { bytesPerSecond, burstBytes } = this.options;
    const now = (this.deps.now ?? Date.now)();
    const before = this.budgets.get(deviceId) ?? { bytes: burstBytes, at: now };
    const available = Math.min(
      burstBytes,
      before.bytes + ((now - before.at) / 1_000) * bytesPerSecond,
    );
    const enough = available >= bytes;
    // Connecting again brings no new budget. Full ones need no memory.
    if (this.budgets.size > 10_000)
      for (const [id, { at }] of this.budgets)
        if (now - at > 60_000) this.budgets.delete(id);
    this.budgets.set(deviceId, {
      ...{ bytes: enough ? available - bytes : available, at: now },
    });
    return enough
      ? 0
      : Math.ceil(((bytes - available) / bytesPerSecond) * 1_000);
  }
}

type About = { id: string; digest: string };
const head = ({ id, digest }: About) =>
  ({ v: BATCH_VERSION, id, digest }) as const;
const accepted = (
  about: About,
): Extract<BatchReply, { type: "batch_accepted" }> => ({
  ...{ ...head(about), type: "batch_accepted" },
});
const refuse = (
  about: About,
  reason: Extract<BatchReply, { type: "batch_rejected" }>["reason"],
): BatchReply => ({ ...head(about), type: "batch_rejected", reason });
const later = (
  about: About,
  reason: Extract<BatchReply, { type: "batch_retry" }>["reason"],
  retryAfterMs: number,
): BatchReply => ({
  ...head(about),
  type: "batch_retry",
  reason,
  retryAfterMs,
});
