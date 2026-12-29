import { randomUUID } from "node:crypto";
import { join } from "node:path";
import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import { adapters } from "@matka/adapters";
import {
  agentKindSchema,
  type AgentKind,
  type Observation,
} from "@matka/protocol";
import { z } from "zod";
import { openDatabase, transaction } from "../sync/database.ts";
import { shortId } from "../local/labels.ts";

const RETENTION_MS = 24 * 3_600_000;
/** Runs whose conversation is known, so that it can go on in the same run. */
const KNOWN_RETENTION_MS = 90 * RETENTION_MS;
/** `session_open` of a run that has to report exactly this session first. */
const EXPECTED = 2;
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
/**
 * What `session` holds. The same ID in another settings directory of the agent
 * is another conversation, so that directory belongs to the name.
 */
const nameOf = (sessionId: string, profile = "") =>
  profile ? `${sessionId}#${profile}` : sessionId;
export type Conversation = Pick<Observation, "agent" | "sessionId" | "profile">;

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
    ...{ session: row.session?.split("#")[0] ?? null },
    profile: row.session?.split("#")[1],
    sessionOpen: row.session_open === 1,
    /** It resumes this session, but its own hook has not confirmed it yet. */
    expected: row.session_open === EXPECTED,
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

  /**
   * The run in which a conversation is resumed, which is the one it had if it
   * is still known. `isLive` when an agent is open with it already. Several
   * commands may ask at once, and only one of them gets to start it.
   */
  resume({ agent, sessionId, profile }: Conversation): {
    run: Run;
    isLive: boolean;
  } {
    const name = nameOf(sessionId, profile);
    const find = (sql: string) => {
      const row = this.db.prepare(sql).get(agent, name);
      return row && rowSchema.parse(row);
    };
    return transaction(this.db, () => {
      const live = find(
        "SELECT * FROM runs WHERE agent = ? AND session = ? AND state <> 'ended' AND session_open <> 0 ORDER BY started_at DESC LIMIT 1",
      );
      if (live) return { run: live, isLive: true };
      const known = find(
        "SELECT * FROM runs WHERE agent = ? AND session = ? AND state = 'ended' ORDER BY started_at DESC LIMIT 1",
      );
      const { id } = known ?? this.create(agent);
      this.run(
        // A later start also tells this process from the one before.
        "UPDATE runs SET state = 'starting', started_at = max(?, started_at + 1), ended_at = NULL, exit_code = NULL, session = ?, session_open = ? WHERE id = ?",
        ...[this.now(), name, EXPECTED, id],
      );
      const run = this.get(id);
      if (!run) throw new Error("A run disappeared");
      return { run, isLive: false };
    });
  }

  create(agent: AgentKind): Run {
    this.run(
      "DELETE FROM runs WHERE ended_at < CASE WHEN session IS NULL THEN ? ELSE ? END",
      ...[this.now() - RETENTION_MS, this.now() - KNOWN_RETENTION_MS],
    );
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
  /** Only of this very process. Its run may have been started again since. */
  ended({ id, startedAt }: Run, exitCode: number | null) {
    this.run(
      "UPDATE runs SET state = 'ended', ended_at = ?, exit_code = ?, session_open = CASE session_open WHEN ? THEN 0 ELSE session_open END WHERE id = ? AND started_at = ? AND state <> 'ended'",
      ...[this.now(), exitCode, EXPECTED, id, startedAt],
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
   *
   * All terminals of Codex share one server, which runs the hooks with what
   * the first of them left there. So a session that a run is known to have, or
   * was started to resume, counts more than the claim.
   */
  bind(observation: Observation): "bound" | "resumed" | "known" | "refused" {
    const { managedRun, agent, event, occurredAt } = observation;
    const { sessionId, profile } = observation;
    return transaction(this.db, () => {
      const starts = event?.type === "session.started";
      const { hooksInherit, endsReplaced } = adapters[agent].launch;
      const own = hooksInherit ? undefined : this.withSession(observation);
      const run = own ?? (managedRun ? this.get(managedRun) : undefined);
      if (run?.state !== "running" || run.agent !== agent) return "refused";
      const isSame = run.session === sessionId && run.profile === profile;
      if (run.expected) {
        // Nothing but the start of this very conversation proves it.
        if (!starts || event.source !== "resume" || !isSame) return "refused";
        this.run(
          "UPDATE runs SET session_open = 1, generation = generation + 1 WHERE id = ?",
          run.id,
        );
        return "resumed";
      }
      // The process before this one took long to say that it ended.
      if (!starts && Date.parse(occurredAt) < run.startedAt) return "refused";
      if (isSame && (run.sessionOpen || !starts)) {
        if (event?.type === "session.ended")
          this.run("UPDATE runs SET session_open = 0 WHERE id = ?", run.id);
        return "known";
      }
      const replaces =
        !endsReplaced && event?.type === "session.started"
          ? ["clear", "resume"].includes(event.source)
          : false;
      if (!starts || (run.sessionOpen && !replaces)) return "refused";
      this.run(
        "UPDATE runs SET session = ?, session_open = 1, generation = generation + 1 WHERE id = ?",
        ...[nameOf(sessionId, profile), run.id],
      );
      return "bound";
    });
  }
  /**
   * Sessions whose run has ended although their agent never said so, because
   * it was killed or has no hook for it. Each is returned once.
   */
  takeAbandoned(): Conversation[] {
    const where = "state = 'ended' AND session_open = 1";
    return transaction(this.db, () => {
      const rows = z
        .array(rowSchema)
        .parse(this.db.prepare(`SELECT * FROM runs WHERE ${where}`).all());
      if (rows.length)
        this.run(`UPDATE runs SET session_open = 0 WHERE ${where}`);
      return rows.flatMap(({ agent, session, profile }) =>
        session
          ? [{ agent, sessionId: session, ...(profile ? { profile } : {}) }]
          : [],
      );
    });
  }
  /** The live run that has this session, or was started to resume it. */
  private withSession({ agent, sessionId, profile }: Conversation) {
    const row = this.db
      .prepare(
        "SELECT * FROM runs WHERE state = 'running' AND session_open <> 0 AND agent = ? AND session = ?",
      )
      .get(agent, nameOf(sessionId, profile));
    return row && rowSchema.parse(row);
  }
  /** The run that had this conversation last, whether it lives or not. */
  last({ agent, sessionId, profile }: Conversation): Run | undefined {
    const row = this.db
      .prepare(
        "SELECT * FROM runs WHERE agent = ? AND session = ? ORDER BY started_at DESC LIMIT 1",
      )
      .get(agent, nameOf(sessionId, profile));
    return row && rowSchema.parse(row);
  }
  /** The live run whose current session this is. */
  of(conversation: Conversation): Run | undefined {
    const run = this.withSession(conversation);
    return run?.sessionOpen ? run : undefined;
  }
}
