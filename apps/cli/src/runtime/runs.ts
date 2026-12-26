import { randomUUID } from "node:crypto";
import { join } from "node:path";
import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import {
  agentKindSchema,
  type AgentKind,
  type Observation,
} from "@matka/protocol";
import { z } from "zod";
import { openDatabase, transaction } from "../sync/database.ts";
import { shortId } from "../local/labels.ts";

const RETENTION_MS = 24 * 3_600_000;
const SCHEMA = `
  -- Agents that Matka started. Holds no arguments, folders or output.
  CREATE TABLE runs (
    id TEXT PRIMARY KEY,
    -- Names its tmux server, so it must be unique on its own.
    short TEXT NOT NULL UNIQUE,
    agent TEXT NOT NULL,
    state TEXT NOT NULL CHECK (state IN ('starting', 'running', 'ended')),
    started_at INTEGER NOT NULL,
    ended_at INTEGER,
    -- Unknown when the run did not end by itself.
    exit_code INTEGER,
    -- The agent's own session, once its hook has reported it.
    session TEXT,
    session_open INTEGER NOT NULL DEFAULT 0,
    generation INTEGER NOT NULL DEFAULT 0
  ) STRICT;
`;
const rowSchema = z
  .object({
    id: z.string(),
    short: z.string(),
    agent: agentKindSchema,
    state: z.enum(["starting", "running", "ended"]),
    started_at: z.number(),
    exit_code: z.number().nullable(),
    session: z.string().nullable(),
    session_open: z.number(),
    generation: z.number(),
  })
  .transform((row) => ({
    ...{ id: row.id, short: row.short, agent: row.agent, state: row.state },
    ...{ startedAt: row.started_at, exitCode: row.exit_code },
    ...{ session: row.session, sessionOpen: row.session_open === 1 },
    generation: row.generation,
  }));
export type Run = z.infer<typeof rowSchema>;

/**
 * The agents that Matka started on this machine. Shared by the commands, the
 * launchers and the daemon, so a run outlives each of them.
 */
export class Runs {
  private readonly db: DatabaseSync;
  private readonly now: () => number;
  constructor(home: string, now: () => number = Date.now) {
    this.now = now;
    const path = join(home, "runs.db");
    this.db = openDatabase(
      path,
      { version: 1, sql: SCHEMA },
      `${path} could not be opened. Managed runs stay off until it is deleted or repaired.`,
    );
  }
  close() {
    this.db.close();
  }
  private run(sql: string, ...values: SQLInputValue[]) {
    return Number(this.db.prepare(sql).run(...values).changes);
  }

  create(agent: AgentKind): Run {
    this.run("DELETE FROM runs WHERE ended_at < ?", this.now() - RETENTION_MS);
    for (;;) {
      const id = randomUUID();
      const added = this.run(
        "INSERT INTO runs (id, short, agent, state, started_at) VALUES (?, ?, ?, 'starting', ?) ON CONFLICT DO NOTHING",
        ...[id, shortId(id), agent, this.now()],
      );
      const run = added ? this.get(id) : undefined;
      if (run) return run;
    }
  }
  get(id: string): Run | undefined {
    const row = this.db.prepare("SELECT * FROM runs WHERE id = ?").get(id);
    return row && rowSchema.parse(row);
  }
  /** Those that may still be alive, newest first. */
  open(): Run[] {
    return z
      .array(rowSchema)
      .parse(
        this.db
          .prepare(
            "SELECT * FROM runs WHERE state <> 'ended' ORDER BY started_at DESC, id",
          )
          .all(),
      );
  }

  /** False when it was stopped before its agent started. */
  running(id: string): boolean {
    return (
      this.run(
        "UPDATE runs SET state = 'running' WHERE id = ? AND state = 'starting'",
        id,
      ) > 0
    );
  }
  ended(id: string, exitCode: number | null) {
    this.run(
      "UPDATE runs SET state = 'ended', ended_at = ?, exit_code = ? WHERE id = ? AND state <> 'ended'",
      ...[this.now(), exitCode, id],
    );
  }

  /**
   * Checks a hook's claim to belong to a run. Only the start of a session can
   * make a new connection, and only while the run has no other open session.
   * An agent that this agent starts inherits the claim, but always comes
   * second, so it is refused.
   *
   * Codex does not say that `/clear` and `/resume` end a session, so there the
   * next one replaces it. Codex agents that it starts never get this far,
   * because their hooks know better and claim nothing.
   */
  bind(observation: Observation): "bound" | "known" | "refused" {
    const { managedRun, agent, sessionId, event } = observation;
    if (!managedRun) return "refused";
    return transaction(this.db, () => {
      const run = this.get(managedRun);
      if (run?.state !== "running" || run.agent !== agent) return "refused";
      const starts = event?.type === "session.started";
      if (run.session === sessionId && (run.sessionOpen || !starts)) {
        if (event?.type === "session.ended")
          this.run("UPDATE runs SET session_open = 0 WHERE id = ?", run.id);
        return "known";
      }
      const replaces =
        agent === "codex" && event?.type === "session.started"
          ? ["clear", "resume"].includes(event.source)
          : false;
      if (!starts || (run.sessionOpen && !replaces)) return "refused";
      this.run(
        "UPDATE runs SET session = ?, session_open = 1, generation = generation + 1 WHERE id = ?",
        ...[sessionId, run.id],
      );
      return "bound";
    });
  }
  /**
   * Sessions whose run has ended although their agent never said so, because
   * it was killed or has no hook for it. Each is returned once.
   */
  takeAbandoned(): { agent: AgentKind; sessionId: string }[] {
    const where = "state = 'ended' AND session_open = 1";
    return transaction(this.db, () => {
      const rows = z
        .array(rowSchema)
        .parse(this.db.prepare(`SELECT * FROM runs WHERE ${where}`).all());
      if (rows.length)
        this.run(`UPDATE runs SET session_open = 0 WHERE ${where}`);
      return rows.flatMap(({ agent, session }) =>
        session ? [{ agent, sessionId: session }] : [],
      );
    });
  }
  /** The live run whose current session this is. */
  of(agent: AgentKind, sessionId: string): Run | undefined {
    const row = this.db
      .prepare(
        "SELECT * FROM runs WHERE state = 'running' AND session_open = 1 AND agent = ? AND session = ?",
      )
      .get(agent, sessionId);
    return row && rowSchema.parse(row);
  }
}
