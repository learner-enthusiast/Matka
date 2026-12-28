import { createHash, randomUUID } from "node:crypto";
import { join } from "node:path";
import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import {
  BATCH_VERSION,
  digestInput,
  MAX_BODY_BYTES,
  MAX_TERMINAL_RECORDS,
  splitTerminalText,
  TERMINAL_VERSION,
  terminalBodySchema,
  terminalBytes,
  terminalGapSchema,
  terminalRecordSchema,
  type Batch,
  type TerminalGap,
  type TerminalRecord,
} from "@matka/protocol";
import { z } from "zod";
import { openDatabase, transaction } from "../sync/database.ts";

const MIB = 1024 * 1024;
export const logLimits = {
  /** Kept on this computer for each run. The oldest goes first. */
  outputBytes: 8 * MIB,
  /** Waiting for the server, for all runs. More is not added. */
  outgoingBytes: 32 * MIB,
  outgoingRecords: 50_000,
  /** For the whole file, whatever is in it. */
  fileBytes: 192 * MIB,
  /**
   * The local copy after its run has ended, and what the server refused. What
   * can still be delivered waits for as long as it takes.
   */
  retentionMs: 7 * 24 * 3_600_000,
  /** How long output may gather before it is sent. */
  gatherMs: 500,
} as const;
export type LogLimits = { [K in keyof typeof logLimits]: number };

const SCHEMA = `
  -- What a managed run printed, already cleaned. Raw output is never stored.
  CREATE TABLE captures (
    run TEXT PRIMARY KEY,
    state TEXT NOT NULL CHECK (state IN ('on', 'paused', 'ended')),
    -- The process that receives the output now, so that there is only one.
    receiver TEXT,
    pid INTEGER,
    -- Why there is no output since then, for the next receiver to say.
    missing TEXT,
    columns INTEGER NOT NULL,
    rows INTEGER NOT NULL,
    -- The size that the stored output already mentions.
    noted TEXT,
    started_at INTEGER NOT NULL,
    last_at INTEGER,
    ended_at INTEGER,
    -- Bytes of cleaned text, and what of it is still here.
    written INTEGER NOT NULL DEFAULT 0,
    kept INTEGER NOT NULL DEFAULT 0,
    received INTEGER NOT NULL DEFAULT 0,
    chunks INTEGER NOT NULL DEFAULT 0,
    gaps INTEGER NOT NULL DEFAULT 0,
    failures INTEGER NOT NULL DEFAULT 0
  ) STRICT;
  CREATE TABLE output (
    n INTEGER PRIMARY KEY AUTOINCREMENT,
    run TEXT NOT NULL REFERENCES captures (run) ON DELETE CASCADE,
    generation INTEGER NOT NULL,
    size INTEGER NOT NULL,
    body TEXT NOT NULL
  ) STRICT;
  CREATE INDEX output_run ON output (run, n);
  -- One agreement to send the output of one shared run.
  CREATE TABLE uploads (
    stream TEXT PRIMARY KEY,
    run TEXT NOT NULL,
    generation INTEGER NOT NULL,
    shared TEXT NOT NULL UNIQUE,
    account TEXT NOT NULL,
    state TEXT NOT NULL CHECK (state IN ('active', 'ending', 'blocked')),
    reason TEXT,
    started_at INTEGER NOT NULL,
    next_seq INTEGER NOT NULL DEFAULT 1,
    next_offset INTEGER NOT NULL DEFAULT 0,
    lost INTEGER NOT NULL DEFAULT 0,
    turn INTEGER NOT NULL DEFAULT 0
  ) STRICT;
  CREATE TABLE records (
    stream TEXT NOT NULL REFERENCES uploads (stream) ON DELETE CASCADE,
    seq INTEGER NOT NULL,
    size INTEGER NOT NULL,
    at INTEGER NOT NULL,
    body TEXT NOT NULL,
    PRIMARY KEY (stream, seq)
  ) STRICT;
  -- Never changed until the server has stored it.
  CREATE TABLE batches (
    id TEXT PRIMARY KEY,
    -- One at a time, so the server always gets them in order.
    stream TEXT NOT NULL UNIQUE REFERENCES uploads (stream) ON DELETE CASCADE,
    digest TEXT NOT NULL,
    body TEXT NOT NULL,
    size INTEGER NOT NULL,
    last_seq INTEGER NOT NULL,
    records INTEGER NOT NULL,
    state TEXT NOT NULL CHECK (state IN
      ('new', 'sent', 'accepted', 'retry_wait', 'quarantined')),
    attempts INTEGER NOT NULL DEFAULT 0,
    failures INTEGER NOT NULL DEFAULT 0,
    next_at INTEGER NOT NULL DEFAULT 0,
    reason TEXT,
    created_at INTEGER NOT NULL
  ) STRICT;
  CREATE TABLE totals (name TEXT PRIMARY KEY, value INTEGER NOT NULL) STRICT;
  INSERT INTO totals VALUES ('bytes', 0), ('records', 0), ('persisted_at', 0);
`;

