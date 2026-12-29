import { join } from "node:path";
import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import {
  agentKindSchema,
  LAUNCH_VERSION,
  launchReportSchema,
  type AgentKind,
  type LaunchPromptState,
  type LaunchReport,
} from "@matka/protocol";
import { z } from "zod";
import { openDatabase, transaction } from "../sync/database.ts";

const RETENTION_MS = 30 * 24 * 3_600_000;
const SCHEMA = `
  -- Requests from elsewhere. Holds no message, folder or argument.
  CREATE TABLE launches (
    id TEXT PRIMARY KEY,
    account TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('start', 'resume', 'stop')),
    -- 'planned' is stored before anything is started or stopped.
    state TEXT NOT NULL CHECK (state IN ('received', 'planned', 'started', 'running', 'done')),
    agent TEXT,
    -- The managed run, and which of its processes.
    run TEXT,
    run_started INTEGER,
    -- The run of the dashboard that somebody chose to go on with.
    chosen TEXT,
    answers INTEGER NOT NULL DEFAULT 0,
    -- The allowed folder that it was started in, as the policy names it.
    project TEXT,
    prompt TEXT NOT NULL DEFAULT 'none',
    -- The shared run, once the server was told of it.
    shared TEXT,
    unconfirmed INTEGER NOT NULL DEFAULT 0,
    -- What was chosen for the agent, to show it.
    model TEXT,
    effort TEXT,
    at INTEGER NOT NULL
  ) STRICT;
  CREATE TABLE reports (
    n INTEGER PRIMARY KEY AUTOINCREMENT,
    account TEXT NOT NULL,
    body TEXT NOT NULL
  ) STRICT;
`;
/** For one that was made before models and levels were remembered. */
const UPGRADE = `
  ALTER TABLE launches ADD COLUMN model TEXT;
  ALTER TABLE launches ADD COLUMN effort TEXT;
`;
export const launchesPath = (home: string) => join(home, "launches.db");

const rowSchema = z
  .object({
    id: z.string(),
    kind: z.enum(["start", "resume", "stop"]),
    state: z.enum(["received", "planned", "started", "running", "done"]),
    agent: agentKindSchema.nullable(),
    run: z.string().nullable(),
    run_started: z.number().nullable(),
    chosen: z.string().nullable(),
    project: z.string().nullable(),
    answers: z.number(),
    prompt: z.enum(["none", "waiting", "applied", "unknown"]),
    shared: z.string().nullable(),
    unconfirmed: z.number(),
    ...{ model: z.string().nullable(), effort: z.string().nullable() },
    at: z.number(),
  })
  .transform(({ run_started: runStarted, ...row }) => ({
    ...{ ...row, runStarted },
    answers: row.answers === 1,
    unconfirmed: row.unconfirmed === 1,
  }));
export type Launched = z.infer<typeof rowSchema>;

type Outcome = LaunchReport extends infer R
  ? R extends LaunchReport
    ? Omit<R, "v" | "id">
    : never
  : never;

/**
 * Remembers every request before anything is done about it, and the run before
 * it is started. So a crash can neither start an agent twice nor lose one.
 */
export class LaunchJournal {
  private readonly db: DatabaseSync;
  private readonly now: () => number;
  constructor(home: string, now: () => number = Date.now) {
    this.now = now;
    const path = launchesPath(home);
    this.db = openDatabase(
      path,
      { version: 2, sql: SCHEMA, upgrades: { 1: UPGRADE } },
      `${path} could not be opened. Nothing can be started from elsewhere until it is deleted or repaired.`,
    );
    this.run(
      "DELETE FROM launches WHERE state = 'done' AND at < ?",
      this.now() - RETENTION_MS,
    );
  }
  close() {
    this.db.close();
  }
  private run(sql: string, ...values: SQLInputValue[]) {
    return Number(this.db.prepare(sql).run(...values).changes);
  }
  private add(id: string, outcome: Outcome) {
    const body = launchReportSchema.parse({
      v: LAUNCH_VERSION,
      id,
      ...outcome,
    });
    this.run(
      "INSERT INTO reports (account, body) SELECT account, ? FROM launches WHERE id = ?",
      ...[JSON.stringify(body), id],
    );
  }

