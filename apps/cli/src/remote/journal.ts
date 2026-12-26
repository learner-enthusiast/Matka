import { join } from "node:path";
import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import {
  INTERVENTION_VERSION,
  reportRequestSchema,
  type CancelReason,
  type ReportRequest,
} from "@matka/protocol";
import { z } from "zod";
import { openDatabase, transaction } from "../sync/database.ts";

const RETENTION_MS = 24 * 3_600_000;
const SCHEMA = `
  -- Questions that this machine asked. Holds no question and no answer.
  CREATE TABLE questions (
    id TEXT PRIMARY KEY,
    account TEXT NOT NULL,
    -- 'delivering' is stored before the agent is given an answer.
    state TEXT NOT NULL CHECK (state IN ('open', 'delivering', 'done')),
    at INTEGER NOT NULL
  ) STRICT;
  CREATE TABLE reports (
    n INTEGER PRIMARY KEY AUTOINCREMENT,
    account TEXT NOT NULL,
    body TEXT NOT NULL,
    at INTEGER NOT NULL
  ) STRICT;
`;
export const journalPath = (home: string) => join(home, "questions.db");

type Outcome =
  | { outcome: "received" | "handed_off" | "uncertain" }
  | { outcome: "closed"; reason: CancelReason };

/**
 * Remembers which questions are open and which answers may have reached an
 * agent, so a crash can neither repeat an answer nor hide its fate.
 */
export class Journal {
  private readonly db: DatabaseSync;
  private readonly now: () => number;
  constructor(path: string, now: () => number = Date.now) {
    this.now = now;
    this.db = openDatabase(
      path,
      { version: 1, sql: SCHEMA },
      `${path} could not be opened. Remote answers stay off until it is deleted or repaired.`,
    );
    this.recover();
  }
  close() {
    this.db.close();
  }
  private run(sql: string, ...values: SQLInputValue[]) {
    return Number(this.db.prepare(sql).run(...values).changes);
  }

  /** Whoever waited for these answers is gone with the previous daemon. */
  private recover() {
    transaction(this.db, () => {
      const rows = z
        .array(
          z.object({
            id: z.string(),
            account: z.string(),
            state: z.enum(["open", "delivering"]),
          }),
        )
        .parse(
          this.db
            .prepare(
              "SELECT id, account, state FROM questions WHERE state <> 'done'",
            )
            .all(),
        );
      for (const { id, account, state } of rows)
        this.add(
          id,
          account,
          state === "open"
            ? { outcome: "closed", reason: "daemon_stopped" }
            : { outcome: "uncertain" },
        );
      this.run("UPDATE questions SET state = 'done'");
      const limit = this.now() - RETENTION_MS;
      this.run("DELETE FROM questions WHERE at < ?", limit);
      this.run("DELETE FROM reports WHERE at < ?", limit);
    });
  }
  private add(id: string, account: string, outcome: Outcome) {
    const body = reportRequestSchema.parse({
      v: INTERVENTION_VERSION,
      id,
      ...outcome,
    });
    this.run(
      "INSERT INTO reports (account, body, at) VALUES (?, ?, ?)",
      ...[account, JSON.stringify(body), this.now()],
    );
  }

  /** Before the server hears of it, so no question can be forgotten. */
  open(id: string, account: string) {
    this.run(
      "INSERT INTO questions VALUES (?, ?, 'open', ?)",
      ...[id, account, this.now()],
    );
  }
  /** A message is here, but the agent cannot take it yet. */
  hold(id: string) {
    transaction(this.db, () => {
      const row = this.db
        .prepare(
          "SELECT account FROM questions WHERE id = ? AND state = 'open'",
        )
        .get(id);
      const { account } = z.object({ account: z.string() }).parse(row);
      this.add(id, account, { outcome: "received" });
    });
  }
  /** The agent certainly did not take it, so it may be tried again. */
  postpone(id: string) {
    this.run(
      "UPDATE questions SET state = 'open' WHERE id = ? AND state = 'delivering'",
      id,
    );
  }
  /** True exactly once. Only then may the agent be given the answer. */
  startDelivery(id: string, held = false): boolean {
    return transaction(this.db, () => {
      const row = this.db
        .prepare(
          "SELECT account FROM questions WHERE id = ? AND state = 'open'",
        )
        .get(id);
      if (!row) return false;
      const { account } = z.object({ account: z.string() }).parse(row);
      this.run("UPDATE questions SET state = 'delivering' WHERE id = ?", id);
      if (!held) this.add(id, account, { outcome: "received" });
      return true;
    });
  }
  /**
   * A command for a question that nobody waits for. True when it is reported
   * now. Whatever is known about it already stays as it is.
   */
  refuse(id: string, account: string): boolean {
    return transaction(this.db, () => {
      const isNew = this.run(
        "INSERT INTO questions VALUES (?, ?, 'done', ?) ON CONFLICT DO NOTHING",
        ...[id, account, this.now()],
      );
      if (isNew)
        this.add(id, account, { outcome: "closed", reason: "receiver_gone" });
      return isNew > 0;
    });
  }
  finish(id: string, outcome: Outcome) {
    transaction(this.db, () => {
      const row = this.db
        .prepare(
          "SELECT account FROM questions WHERE id = ? AND state <> 'done'",
        )
        .get(id);
      if (!row) return;
      const { account } = z.object({ account: z.string() }).parse(row);
      this.run("UPDATE questions SET state = 'done' WHERE id = ?", id);
      this.add(id, account, outcome);
    });
  }

  /** The oldest report. Reports of one question must keep their order. */
  nextReport(account: string): { n: number; body: ReportRequest } | undefined {
    // Another pairing cannot report them, and the server closed them already.
    this.run("DELETE FROM reports WHERE account <> ?", account);
    const row = this.db
      .prepare("SELECT n, body FROM reports ORDER BY n LIMIT 1")
      .get();
    if (!row) return undefined;
    const { n, body } = z
      .object({ n: z.number(), body: z.string() })
      .parse(row);
    return { n, body: reportRequestSchema.parse(JSON.parse(body)) };
  }
  reported(n: number) {
    this.run("DELETE FROM reports WHERE n = ?", n);
  }
  hasReports(): boolean {
    return this.db.prepare("SELECT 1 FROM reports LIMIT 1").get() !== undefined;
  }
  clear() {
    this.db.exec(
      "DELETE FROM reports; DELETE FROM questions; PRAGMA wal_checkpoint(TRUNCATE)",
    );
  }
}
