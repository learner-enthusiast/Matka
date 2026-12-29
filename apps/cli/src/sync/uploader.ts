import { withoutSubagentDetails } from "@matka/core/tracking";
import { INGEST_VERSION, type SyncStatus } from "@matka/protocol";
import { ApiError, type Api } from "../auth/api.ts";
import type { Credentials } from "../auth/store.ts";
import { StorageError } from "../local/files.ts";
import { accountKey } from "./account.ts";
import type { Job, Outbox } from "./outbox.ts";

/** At most this often, so events that come together travel together. */
const MIN_INTERVAL_MS = 300;
const BACKOFF_MS = 1_000;
const MAX_BACKOFF_MS = 60_000;
/** How often to look whether a paused machine was paired again. */
const PAUSED_MS = 60_000;
/** Runs whose events may be under way at once. Each has one request only. */
const PARALLEL = 4;

export type UploaderDeps = {
  outbox: Outbox;
  credentials: () => Promise<Credentials | undefined>;
  api: (server: string) => Pick<Api, "ingest" | "endRun">;
  /** The connection that `api` uses. Without it, every try is worth making. */
  link?: {
    readonly open: boolean;
    readonly refused: boolean;
    readonly takesSubagents?: boolean;
  };
  now?: () => number;
  random?: () => number;
  minIntervalMs?: number;
};
type Problem = NonNullable<SyncStatus["problem"]>;

/**
 * Sends the outbox to the server. A run has one request under way at most, so
 * its events cannot overtake each other, and no run waits long for another. It
 * sleeps while there is nothing to send or no connection.
 */
export class Uploader {
  private readonly deps: UploaderDeps;
  private readonly now: () => number;
  private readonly loop: Promise<void>;
  private wakeUp: () => void = () => undefined;
  private woken = false;
  private stopped = false;
  private onRest: (() => void) | undefined;
  private readonly inFlight = new Map<
    string,
    { abort: AbortController; done: Promise<void> }
  >();
  private failures = 0;
  private retryAt = 0;
  private lastSentAt = 0;
  /** The account whose credential the server refused. */
  private refused: string | undefined;
  private problem: Problem | null = null;
  private server: string | null = null;

  constructor(deps: UploaderDeps) {
    this.deps = deps;
    this.now = deps.now ?? Date.now;
    this.loop = this.start();
  }

  /** Call after adding to the outbox. Does not shorten a retry delay. */
  wake() {
    this.woken = true;
    this.wakeUp();
  }

  /** Stops a request for a run whose owner withdrew consent. */
  cancel(runIds: readonly string[]) {
    for (const id of runIds) this.inFlight.get(id)?.abort.abort();
    this.wake();
  }
  cancelAll() {
    this.cancel([...this.inFlight.keys()]);
  }
  /** The connection opened or closed. A new one deserves a try at once. */
  linkChanged() {
    if (this.deps.link?.open) {
      this.failures = 0;
      this.retryAt = 0;
      this.refused = undefined;
    }
    this.wake();
  }

  /** Delivers what it can until the deadline. The rest stays stored. */
  async stop(flushMs: number) {
    if (flushMs > 0) {
      const rest = new Promise<void>((resolve) => (this.onRest = resolve));
      let timer: NodeJS.Timeout | undefined;
      const deadline = new Promise<void>((resolve) => {
        timer = setTimeout(resolve, flushMs);
      });
      this.wake();
      await Promise.race([rest, deadline]);
      clearTimeout(timer);
    }
    this.stopped = true;
    this.cancelAll();
    await this.loop;
    await Promise.all([...this.inFlight.values()].map(({ done }) => done));
  }

  status(): Pick<SyncStatus, "state" | "problem" | "server" | "retryAt"> {
    const { problem, server, retryAt } = this;
    const paused =
      problem === "unauthorized" ||
      problem === "credentials" ||
      problem === "storage";
    return {
      state: !problem ? "ready" : paused ? "paused" : "retrying",
      problem,
      server,
      retryAt:
        problem && !paused && retryAt > this.now()
          ? new Date(retryAt).toISOString()
          : null,
    };
  }

  private async start() {
    while (!this.stopped) {
      this.woken = false;
      let wait: number;
      try {
        wait = await this.step();
      } catch {
        // Only the outbox itself can fail here.
        this.problem = "storage";
        wait = PAUSED_MS;
      }
      if (wait > this.interval && !this.inFlight.size) this.onRest?.();
      if (wait > 0) await this.sleep(wait);
    }
  }
  private get interval() {
    return this.deps.minIntervalMs ?? MIN_INTERVAL_MS;
  }

  private async sleep(ms: number) {
    if (this.woken || this.stopped) return;
    let timer: NodeJS.Timeout | undefined;
    await new Promise<void>((resolve) => {
      this.wakeUp = resolve;
      if (Number.isFinite(ms)) timer = setTimeout(resolve, ms);
    });
    clearTimeout(timer);
  }

