import { join } from "node:path";
import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import {
  MAX_BATCH_EVENTS,
  runEventSchema,
  sharedRunSchema,
  trackingEndReasonSchema,
  type RunEvent,
  type SharedRun,
  type TrackingEndReason,
} from "@matka/protocol";
import { z } from "zod";
import { openDatabase, transaction } from "./database.ts";

export const outboxLimits = {
  /** For all runs together. An event is well below 1 KiB. */
  events: 10_000,
  /** What was not delivered by then is deleted, and its run ends. */
  retentionMs: 7 * 24 * 3_600_000,
  /** A cancelled request may still be running on the server. */
  recheckMs: 15_000,
} as const;

/** Why a run can never be delivered. */
export const blockReasonSchema = z.enum([
  ...["run_mismatch", "event_mismatch", "run_closed", "gap", "rejected"],
] as const);
export type BlockReason = z.infer<typeof blockReasonSchema>;

export type Job =
  | { kind: "events"; run: SharedRun; events: RunEvent[] }
  | {
      kind: "end";
      run: SharedRun;
      endedAt: string;
      reason: TrackingEndReason;
    };
export type RunSummary = {
  runId: string;
  state: "active" | "closing" | "blocked";
  queued: number;
};
type NewEvent = Omit<RunEvent, "seq">;

const SCHEMA_VERSION = 1;
const SCHEMA = `
  CREATE TABLE runs (
    n INTEGER PRIMARY KEY AUTOINCREMENT,
    id TEXT NOT NULL UNIQUE,
    -- The local tracking run that this shares.
    tracked TEXT NOT NULL,
    -- Server, device and credential that the owner agreed to. Not a secret.
    account TEXT NOT NULL,
    agent TEXT NOT NULL,
    session TEXT NOT NULL,
    started_at TEXT NOT NULL,
    state TEXT NOT NULL CHECK (state IN ('active', 'closing', 'blocked')),
    -- The last sequence given out. Text, because it can exceed 2^53.
    last_seq TEXT NOT NULL,
    last_at TEXT NOT NULL,
    reason TEXT,
    -- When it stopped being active, in epoch milliseconds.
    closed_at INTEGER,
    attempted INTEGER NOT NULL DEFAULT 0,
    not_before INTEGER NOT NULL DEFAULT 0,
    turn INTEGER NOT NULL DEFAULT 0
  ) STRICT;
  CREATE UNIQUE INDEX runs_active ON runs (tracked) WHERE state = 'active';
  CREATE TABLE events (
    n INTEGER PRIMARY KEY AUTOINCREMENT,
    run TEXT NOT NULL REFERENCES runs (id) ON DELETE CASCADE,
    id TEXT NOT NULL UNIQUE,
    body TEXT NOT NULL,
    queued_at INTEGER NOT NULL
  ) STRICT;
  CREATE INDEX events_run ON events (run, n);
  CREATE TABLE facts (name TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
`;

const runRow = z.object({
  id: z.string(),
  agent: z.string(),
  session: z.string(),
  started_at: z.string(),
  state: z.enum(["active", "closing", "blocked"]),
  last_seq: z.string().regex(/^\d+$/u),
  last_at: z.string(),
  reason: z.string().nullable(),
  attempted: z.number(),
  not_before: z.number(),
});

export const outboxPath = (home: string) => join(home, "outbox.db");

/**
 * Events that their owner agreed to share and that the server has not yet
 * confirmed. Every change is one durable transaction. A run's sequence has no
 * holes: when an event cannot be stored, the run ends.
 */
export class Outbox {
  private readonly db: DatabaseSync;
  private readonly now: () => number;

  /** Throws a StorageError with a message that is safe to display. */
  constructor(path: string, now: () => number = Date.now) {
    this.now = now;
    this.db = openDatabase(
      path,
      { version: SCHEMA_VERSION, sql: SCHEMA },
      `${path} could not be opened. Nothing can be shared until it is deleted or repaired.`,
    );
  }

  close() {
    this.db.close();
  }

  private write<T>(action: () => T): T {
    return transaction(this.db, action);
  }
  private run(sql: string, ...values: SQLInputValue[]) {
    return Number(this.db.prepare(sql).run(...values).changes);
  }
  private count(sql: string, ...values: SQLInputValue[]) {
    const row = this.db.prepare(sql).get(...values);
    return z.object({ n: z.number() }).parse(row).n;
  }
  /** Also removes deleted rows from the write-ahead log. */
  private scrub() {
    this.db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
  }