const captureRow = z.object({
  run: z.string(),
  state: z.enum(["on", "paused", "ended"]),
  receiver: z.string().nullable(),
  pid: z.number().nullable(),
  missing: terminalGapSchema.nullable(),
  columns: z.number(),
  rows: z.number(),
  noted: z.string().nullable(),
  started_at: z.number(),
  last_at: z.number().nullable(),
  written: z.number(),
  kept: z.number(),
  received: z.number(),
  chunks: z.number(),
  gaps: z.number(),
  failures: z.number(),
});
export type Capture = z.infer<typeof captureRow>;
const uploadRow = z.object({
  stream: z.string(),
  run: z.string(),
  generation: z.number(),
  shared: z.string(),
  account: z.string(),
  state: z.enum(["active", "ending", "blocked"]),
  reason: z.string().nullable(),
  started_at: z.number(),
  next_seq: z.number(),
  next_offset: z.number(),
  lost: z.number(),
});
export type Upload = z.infer<typeof uploadRow>;
const batchRow = z.object({
  id: z.string(),
  stream: z.string(),
  shared: z.string(),
  digest: z.string(),
  body: z.string(),
  last_seq: z.number(),
  state: z.enum(["new", "sent", "accepted", "retry_wait", "quarantined"]),
  attempts: z.number(),
  failures: z.number(),
  next_at: z.number(),
});
export type StoredBatch = z.infer<typeof batchRow>;

export type Size = { columns: number; rows: number };
export type Piece = {
  text: string;
  /** Raw bytes that were read since the last piece. */
  received: number;
  generation: number;
  /** Something that came before this text and is missing. */
  gap?: { reason: TerminalGap; bytes: number | null } | undefined;
  failures?: number;
};
type Body<T = TerminalRecord> = T extends unknown
  ? Omit<T, "seq" | "offset" | "at">
  : never;

export const logsPath = (home: string) => join(home, "logs.db");
/** Another server or device never receives what was meant for this one. */
export const logAccount = (account: { server: string; deviceId: string }) =>
  createHash("sha256")
    .update(JSON.stringify(["matka-logs", account.server, account.deviceId]))
    .digest("hex");
export const digestOf = (batch: Pick<Batch, "kind" | "body">) =>
  createHash("sha256").update(digestInput(batch)).digest("hex");

/**
 * Terminal output that a person chose to keep, and what of it they agreed to
 * send. It has a file of its own, so it can never take the space of events,
 * questions and answers. Every change is one durable transaction.
 */
export class LogStore {
  private readonly db: DatabaseSync;
  private readonly now: () => number;
  private readonly limits: LogLimits;
  private expiredAt = 0;

  constructor(
    home: string,
    now: () => number = Date.now,
    limits: Partial<LogLimits> = {},
  ) {
    this.now = now;
    this.limits = { ...logLimits, ...limits };
    const path = logsPath(home);
    this.db = openDatabase(
      path,
      { version: 1, sql: SCHEMA },
      `${path} could not be opened. Terminal output is not kept until it is deleted or repaired.`,
    );
    const { page_size: page } = z
      .object({ page_size: z.number() })
      .parse(this.db.prepare("PRAGMA page_size").get());
    const pages = Math.floor(this.limits.fileBytes / page);
    this.db.exec(
      `PRAGMA max_page_count = ${String(pages)}; PRAGMA journal_size_limit = ${String(4 * MIB)};`,
    );
  }
  close() {
    this.db.close();
  }
  private run(sql: string, ...values: SQLInputValue[]) {
    return Number(this.db.prepare(sql).run(...values).changes);
  }
  private one(sql: string, ...values: SQLInputValue[]) {
    return this.db.prepare(sql).get(...values);
  }
  private all(sql: string, ...values: SQLInputValue[]) {
    return this.db.prepare(sql).all(...values);
  }
  private scrub() {
    this.db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
  }