  /** False when it was seen before, whatever became of it. */
  receive(id: string, account: string, kind: Launched["kind"]): boolean {
    return transaction(this.db, () => {
      const isNew = this.run(
        "INSERT INTO launches (id, account, kind, state, at) VALUES (?, ?, ?, 'received', ?) ON CONFLICT DO NOTHING",
        ...[id, account, kind, this.now()],
      );
      if (isNew) this.add(id, { outcome: "received" });
      return isNew > 0;
    });
  }
  /** Right before something is started or stopped. */
  plan(
    id: string,
    plan: {
      agent: AgentKind;
      run: string;
      runStarted: number;
      chosen?: string | undefined;
      project?: string | undefined;
      answers?: boolean;
      prompt?: LaunchPromptState;
      model?: string | undefined;
      effort?: string | undefined;
    },
  ) {
    const { agent, run, runStarted, chosen, project, answers, prompt } = plan;
    const { model = null, effort = null } = plan;
    transaction(this.db, () => {
      const changed = this.run(
        "UPDATE launches SET state = 'planned', agent = ?, run = ?, run_started = ?, chosen = ?, project = ?, answers = ?, prompt = ?, model = ?, effort = ? WHERE id = ? AND state = 'received'",
        ...[agent, run, runStarted, chosen ?? null, project ?? null],
        ...[Number(answers ?? false), prompt ?? "none", model, effort, id],
      );
      if (!changed) throw new Error("This request was handled before");
      this.add(id, { outcome: "starting" });
    });
  }
  started(id: string) {
    this.run(
      "UPDATE launches SET state = 'started' WHERE id = ? AND state = 'planned'",
      id,
    );
  }
  /** The agent runs but did not name its session yet. Told once. */
  unconfirmed(id: string) {
    transaction(this.db, () => {
      if (
        this.run(
          "UPDATE launches SET unconfirmed = 1 WHERE id = ? AND state = 'started' AND unconfirmed = 0",
          id,
        )
      )
        this.add(id, { outcome: "unconfirmed" });
    });
  }
  /** Its hook named the session, which the server has or gets as this run. */
  running(id: string, shared: string) {
    transaction(this.db, () => {
      const row = this.get(id);
      if (row?.state !== "started") return;
      this.run(
        "UPDATE launches SET state = 'running', shared = ? WHERE id = ?",
        ...[shared, id],
      );
      this.add(id, { outcome: "running", runId: shared, prompt: row.prompt });
    });
  }
  /** Something new is known about the first message. */
  prompt(id: string, prompt: "applied" | "unknown") {
    transaction(this.db, () => {
      const changed = this.run(
        "UPDATE launches SET prompt = ? WHERE id = ? AND prompt = 'waiting'",
        ...[prompt, id],
      );
      const row = changed ? this.get(id) : undefined;
      if (row?.state === "running" && row.shared)
        this.add(id, { outcome: "running", runId: row.shared, prompt });
    });
  }
  /** Without an outcome, the server knows all that there is to know. */
  finish(id: string, outcome?: Outcome) {
    transaction(this.db, () => {
      if (
        this.run(
          "UPDATE launches SET state = 'done' WHERE id = ? AND state <> 'done'",
          id,
        ) &&
        outcome
      )
        this.add(id, outcome);
    });
  }

  get(id: string): Launched | undefined {
    const row = this.db.prepare("SELECT * FROM launches WHERE id = ?").get(id);
    return row && rowSchema.parse(row);
  }
  /** Where a run was started, for agents that do not write it down. */
  projectOf(run: string): string | undefined {
    const row = this.db
      .prepare(
        "SELECT project FROM launches WHERE run = ? AND project IS NOT NULL ORDER BY at DESC LIMIT 1",
      )
      .get(run);
    return row && z.object({ project: z.string() }).parse(row).project;
  }
  /** Everything whose end is not known, oldest first. */
  open(): Launched[] {
    return z
      .array(rowSchema)
      .parse(
        this.db
          .prepare(
            "SELECT * FROM launches WHERE state <> 'done' ORDER BY at, id",
          )
          .all(),
      );
  }

  /** Oldest first. Those of one request must keep their order. */
  reports(account: string): { n: number; body: LaunchReport }[] {
    // Another pairing cannot report them, and the server closed them already.
    this.run("DELETE FROM reports WHERE account <> ?", account);
    return z
      .array(z.object({ n: z.number(), body: z.string() }))
      .parse(this.db.prepare("SELECT n, body FROM reports ORDER BY n").all())
      .map(({ n, body }) => ({
        n,
        body: launchReportSchema.parse(JSON.parse(body)),
      }));
  }
  hasReports(): boolean {
    return this.db.prepare("SELECT 1 FROM reports LIMIT 1").get() !== undefined;
  }
  reported(n: number) {
    this.run("DELETE FROM reports WHERE n = ?", n);
  }
}