  /** Starts sharing a tracking run from this moment, without its past. */
  start(options: {
    run: SharedRun;
    tracked: string;
    account: string;
    first: NewEvent;
  }) {
    const { tracked, account, first } = options;
    // Refused here, because an invalid row would stop all delivery later.
    const run = sharedRunSchema.parse(options.run);
    this.write(() => {
      // A new start replaces what was reported about an earlier failure.
      this.run(
        "DELETE FROM runs WHERE tracked = ? AND state='blocked'",
        tracked,
      );
      this.run(
        "INSERT INTO runs (id, tracked, account, agent, session, started_at, state, last_seq, last_at) VALUES (?, ?, ?, ?, ?, ?, 'active', '0', ?)",
        ...[run.id, tracked, account, run.agent, run.agentSessionId],
        ...[run.startedAt, first.occurredAt],
      );
      this.push(run.id, "0", first);
    });
  }

  private push(runId: string, lastSeq: string, event: NewEvent) {
    const seq = String(BigInt(lastSeq) + 1n);
    const body = JSON.stringify(runEventSchema.parse({ ...event, seq }));
    this.run(
      "INSERT INTO events (run, id, body, queued_at) VALUES (?, ?, ?, ?)",
      ...[runId, event.id, body, this.now()],
    );
    this.run(
      "UPDATE runs SET last_seq = ?, last_at = ? WHERE id = ?",
      ...[seq, event.occurredAt, runId],
    );
  }

  /** Gives the event its sequence and stores it, if its run is shared. */
  append(tracked: string, event: NewEvent): "stored" | "ignored" | "full" {
    return this.write(() => {
      const row = this.db
        .prepare("SELECT * FROM runs WHERE tracked = ? AND state = 'active'")
        .get(tracked);
      if (!row) return "ignored";
      const run = runRow.parse(row);
      if (this.count("SELECT count(*) n FROM events WHERE id = ?", event.id))
        return "ignored";
      if (this.count("SELECT count(*) n FROM events") >= outboxLimits.events) {
        this.markClosing("id = ?", "queue_full", run.id);
        return "full";
      }
      this.push(run.id, run.last_seq, event);
      return "stored";
    });
  }

  private markClosing(
    where: string,
    reason: TrackingEndReason,
    ...values: SQLInputValue[]
  ) {
    return this.run(
      `UPDATE runs SET state = 'closing', reason = ?, closed_at = ?, not_before = 0 WHERE ${where}`,
      ...[reason, this.now(), ...values],
    );
  }

  /** Accepts no more events, but still delivers those already stored. */
  finish(tracked: string, reason: TrackingEndReason): boolean {
    return (
      this.markClosing("tracked = ? AND state = 'active'", reason, tracked) > 0
    );
  }
  /** After a restart nobody can vouch for what happened in between. */
  finishAll(reason: TrackingEndReason) {
    this.markClosing("state = 'active'", reason);
  }

  /** Withdraws consent: deletes what was not sent. Returns affected runs. */
  discard(tracked: string, reason: TrackingEndReason): string[] {
    const ids = this.write(() => {
      const found = z.array(z.object({ id: z.string() })).parse(
        this.db
          .prepare(
            // A closed run without events only waits to tell the server.
            "SELECT id FROM runs WHERE tracked = ? AND (state <> 'closing' OR EXISTS (SELECT 1 FROM events WHERE run = runs.id))",
          )
          .all(tracked),
      );
      for (const { id } of found) this.drop(id, reason);
      return found.map(({ id }) => id);
    });
    if (ids.length) this.scrub();
    return ids;
  }
  private drop(id: string, reason: TrackingEndReason) {
    this.run("DELETE FROM events WHERE run = ?", id);
    // The server has never heard of a run that was not attempted.
    this.run("DELETE FROM runs WHERE id = ? AND attempted = 0", id);
    this.markClosing("id = ?", reason, id);
  }

  /** Forgets everything at once, for logout. Returns the number of runs. */
  clear(): number {
    return this.keepOnly(undefined);
  }
  /** Deletes what was meant for any other server, account or credential. */
  keepOnly(account: string | undefined): number {
    const runs = this.write(() => {
      const removed = this.run(
        "DELETE FROM runs WHERE account IS NOT ?",
        account ?? null,
      );
      if (removed) this.run("DELETE FROM facts");
      return removed;
    });
    if (runs) this.scrub();
    return runs;
  }

  /** Ends runs whose events waited too long, and forgets finished reports. */
  expire() {
    const limit = this.now() - outboxLimits.retentionMs;
    const old = z
      .array(z.object({ run: z.string() }))
      .parse(
        this.db
          .prepare("SELECT DISTINCT run FROM events WHERE queued_at < ?")
          .all(limit),
      );
    const removed = this.write(() => {
      for (const { run } of old) this.drop(run, "expired");
      return this.run("DELETE FROM runs WHERE closed_at < ?", limit);
    });
    if (old.length || removed) this.scrub();
  }