  // Keeping output on this computer

  /**
   * Starts, or goes on after a pause. When the program was started again, its
   * output follows the earlier one, and the receiver of that one is out.
   */
  keep(run: string, size: Size, isRestart = false) {
    this.run(
      `INSERT INTO captures (run, state, columns, rows, started_at) VALUES (?1, 'on', ?2, ?3, ?4)
       ON CONFLICT (run) DO UPDATE SET state = 'on', columns = excluded.columns, rows = excluded.rows,
         receiver = CASE WHEN ?5 OR state = 'ended' THEN NULL ELSE receiver END,
         missing = CASE WHEN ?5 OR state = 'ended' THEN coalesce(missing, 'paused') ELSE missing END,
         noted = CASE WHEN ?5 OR state = 'ended' THEN NULL ELSE noted END,
         ended_at = NULL`,
      ...[run, size.columns, size.rows, this.now(), Number(isRestart)],
    );
  }
  pause(run: string): boolean {
    return (
      this.run(
        "UPDATE captures SET state = 'paused', missing = 'paused' WHERE run = ? AND state = 'on'",
        run,
      ) > 0
    );
  }
  /** Deletes everything that is kept and everything that was not sent yet. */
  remove(run: string): boolean {
    const removed = transaction(this.db, () => {
      this.forget("run = ?", run);
      return this.run("DELETE FROM captures WHERE run = ?", run) > 0;
    });
    this.scrub();
    return removed;
  }
  capture(run: string): Capture | undefined {
    const row = this.one("SELECT * FROM captures WHERE run = ?", run);
    return row && captureRow.parse(row);
  }
  captures(): Capture[] {
    return z
      .array(captureRow)
      .parse(this.all("SELECT * FROM captures ORDER BY started_at DESC, run"));
  }

  /**
   * Makes one process the only receiver, and says why output from before may
   * be missing. Undefined when no receiver is wanted.
   */
  claim(
    run: string,
    receiver: string,
    pid: number,
  ): { missing: TerminalGap | null } | undefined {
    return transaction(this.db, () => {
      const before = this.capture(run);
      if (before?.state !== "on") return undefined;
      this.run(
        "UPDATE captures SET receiver = ?, pid = ?, missing = NULL WHERE run = ?",
        ...[receiver, pid, run],
      );
      const lost = before.receiver ? ("receiver_lost" as const) : null;
      return { missing: before.missing ?? lost };
    });
  }
  /** For its launcher, which knows the terminal. */
  resize(run: string, { columns, rows }: Size) {
    this.run(
      "UPDATE captures SET columns = ?, rows = ? WHERE run = ? AND state <> 'ended'",
      ...[columns, rows, run],
    );
  }