  /** Starts at most one request. Returns how long to rest. */
  private async step(): Promise<number> {
    const { outbox } = this.deps;
    outbox.expire();
    if (outbox.isEmpty()) {
      this.problem = null;
      return Infinity;
    }
    let account: Credentials | undefined;
    try {
      account = await this.deps.credentials();
    } catch (error) {
      if (!(error instanceof StorageError)) throw error;
      this.problem = "credentials";
      return PAUSED_MS;
    }
    // Checked before every request: nothing outlives its own pairing.
    const key = account && accountKey(account);
    outbox.keepOnly(key);
    if (!account || outbox.isEmpty()) {
      this.problem = null;
      return Infinity;
    }
    this.server = account.server;
    const ended = Date.parse(account.expiresAt) <= this.now();
    // With a connection, the server decided that already.
    if (this.refused === key || (ended && !this.deps.link)) {
      this.problem = "unauthorized";
      return PAUSED_MS;
    }
    const { link } = this.deps;
    if (link && !link.open) {
      // Whoever opens the connection wakes this up.
      this.problem = link.refused ? "unauthorized" : "unreachable";
      return Infinity;
    }
    if (this.inFlight.size >= PARALLEL) return Infinity;
    const now = this.now();
    const ready = Math.max(this.retryAt, this.lastSentAt + this.interval);
    if (ready > now) return ready - now;
    const job = outbox.next([...this.inFlight.keys()]);
    if (!job) {
      if (this.problem === "unreachable" && link) this.problem = null;
      const due = outbox.nextDue();
      return due === undefined ? Infinity : Math.max(1, due - now);
    }
    outbox.attempt(job.run.id);
    this.lastSentAt = now;
    const abort = new AbortController();
    const runId = job.run.id;
    const done = this.send(job, account, abort).finally(() => {
      this.inFlight.delete(runId);
      this.wake();
    });
    this.inFlight.set(runId, { abort, done });
    return 0;
  }

  /** Never throws, since nobody waits for it. */
  private async send(job: Job, account: Credentials, abort: AbortController) {
    try {
      await this.request(job, account, abort.signal);
      this.failures = 0;
      this.retryAt = 0;
      this.problem = null;
    } catch (error) {
      // Cancelled on purpose. The outbox already says what comes next.
      if (abort.signal.aborted) return;
      try {
        if (!(error instanceof ApiError)) throw error;
        this.fail(job, error, accountKey(account));
      } catch {
        // Only the outbox itself can fail here.
        this.problem = "storage";
        this.retryAt = this.now() + PAUSED_MS;
      }
    }
  }

  private async request(
    job: Job,
    { server, token }: Credentials,
    signal: AbortSignal,
  ) {
    const { outbox } = this.deps;
    const api = this.deps.api(server);
    if (job.kind === "end") {
      const { run, endedAt, reason } = job;
      const body = {
        v: INGEST_VERSION,
        runId: run.id,
        endedAt,
        reason,
      } as const;
      const { status } = await api.endRun(token, body, signal);
      outbox.ended(run.id, status === "ended");
      return;
    }
    const { run, events } = job;
    const sent = this.deps.link?.takesSubagents
      ? events
      : events.map((one) => ({
          ...one,
          event: withoutSubagentDetails(one.event),
        }));
    const body = { v: INGEST_VERSION, run, events: sent } as const;
    const result = await api.ingest(token, body, signal);
    if (result.status === "conflict") outbox.block(run.id, result.reason);
    // Always sent from the oldest unconfirmed event, so the server lost some.
    else if (result.status === "gap") outbox.block(run.id, "gap");
    else if (result.committedSeq !== events.at(-1)?.seq)
      throw new ApiError("unexpected");
    else outbox.acknowledge(events);
  }

  private fail(job: Job, error: ApiError, key: string) {
    const { failure, retryAfterMs = 0 } = error;
    if (error.rejected) {
      // Repeating the same request cannot help, but other runs may work.
      if (job.kind === "end") this.deps.outbox.ended(job.run.id, true);
      else this.deps.outbox.block(job.run.id, "rejected");
      return;
    }
    if (failure === "unauthorized") {
      this.refused = key;
      this.problem = "unauthorized";
      return;
    }
    this.problem = failure === "redirected" ? "unexpected" : failure;
    // Full jitter, so machines do not return together after an outage.
    const limit = Math.min(MAX_BACKOFF_MS, BACKOFF_MS * 2 ** this.failures);
    this.failures = Math.min(this.failures + 1, 20);
    const delay = (this.deps.random ?? Math.random)() * limit;
    this.retryAt = this.now() + Math.max(delay, retryAfterMs);
  }
}