  isEmpty(): boolean {
    return this.count("SELECT count(*) n FROM runs") === 0;
  }

  /** The next request, taking turns between runs. `except` are under way. */
  next(except: readonly string[] = []): Job | undefined {
    const found = this.db
      .prepare(
        "SELECT * FROM runs WHERE state <> 'blocked' AND not_before <= ? AND (state = 'closing' OR EXISTS (SELECT 1 FROM events WHERE run = runs.id)) AND id NOT IN (SELECT value FROM json_each(?)) ORDER BY turn, n LIMIT 1",
      )
      .get(this.now(), JSON.stringify(except));
    if (!found) return undefined;
    const row = runRow.parse(found);
    const run = sharedRunSchema.parse({
      id: row.id,
      agent: row.agent,
      agentSessionId: row.session,
      startedAt: row.started_at,
    });
    const events = z
      .array(z.object({ body: z.string() }))
      .parse(
        this.db
          .prepare("SELECT body FROM events WHERE run = ? ORDER BY n LIMIT ?")
          .all(run.id, MAX_BATCH_EVENTS),
      )
      .map(({ body }) => runEventSchema.parse(JSON.parse(body)));
    if (events.length) return { kind: "events", run, events };
    const reason = trackingEndReasonSchema.parse(row.reason);
    return { kind: "end", run, endedAt: row.last_at, reason };
  }
  /** When a postponed run is due, in epoch milliseconds. */
  nextDue(): number | undefined {
    const row = this.db
      .prepare(
        "SELECT min(not_before) n FROM runs WHERE state = 'closing' AND not_before > ?",
      )
      .get(this.now());
    return z.object({ n: z.number().nullable() }).parse(row).n ?? undefined;
  }

  /** Stored before sending, because the answer may never arrive. */
  attempt(runId: string) {
    this.run(
      "UPDATE runs SET attempted = 1, turn = (SELECT max(turn) + 1 FROM runs) WHERE id = ?",
      runId,
    );
  }

  /** The server has committed these events, so they can go. */
  acknowledge(events: readonly RunEvent[]) {
    this.write(() => {
      for (const { id } of events)
        this.run("DELETE FROM events WHERE id = ?", id);
      this.run(
        "INSERT INTO facts VALUES ('acknowledged', ?) ON CONFLICT (name) DO UPDATE SET value = excluded.value",
        new Date(this.now()).toISOString(),
      );
    });
  }

  /**
   * The server knows that the run ended. When it does not know the run, a
   * cancelled request might still create it, so it is asked once more.
   */
  ended(runId: string, known: boolean) {
    if (known)
      this.run("DELETE FROM runs WHERE id = ? AND state = 'closing'", runId);
    else
      this.write(() => {
        this.run("DELETE FROM runs WHERE id = ? AND not_before > 0", runId);
        this.run(
          "UPDATE runs SET not_before = ? WHERE id = ?",
          this.now() + outboxLimits.recheckMs,
          runId,
        );
      });
  }

  /** Later events depend on the refused one, so none of them can be sent. */
  block(runId: string, reason: BlockReason) {
    this.write(() => {
      this.run("DELETE FROM events WHERE run = ?", runId);
      this.run(
        "UPDATE runs SET state = 'blocked', reason = ?, closed_at = ? WHERE id = ?",
        ...[reason, this.now(), runId],
      );
    });
  }

  /** The latest sharing of a tracking run, if there is any left to report. */
  summary(tracked: string): RunSummary | undefined {
    const row = this.db
      .prepare("SELECT * FROM runs WHERE tracked = ? ORDER BY n DESC LIMIT 1")
      .get(tracked);
    if (!row) return undefined;
    const { id, state } = runRow.parse(row);
    const queued = this.count(
      "SELECT count(*) n FROM events WHERE run = ?",
      id,
    );
    return { runId: id, state, queued };
  }

  totals() {
    const row = this.db
      .prepare(
        `SELECT
          (SELECT count(*) FROM runs WHERE state = 'active') shared,
          (SELECT count(*) FROM runs WHERE state = 'blocked') blocked,
          (SELECT count(*) FROM events) queued,
          (SELECT min(queued_at) FROM events) oldest,
          (SELECT value FROM facts WHERE name = 'acknowledged') acknowledged`,
      )
      .get();
    return z
      .object({
        shared: z.number(),
        blocked: z.number(),
        queued: z.number(),
        oldest: z.number().nullable(),
        acknowledged: z.string().nullable(),
      })
      .parse(row);
  }
}