  /** Undefined when this receiver is no longer the one that is wanted. */
  append(
    run: string,
    receiver: string,
    piece: Piece,
  ): { uploading: boolean } | undefined {
    return transaction(this.db, () => {
      const capture = this.capture(run);
      if (capture?.receiver !== receiver) return undefined;
      const { generation, gap } = piece;
      const size = `${String(capture.columns)}x${String(capture.rows)}`;
      const bodies: Body[] = [
        ...(gap ? [{ kind: "gap" as const, ...gap }] : []),
        ...(capture.noted === size
          ? []
          : [
              {
                kind: "resize" as const,
                ...{ columns: capture.columns, rows: capture.rows },
              },
            ]),
        ...splitTerminalText(piece.text).map((text) => ({
          kind: "output" as const,
          text,
        })),
      ];
      const { written, kept } = this.store(capture, generation, bodies);
      this.run(
        "UPDATE captures SET noted = ?, last_at = ?, written = ?, kept = ?, received = received + ?, chunks = chunks + ?, gaps = gaps + ?, failures = failures + ? WHERE run = ?",
        ...[size, this.now(), written, kept, piece.received],
        ...[bodies.length, gap ? 1 : 0, piece.failures ?? 0, run],
      );
      this.trim(run, kept);
      return { uploading: this.queue(run, generation, bodies, size) };
    });
  }
  private store(capture: Capture, generation: number, bodies: readonly Body[]) {
    let { written, kept, chunks: seq } = capture;
    const add = this.db.prepare(
      "INSERT INTO output (run, generation, size, body) VALUES (?, ?, ?, ?)",
    );
    for (const body of bodies) {
      seq += 1;
      const record = this.record(body, seq, written);
      const bytes = terminalBytes(record);
      const text = JSON.stringify(record);
      add.run(capture.run, generation, text.length, text);
      written += bytes;
      kept += text.length;
    }
    return { written, kept };
  }
  private record(body: Body, seq: number, offset: number): TerminalRecord {
    const at = new Date(this.now()).toISOString();
    return terminalRecordSchema.parse({ ...body, seq, offset, at });
  }
  /** Lets go of the oldest output of a run that has printed very much. */
  private trim(run: string, kept: number) {
    if (kept <= this.limits.outputBytes) return;
    // A little more, so that not every new piece needs this again.
    let excess = kept - this.limits.outputBytes * 0.9;
    const rows = this.db
      .prepare("SELECT n, size FROM output WHERE run = ? ORDER BY n")
      .iterate(run);
    let upTo = 0;
    let removed = 0;
    for (const row of rows) {
      const { n, size } = z
        .object({ n: z.number(), size: z.number() })
        .parse(row);
      if (excess <= 0) break;
      [upTo, excess, removed] = [n, excess - size, removed + size];
    }
    this.run("DELETE FROM output WHERE run = ? AND n <= ?", run, upTo);
    this.run("UPDATE captures SET kept = kept - ? WHERE run = ?", removed, run);
  }

  /** The program has ended, or nobody receives its output any more. */
  finish(run: string) {
    transaction(this.db, () => {
      const ended = this.run(
        "UPDATE captures SET state = 'ended', ended_at = ?, receiver = NULL, pid = NULL WHERE run = ? AND state <> 'ended'",
        this.now(),
        run,
      );
      if (ended) this.endUploads("run = ?", run);
    });
  }

  /** What was kept, oldest first. `after` is the `n` of the last one read. */
  read(run: string, after = 0, limit = 2_000) {
    return z
      .array(
        z.object({
          n: z.number(),
          generation: z.number(),
          body: z
            .string()
            .transform((body) => terminalRecordSchema.parse(JSON.parse(body))),
        }),
      )
      .parse(
        this.all(
          "SELECT n, generation, body FROM output WHERE run = ? AND n > ? ORDER BY n LIMIT ?",
          ...[run, after, limit],
        ),
      );
  }

  /**
   * Forgets old local copies and what the server refused a while ago, never
   * what it could still store. Looks once a minute at most.
   */
  expire() {
    if (this.now() - this.expiredAt < 60_000) return;
    this.expiredAt = this.now();
    const limit = this.now() - this.limits.retentionMs;
    const removed = transaction(this.db, () => {
      const old = this.run("DELETE FROM captures WHERE ended_at < ?", limit);
      const late = z
        .array(z.object({ stream: z.string() }))
        .parse(
          this.all(
            "SELECT stream FROM batches WHERE state = 'quarantined' AND max(created_at, next_at) < ?",
            limit,
          ),
        );
      for (const { stream } of late) this.forget("stream = ?", stream);
      return old + late.length;
    });
    if (removed) this.scrub();
  }

  // Sending what the person agreed to send

