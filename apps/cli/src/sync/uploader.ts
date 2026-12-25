import { createHash } from "node:crypto";
import { INGEST_VERSION, type SyncStatus } from "@matka/protocol";
import { ApiError, type Api } from "../auth/api.ts";
import type { Credentials } from "../auth/store.ts";
import { StorageError } from "../local/files.ts";
import type { Job, Outbox } from "./outbox.ts";

/** At most this often, so events that come together travel together. */
const MIN_INTERVAL_MS = 300;
const BACKOFF_MS = 1_000;
const MAX_BACKOFF_MS = 5 * 60_000;
/** How often to look whether a paused machine was paired again. */
const PAUSED_MS = 60_000;

/** Changes with every pairing. Reveals nothing about the token. */
export const accountKey = ({ server, deviceId, token }: Credentials) =>
  createHash("sha256")
    .update(JSON.stringify(["matka-outbox", server, deviceId, token]))
    .digest("hex");

export type UploaderDeps = {
  outbox: Outbox;
  credentials: () => Promise<Credentials | undefined>;
  api: (server: string) => Pick<Api, "ingest" | "endRun">;
  now?: () => number;
  random?: () => number;
  minIntervalMs?: number;
};
type Problem = NonNullable<SyncStatus["problem"]>;

/**
 * Sends the outbox to the server, one request at a time for all sessions. It
 * sleeps while there is nothing to send and holds no connection open.
 */
export class Uploader {
  private readonly deps: UploaderDeps;
  private readonly now: () => number;
  private readonly loop: Promise<void>;
  private wakeUp: () => void = () => undefined;
  private woken = false;
  private stopped = false;
  private onRest: (() => void) | undefined;
  private inFlight: { runId: string; abort: AbortController } | undefined;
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
    if (this.inFlight && runIds.includes(this.inFlight.runId))
      this.inFlight.abort.abort();
    this.wake();
  }
  cancelAll() {
    this.inFlight?.abort.abort();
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
      if (wait > this.interval) this.onRest?.();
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

  /** Does at most one request. Returns how long to rest. */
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
    if (this.refused === key || Date.parse(account.expiresAt) <= this.now()) {
      this.problem = "unauthorized";
      return PAUSED_MS;
    }
    const now = this.now();
    const ready = Math.max(this.retryAt, this.lastSentAt + this.interval);
    if (ready > now) return ready - now;
    const job = outbox.next();
    if (!job) {
      const due = outbox.nextDue();
      return due === undefined ? Infinity : Math.max(1, due - now);
    }
    outbox.attempt(job.run.id);
    this.lastSentAt = now;
    await this.send(job, account);
    return 0;
  }

  private async send(job: Job, account: Credentials) {
    const abort = new AbortController();
    this.inFlight = { runId: job.run.id, abort };
    try {
      await this.request(job, account, abort.signal);
      this.failures = 0;
      this.retryAt = 0;
      this.problem = null;
    } catch (error) {
      // Cancelled on purpose. The outbox already says what comes next.
      if (abort.signal.aborted) return;
      if (!(error instanceof ApiError)) throw error;
      this.fail(job, error, accountKey(account));
    } finally {
      this.inFlight = undefined;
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
    const body = { v: INGEST_VERSION, run, events } as const;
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
