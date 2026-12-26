import {
  BATCH_VERSION,
  type BatchReply,
  type BatchRequest,
} from "@matka/protocol";
import type { LogStore, StoredBatch } from "./store.ts";

export const deliveryDefaults = {
  /** From the moment the connection took the batch. */
  acceptMs: 5_000,
  /** From the moment the server said that it has queued it. */
  persistMs: 30_000,
  baseMs: 1_000,
  maxMs: 60_000,
  /** For all streams together, one for each. */
  inFlight: 4,
} as const;
export type DeliveryOptions = {
  [K in keyof typeof deliveryDefaults]?: number;
};
/** From then on the person is told. It never stops trying. */
export const DELAYED_AFTER = 5;
/** No server may ask for more. Also catches a clock that was set back. */
const MAX_WAIT_MS = 3_600_000;
const STORAGE_MS = 60_000;

/** The one connection to the server. It checks messages before it passes them. */
export interface BatchLink {
  /** Whose connection it is. See `logAccount`. */
  readonly account: string;
  readonly open: boolean;
  /** Resolves with true once the message was written, and false if it was not. */
  send(message: BatchRequest): Promise<boolean>;
  listen(listener: {
    reply: (message: BatchReply) => void;
    /** It opened or closed. */
    change: () => void;
  }): () => void;
}

type Wait = {
  for: "writing" | "acceptance" | "persistence" | "status";
  until: number;
};

/**
 * Delivers stored batches. Every step is stored before it is taken, so it can
 * be killed at any time. One timer serves all deadlines, and none runs while
 * there is no connection or nothing to deliver.
 */
export class LogDelivery {
  private readonly waits = new Map<string, Wait>();
  private readonly options: Required<DeliveryOptions>;
  private readonly unlisten: () => void;
  private timer: NodeJS.Timeout | undefined;
  private scheduled = false;
  private stopped = false;
  private broken = false;
  private readonly deps: {
    store: LogStore;
    link: BatchLink;
    now?: () => number;
    /** Never jumps, unlike the clock on the wall. */
    monotonic?: () => number;
    random?: () => number;
    options?: DeliveryOptions;
  };

  constructor(deps: LogDelivery["deps"]) {
    this.deps = deps;
    this.options = { ...deliveryDefaults, ...deps.options };
    this.unlisten = deps.link.listen({
      reply: (message) => {
        this.guard(() => {
          this.reply(message);
        });
        this.wake();
      },
      change: () => {
        // Whatever was under way has to be asked about again.
        this.waits.clear();
        this.wake();
      },
    });
    this.wake();
  }

  /** Call when something was stored. Many calls lead to one step. */
  wake() {
    if (this.scheduled || this.stopped) return;
    this.scheduled = true;
    setImmediate(() => {
      this.scheduled = false;
      if (this.stopped) return;
      clearTimeout(this.timer);
      let wait = STORAGE_MS;
      this.guard(() => {
        wait = this.step();
      });
      if (Number.isFinite(wait))
        this.timer = setTimeout(
          () => {
            this.wake();
          },
          Math.max(1, wait),
        );
    });
  }
  stop() {
    this.stopped = true;
    clearTimeout(this.timer);
    this.unlisten();
  }
  /** False while its file cannot be used. */
  get working() {
    return !this.broken;
  }

  private guard(action: () => void) {
    try {
      action();
      this.broken = false;
    } catch {
      this.broken = true;
    }
  }
  private get clock() {
    return (this.deps.monotonic ?? (() => performance.now()))();
  }
  private get now() {
    return (this.deps.now ?? Date.now)();
  }