  /** Starts with what is printed from now on. */
  agree(options: {
    run: string;
    generation: number;
    shared: string;
    account: string;
  }): "agreed" | "not_kept" | "still_sending" {
    const { run, generation, shared, account } = options;
    return transaction(this.db, () => {
      if (this.capture(run)?.state !== "on") return "not_kept";
      // A session that was resumed keeps its run on the server. What it
      // printed before has to arrive first, and is never given up for this.
      const row = this.one("SELECT * FROM uploads WHERE shared = ?", shared);
      const before = row && uploadRow.parse(row);
      if (
        before &&
        (before.state !== "active" ||
          before.run !== run ||
          before.generation !== generation)
      )
        return "still_sending";
      this.run(
        "INSERT INTO uploads (stream, run, generation, shared, account, state, started_at) VALUES (?, ?, ?, ?, ?, 'active', ?) ON CONFLICT (shared) DO NOTHING",
        ...[randomUUID(), run, generation, shared, account, this.now()],
      );
      // The first piece says how large the terminal is.
      this.run("UPDATE captures SET noted = NULL WHERE run = ?", run);
      return "agreed";
    });
  }
  upload(run: string): Upload | undefined {
    const row = this.one(
      "SELECT * FROM uploads WHERE run = ? ORDER BY started_at DESC, generation DESC LIMIT 1",
      run,
    );
    return row && uploadRow.parse(row);
  }
  /** Consent was withdrawn, so nothing that is still here may leave. */
  withdraw(shared: string): boolean {
    const found = transaction(this.db, () => this.forget("shared = ?", shared));
    if (found) this.scrub();
    return found > 0;
  }
  /** The shared run is over. What was printed until now is still sent. */
  complete(shared: string) {
    transaction(this.db, () => {
      this.endUploads("shared = ?", shared);
    });
  }
  /** After a restart no shared run goes on. */
  completeAll() {
    transaction(this.db, () => {
      this.endUploads("true");
    });
  }
  /** Deletes what is meant for anyone but this account. */
  keepOnly(account: string | undefined): number {
    const found = transaction(this.db, () =>
      this.forget("account IS NOT ?", account ?? null),
    );
    if (found) this.scrub();
    return found;
  }

  private forget(where: string, ...values: SQLInputValue[]) {
    const streams = `SELECT stream FROM uploads WHERE ${where}`;
    const { bytes, count } = z
      .object({ bytes: z.number(), count: z.number() })
      .parse(
        this.one(
          `SELECT
             (SELECT coalesce(sum(size), 0) FROM records WHERE stream IN (${streams})) +
             (SELECT coalesce(sum(size), 0) FROM batches WHERE stream IN (${streams})) bytes,
             (SELECT count(*) FROM records WHERE stream IN (${streams})) +
             (SELECT coalesce(sum(records), 0) FROM batches WHERE stream IN (${streams})) count`,
          ...[...values, ...values, ...values, ...values],
        ),
      );
    const removed = this.run(`DELETE FROM uploads WHERE ${where}`, ...values);
    this.count(-bytes, -count);
    return removed;
  }
  private count(bytes: number, records: number) {
    const add = "UPDATE totals SET value = value + ? WHERE name = ?";
    if (bytes) this.run(add, bytes, "bytes");
    if (records) this.run(add, records, "records");
  }
  private total(name: "bytes" | "records" | "persisted_at") {
    return z
      .object({ value: z.number() })
      .parse(this.one("SELECT value FROM totals WHERE name = ?", name)).value;
  }

  private endUploads(where: string, ...values: SQLInputValue[]) {
    for (const row of this.all(
      `SELECT * FROM uploads WHERE state = 'active' AND ${where}`,
      ...values,
    )) {
      const upload = uploadRow.parse(row);
      this.push(upload, [
        ...(upload.lost ? [this.lostGap(upload.lost)] : []),
        { kind: "end" },
      ]);
      this.run(
        "UPDATE uploads SET state = 'ending', lost = 0 WHERE stream = ?",
        upload.stream,
      );
    }
  }
  private lostGap = (bytes: number): Body => ({
    ...{ kind: "gap", reason: "storage_full", bytes },
  });

  /** Adds to the active upload of this very session, if there is one. */
  private queue(
    run: string,
    generation: number,
    bodies: readonly Body[],
    size: string,
  ): boolean {
    const row = this.one(
      "SELECT * FROM uploads WHERE run = ? AND generation = ? AND state = 'active'",
      ...[run, generation],
    );
    if (!row || !bodies.length) return false;
    const upload = uploadRow.parse(row);
    const bytes = bodies.reduce((sum, body) => sum + bodyLength(body), 0);
    if (
      this.total("bytes") + bytes > this.limits.outgoingBytes ||
      this.total("records") + bodies.length > this.limits.outgoingRecords
    ) {
      // Counted and announced, instead of quietly replacing older output.
      this.run(
        "UPDATE uploads SET lost = lost + ? WHERE stream = ?",
        ...[
          bodies.reduce((sum, body) => sum + missing(body), 0),
          upload.stream,
        ],
      );
      return true;
    }
    const [columns = 0, rows = 0] = size.split("x").map(Number);
    const known = bodies.some(({ kind }) => kind === "resize");
    this.push(upload, [
      ...(upload.lost ? [this.lostGap(upload.lost)] : []),
      ...(upload.lost && !known
        ? [{ kind: "resize" as const, columns, rows }]
        : []),
      ...bodies,
    ]);
    if (upload.lost)
      this.run("UPDATE uploads SET lost = 0 WHERE stream = ?", upload.stream);
    return true;
  }
  private push(upload: Upload, bodies: readonly Body[]) {
    let { next_seq: seq, next_offset: offset } = upload;
    let bytes = 0;
    const add = this.db.prepare(
      "INSERT INTO records (stream, seq, size, at, body) VALUES (?, ?, ?, ?, ?)",
    );
    for (const body of bodies) {
      const record = this.record(body, seq, offset);
      const text = JSON.stringify(record);
      const size = Buffer.byteLength(text);
      add.run(upload.stream, seq, size, this.now(), text);
      seq += 1;
      offset += terminalBytes(record);
      bytes += size;
    }
    this.run(
      "UPDATE uploads SET next_seq = ?, next_offset = ? WHERE stream = ?",
      ...[seq, offset, upload.stream],
    );
    this.count(bytes, bodies.length);
  }

