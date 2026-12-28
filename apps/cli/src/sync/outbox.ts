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
  /**
   * How long refused events are kept, which can never be delivered. What can
   * still be delivered waits for as long as it takes.
   */
  refusedMs: 7 * 24 * 3_600_000,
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

export type Conversation = {
  agent: string;
  agentSessionId: string;
  /** Set when the agent uses another settings directory than usual. */
  profile?: string | undefined;
};
/** What is left of a run once everything of it was delivered. */
const memorySchema = z.object({
  account: z.string(),
  run: z.string(),
  tracked: z.string(),
  startedAt: z.string(),
  lastSeq: z.string(),
  lastAt: z.string(),
  reason: trackingEndReasonSchema.nullable(),
  /** False once its owner took back that it may be sent. */
  agreed: z.boolean(),
  /** False when only the server knows which events it has. */
  certain: z.boolean(),
});
export type Memory = z.infer<typeof memorySchema>;
const MEMORY = "conversation ";
const parseMemory = (value: string) => memorySchema.parse(JSON.parse(value));
const memoryName = ({ agent, agentSessionId, profile = "" }: Conversation) =>
  MEMORY + JSON.stringify([agent, profile, agentSessionId]);
const withdrawals: readonly string[] = ["untracked", "unshared"];

/** Events that can still be delivered. */
const WAITING = "run NOT IN (SELECT id FROM runs WHERE state = 'blocked')";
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
  tracked: z.string(),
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
  /** The account that everything here was last limited to. */
  private onlyFor: string | undefined;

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

  // Conversations, each of which has one run for as long as it is shared

  private remember(name: string, memory: Memory) {
    this.run(
      "INSERT INTO facts VALUES (?, ?) ON CONFLICT (name) DO UPDATE SET value = excluded.value",
      ...[name, JSON.stringify(memory)],
    );
  }
  private memory(conversation: Conversation): Memory | undefined {
    const row = this.db
      .prepare("SELECT value FROM facts WHERE name = ?")
      .get(memoryName(conversation));
    return row && parseMemory(z.object({ value: z.string() }).parse(row).value);
  }
  private memories(matches: (memory: Memory) => boolean) {
    return z
      .array(z.object({ name: z.string(), value: z.string() }))
      .parse(
        this.db
          .prepare("SELECT name, value FROM facts WHERE name LIKE ?")
          .all(MEMORY + "%"),
      )
      .map(({ name, value }) => ({ name, memory: parseMemory(value) }))
      .filter(({ memory }) => matches(memory));
  }
  private update(runId: string, change: Partial<Memory>) {
    for (const { name, memory } of this.memories(({ run }) => run === runId))
      this.remember(name, { ...memory, ...change });
  }

  /** The run that this conversation had with this account, if any. */
  known(conversation: Conversation, account: string): Memory | undefined {
    const found = this.memory(conversation);
    if (found) return found.account === account ? found : undefined;
    if (conversation.profile) return undefined;
    // Written by a version that remembered nothing, and not delivered yet.
    const row = this.db
      .prepare(
        "SELECT * FROM runs WHERE account = ? AND agent = ? AND session = ? ORDER BY n DESC LIMIT 1",
      )
      .get(account, conversation.agent, conversation.agentSessionId);
    if (!row) return undefined;
    const { id, tracked, started_at, last_seq, last_at, state, reason } =
      runRow.parse(row);
    const agreed = !withdrawals.includes(reason ?? "");
    return {
      ...{ account, run: id, tracked, startedAt: started_at },
      ...{ lastSeq: last_seq, lastAt: last_at, agreed },
      reason: trackingEndReasonSchema.safeParse(reason).data ?? null,
      certain: agreed && state !== "blocked",
    };
  }
  /** Whether it was still shared when it was last followed, and with whom. */
  agreed(conversation: Conversation): Memory | undefined {
    const found = this.memory(conversation);
    return found?.agreed && found.certain ? found : undefined;
  }

  /** It may not be sent again without a new choice. */
  withdraw(conversation: Conversation, reason: TrackingEndReason): boolean {
    const memory = this.agreed(conversation);
    if (memory)
      this.remember(memoryName(conversation), {
        ...{ ...memory, reason, agreed: false, certain: false },
      });
    return memory !== undefined;
  }

  /**
   * Goes on with the run of a conversation. Its first event says since when
   * nothing is known. Returns false when it already goes on.
   */
  resume(options: {
    conversation: Conversation;
    memory: Memory;
    tracked: string;
    event: Pick<NewEvent, "id" | "status">;
  }): boolean {
    const { conversation, memory, tracked, event } = options;
    const run = sharedRunSchema.parse({
      ...{ id: memory.run, agent: conversation.agent },
      agentSessionId: conversation.agentSessionId,
      startedAt: memory.startedAt,
    });
    return this.write(() => {
      const row = this.db
        .prepare("SELECT * FROM runs WHERE id = ?")
        .get(run.id);
      const before = row && runRow.parse(row);
      if (before?.state === "active") return false;
      // Events that wait keep their place. What the server refused, or what
      // was withdrawn, is not part of the run.
      const goesOn = memory.certain && before && before.state !== "blocked";
      if (goesOn)
        this.run(
          "UPDATE runs SET state = 'active', tracked = ?, reason = NULL, closed_at = NULL, not_before = 0 WHERE id = ?",
          ...[tracked, run.id],
        );
      else {
        this.run("DELETE FROM runs WHERE id = ?", run.id);
        this.run(
          "INSERT INTO runs (id, tracked, account, agent, session, started_at, state, last_seq, last_at, attempted) VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?, 1)",
          ...[run.id, tracked, memory.account, run.agent, run.agentSessionId],
          ...[run.startedAt, memory.lastSeq, memory.lastAt],
        );
      }
      const since = goesOn ? before.last_at : memory.lastAt;
      // Always later than the last event, so an end that was sent before and
      // arrives after it can be told apart.
      const at = Math.max(this.now(), Date.parse(since) + 1);
      this.push(run.id, goesOn ? before.last_seq : memory.lastSeq, {
        ...{ ...event, occurredAt: new Date(at).toISOString() },
        event: {
          type: "tracking.resumed",
          ...{ since, after: memory.reason ?? "resumed" },
        },
      });
      this.remember(memoryName(conversation), {
        ...{ ...memory, tracked, reason: null },
        ...{ agreed: true, certain: true },
      });
      return true;
    });
  }

  /** Starts sharing a conversation from this moment, without its past. */
  start(options: {
    run: SharedRun;
    tracked: string;
    account: string;
    first: NewEvent;
    profile?: string | undefined;
  }) {
    const { tracked, account, first, profile } = options;
    // Refused here, because an invalid row would stop all delivery later.
    const run = sharedRunSchema.parse(options.run);
    this.write(() => {
      this.run(
        "INSERT INTO runs (id, tracked, account, agent, session, started_at, state, last_seq, last_at) VALUES (?, ?, ?, ?, ?, ?, 'active', '0', ?)",
        ...[run.id, tracked, account, run.agent, run.agentSessionId],
        ...[run.startedAt, first.occurredAt],
      );
      this.push(run.id, "0", first);
      this.remember(memoryName({ ...run, profile }), {
        ...{ account, run: run.id, tracked, startedAt: run.startedAt },
        ...{ lastSeq: "0", lastAt: first.occurredAt, reason: null },
        ...{ agreed: true, certain: true },
      });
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
      if (
        this.count(`SELECT count(*) n FROM events WHERE ${WAITING}`) >=
        outboxLimits.events
      ) {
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
    const agreed = !withdrawals.includes(reason);
    for (const row of this.db
      .prepare(`SELECT * FROM runs WHERE ${where}`)
      .all(...values)) {
      const { id, last_seq: lastSeq, last_at: lastAt } = runRow.parse(row);
      const what = { lastSeq, lastAt, reason, agreed };
      this.update(id, agreed ? what : { ...what, certain: false });
    }
    return this.run(
      `UPDATE runs SET state = 'closing', reason = ?, closed_at = ?, not_before = 0 WHERE ${where}`,
      ...[reason, this.now(), ...values],
    );
  }

  /** Accepts no more events, but still delivers those already stored. */
  finish(tracked: string, reason: TrackingEndReason): boolean {
    return this.write(
      () =>
        this.markClosing("tracked = ? AND state = 'active'", reason, tracked) >
        0,
    );
  }
  /** After a restart nobody can vouch for what happened in between. */
  finishAll(reason: TrackingEndReason) {
    this.write(() => this.markClosing("state = 'active'", reason));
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
      // Also when all of it was delivered long ago.
      for (const { name, memory } of this.memories(
        (one) => one.tracked === tracked && one.agreed,
      ))
        this.remember(name, {
          ...{ ...memory, reason, agreed: false, certain: false },
        });
      return found.map(({ id }) => id);
    });
    if (ids.length) this.scrub();
    return ids;
  }
  private drop(id: string, reason: TrackingEndReason) {
    this.run("DELETE FROM events WHERE run = ?", id);
    this.markClosing("id = ?", reason, id);
    // The server has never heard of a run that was not attempted.
    this.run("DELETE FROM runs WHERE id = ? AND attempted = 0", id);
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
      if (removed) this.run("DELETE FROM facts WHERE name = 'acknowledged'");
      if (account === undefined || account !== this.onlyFor)
        for (const { name } of this.memories((one) => one.account !== account))
          this.run("DELETE FROM facts WHERE name = ?", name);
      this.onlyFor = account;
      return removed;
    });
    if (runs) this.scrub();
    return runs;
  }

  /** Forgets what the server refused a while ago. Age removes nothing else. */
  expire() {
    const removed = this.run(
      "DELETE FROM runs WHERE state = 'blocked' AND closed_at < ?",
      this.now() - outboxLimits.refusedMs,
    );
    if (removed) this.scrub();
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
        this.run(
          "DELETE FROM runs WHERE id = ? AND state = 'closing' AND not_before > 0",
          runId,
        );
        this.run(
          "UPDATE runs SET not_before = ? WHERE id = ? AND state = 'closing'",
          this.now() + outboxLimits.recheckMs,
          runId,
        );
      });
  }

  /**
   * Later events depend on the refused one, so none of them can be sent. They
   * are kept with the reason for a while and take no space from the others.
   */
  block(runId: string, reason: BlockReason) {
    this.write(() => {
      this.update(runId, { certain: false });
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
          (SELECT count(*) FROM runs old WHERE state = 'blocked' AND NOT EXISTS (SELECT 1 FROM runs WHERE tracked = old.tracked AND n > old.n)) blocked,
          (SELECT count(*) FROM events WHERE ${WAITING}) queued,
          (SELECT min(queued_at) FROM events WHERE ${WAITING}) oldest,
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