  /** Does everything that is due. Returns how long to rest. */
  private step(): number {
    const { store, link } = this.deps;
    store.expire();
    if (!link.open) return Infinity;
    store.keepOnly(link.account);
    let rest = Infinity;
    const again = store.form(this.options.inFlight - store.open().length);
    if (again !== undefined) rest = again - this.now;
    for (const batch of store.open())
      rest = Math.min(rest, this.advance(batch));
    return rest;
  }
  private advance(batch: StoredBatch): number {
    const wait = this.waits.get(batch.id);
    if (wait) {
      const left = wait.until - this.clock;
      if (left > 0) return left;
      this.waits.delete(batch.id);
      if (wait.for === "persistence") {
        // The server has it, so sending it again would only add to its load.
        this.deps.store.delayed(batch.id);
        this.ask(batch);
        return this.options.acceptMs;
      }
      return this.retry(batch, 0);
    }
    if (batch.state === "sent" || batch.state === "accepted") {
      this.ask(batch);
      return this.options.acceptMs;
    }
    if (batch.state === "retry_wait") {
      const left = batch.next_at - this.now;
      if (left > 0 && left <= MAX_WAIT_MS) return left;
    }
    this.deps.store.sent(batch.id);
    this.write(batch.id, this.deps.store.message(batch), "acceptance");
    return this.options.acceptMs;
  }

  /** The deadline begins once the connection has taken the message. */
  private write(
    id: string,
    message: BatchRequest,
    next: "acceptance" | "status",
  ) {
    const wait = (kind: Wait["for"]): Wait => ({
      ...{ for: kind, until: this.clock + this.options.acceptMs },
    });
    const writing = wait("writing");
    this.waits.set(id, writing);
    void this.deps.link.send(message).then(
      (written) => {
        // An answer or a closed connection may have been faster.
        if (this.waits.get(id) !== writing) return;
        if (written) this.waits.set(id, wait(next));
        else writing.until = this.clock;
        this.wake();
      },
      () => {
        writing.until = this.clock;
        this.wake();
      },
    );
  }
  private ask({ id, digest, shared, stream, last_seq: seq }: StoredBatch) {
    this.write(
      id,
      {
        ...{ type: "batch_status", v: BATCH_VERSION, id, digest },
        runId: shared,
        last: { kind: "terminal", streamId: stream, seq },
      },
      "status",
    );
  }
  private retry({ id, failures }: StoredBatch, atLeast: number): number {
    const { baseMs, maxMs } = this.options;
    const limit = Math.min(maxMs, baseMs * 2 ** Math.min(failures, 20));
    // Full jitter, so machines do not return together after an outage.
    const jitter = (this.deps.random ?? Math.random)() * limit;
    const delay = Math.ceil(Math.max(atLeast, jitter));
    this.deps.store.postpone(id, this.now + delay, true);
    return delay;
  }

  /** Late and repeated answers change nothing, and never undo progress. */
  private reply(message: BatchReply) {
    const { store } = this.deps;
    const batch = store.batch(message.id);
    if (batch?.digest !== message.digest) return;
    const { id, digest } = batch;
    if (message.type === "batch_persisted") {
      if (store.persisted(id, digest)) this.waits.delete(id);
      return;
    }
    if (batch.state === "quarantined") return;
    switch (message.type) {
      case "batch_accepted": {
        store.accepted(id, digest);
        const { persistMs } = this.options;
        const wait = Math.max(persistMs, message.retryAfterMs ?? 0);
        // Hearing it twice must not move the deadline again and again.
        if (this.waits.get(id)?.for !== "persistence")
          this.waits.set(id, {
            ...{ for: "persistence", until: this.clock + wait },
          });
        return;
      }
      case "batch_unknown":
        // Only an answer to a question means that it has to be sent again.
        if (this.waits.get(id)?.for !== "status") return;
        this.waits.delete(id);
        this.retry(batch, 0);
        return;
      case "batch_retry":
        this.waits.delete(id);
        this.retry(batch, message.retryAfterMs);
        return;
      case "batch_rejected":
        this.waits.delete(id);
        // Pairing again can solve this one, so nothing is given up.
        if (message.reason === "unauthorized")
          this.retry(batch, this.options.maxMs);
        else store.quarantine(id, digest, message.reason);
    }
  }
}