  // Batches

  private readonly joined =
    "SELECT batches.*, uploads.shared FROM batches JOIN uploads USING (stream)";
  batch(id: string): StoredBatch | undefined {
    const row = this.one(`${this.joined} WHERE id = ?`, id);
    return row && batchRow.parse(row);
  }
  /** Those that the server may still answer or need. */
  open(): StoredBatch[] {
    return z
      .array(batchRow)
      .parse(
        this.all(
          `${this.joined} WHERE batches.state <> 'quarantined' ORDER BY created_at, id`,
        ),
      );
  }

  /**
   * Turns gathered output into batches that never change again. Takes turns
   * between streams. Returns when to look again, if something is gathering.
   */
  form(limit: number): number | undefined {
    const now = this.now();
    const ready = z
      .array(
        z.object({
          stream: z.string(),
          first: z.number(),
          count: z.number(),
          bytes: z.number(),
          ending: z.number(),
        }),
      )
      .parse(
        this.all(
          `SELECT u.stream, min(r.at) first, count(*) count, sum(r.size) bytes, u.state = 'ending' ending
           FROM uploads u JOIN records r ON r.stream = u.stream
           WHERE u.state <> 'blocked' AND u.stream NOT IN (SELECT stream FROM batches)
           GROUP BY u.stream ORDER BY u.turn, u.started_at`,
        ),
      );
    let again: number | undefined;
    let formed = 0;
    for (const { stream, first, count, bytes, ending } of ready) {
      const due = first + this.limits.gatherMs;
      const full =
        count >= MAX_TERMINAL_RECORDS || bytes >= MAX_BODY_BYTES / 2 || ending;
      if (!full && due > now) again = Math.min(again ?? due, due);
      else if (formed < limit) {
        this.formOne(stream);
        formed += 1;
      }
    }
    return again;
  }
  private formOne(stream: string) {
    transaction(this.db, () => {
      const upload = uploadRow.parse(
        this.one("SELECT * FROM uploads WHERE stream = ?", stream),
      );
      const rows = z
        .array(
          z.object({ seq: z.number(), size: z.number(), body: z.string() }),
        )
        .parse(
          this.all(
            "SELECT seq, size, body FROM records WHERE stream = ? ORDER BY seq LIMIT ?",
            ...[stream, MAX_TERMINAL_RECORDS],
          ),
        );
      const head = {
        v: TERMINAL_VERSION,
        runId: upload.shared,
        stream: {
          ...{ id: stream, generation: upload.generation },
          startedAt: new Date(upload.started_at).toISOString(),
        },
      };
      let size = JSON.stringify(head).length + 20;
      const taken: typeof rows = [];
      for (const row of rows) {
        size += row.size + 1;
        if (size > MAX_BODY_BYTES) break;
        taken.push(row);
      }
      const records = taken.map(({ body }): unknown => JSON.parse(body));
      const body = JSON.stringify(
        terminalBodySchema.parse({ ...head, records }),
      );
      const bytes = Buffer.byteLength(body);
      const last = taken.at(-1)?.seq ?? 0;
      this.run(
        "INSERT INTO batches (id, stream, digest, body, size, last_seq, records, state, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'new', ?)",
        ...[randomUUID(), stream, digestOf({ kind: "terminal", body }), body],
        ...[bytes, last, taken.length, this.now()],
      );
      this.run(
        "DELETE FROM records WHERE stream = ? AND seq <= ?",
        stream,
        last,
      );
      this.run(
        "UPDATE uploads SET turn = (SELECT max(turn) + 1 FROM uploads) WHERE stream = ?",
        stream,
      );
      const moved = taken.reduce((sum, row) => sum + row.size, 0);
      this.count(bytes - moved, 0);
    });
  }
  message({ id, digest, body }: StoredBatch): Batch {
    return {
      ...{ type: "batch", v: BATCH_VERSION, id, kind: "terminal" },
      ...{ digest, body },
    };
  }

  /** Stored before sending, because the answer may never arrive. */
  sent(id: string) {
    this.run(
      "UPDATE batches SET state = 'sent', attempts = attempts + 1 WHERE id = ? AND state <> 'quarantined'",
      id,
    );
  }
  accepted(id: string, digest: string): boolean {
    return (
      this.run(
        "UPDATE batches SET state = 'accepted' WHERE id = ? AND digest = ? AND state IN ('sent', 'retry_wait')",
        ...[id, digest],
      ) > 0
    );
  }
  /** Takes longer than it should. After some of these the person is told. */
  delayed(id: string) {
    this.run("UPDATE batches SET failures = failures + 1 WHERE id = ?", id);
  }
  postpone(id: string, at: number, failed: boolean) {
    this.run(
      "UPDATE batches SET state = 'retry_wait', next_at = ?, failures = failures + ? WHERE id = ? AND state <> 'quarantined'",
      ...[at, failed ? 1 : 0, id],
    );
  }
  /** The only way in which a delivered batch leaves this computer's disk. */
  persisted(id: string, digest: string): boolean {
    return transaction(this.db, () => {
      const row = this.one(
        "SELECT stream, size, records FROM batches WHERE id = ? AND digest = ?",
        ...[id, digest],
      );
      if (!row) return false;
      const { stream, size, records } = z
        .object({ stream: z.string(), size: z.number(), records: z.number() })
        .parse(row);
      this.run("DELETE FROM batches WHERE id = ?", id);
      this.count(-size, -records);
      this.run(
        "UPDATE totals SET value = ? WHERE name = 'persisted_at'",
        this.now(),
      );
      this.run(
        "DELETE FROM uploads WHERE stream = ?1 AND state = 'ending' AND NOT EXISTS (SELECT 1 FROM records WHERE stream = ?1)",
        stream,
      );
      return true;
    });
  }
  /** Repeating it cannot help. Kept until the person removes it, or for a week. */
  quarantine(id: string, digest: string, reason: string): boolean {
    return transaction(this.db, () => {
      const changed = this.run(
        // There is no next attempt, so the column says since when.
        "UPDATE batches SET state = 'quarantined', reason = ?, next_at = ? WHERE id = ? AND digest = ? AND state <> 'quarantined'",
        ...[reason, this.now(), id, digest],
      );
      this.run(
        "UPDATE uploads SET state = 'blocked', reason = ? WHERE stream IN (SELECT stream FROM batches WHERE id = ? AND digest = ?)",
        ...[reason, id, digest],
      );
      return changed > 0;
    });
  }

  totals() {
    const row = this.one(
      `SELECT
        (SELECT count(*) FROM uploads WHERE state <> 'blocked') streams,
        (SELECT count(*) FROM uploads WHERE state = 'blocked') blocked,
        (SELECT count(*) FROM batches WHERE state <> 'quarantined') batches,
        (SELECT coalesce(max(failures), 0) FROM batches WHERE state <> 'quarantined') failures,
        (SELECT coalesce(sum(lost), 0) FROM uploads) lost`,
    );
    const counts = z
      .object({
        ...{ streams: z.number(), blocked: z.number(), batches: z.number() },
        ...{ failures: z.number(), lost: z.number() },
      })
      .parse(row);
    return {
      ...counts,
      ...{ bytes: this.total("bytes"), records: this.total("records") },
      persistedAt: this.total("persisted_at"),
    };
  }
}
const bodyLength = (body: Body) =>
  body.kind === "output" ? Buffer.byteLength(body.text) : 40;
/** What a reader misses without it. The size of a terminal is no output. */
const missing = (body: Body) =>
  body.kind === "output"
    ? Buffer.byteLength(body.text)
    : body.kind === "gap"
      ? (body.bytes ?? 0)
      : 0;
