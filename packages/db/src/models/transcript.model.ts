import { and, asc, desc, eq, gt, lt, sql } from "drizzle-orm";
import {
  devices,
  sessions,
  transcriptEntries,
  userPreferences,
} from "../schema/index.ts";
import { clock, type DatabaseExecutor } from "./executor.ts";
import { ownerOf, readableRun, type Reader } from "./reader.ts";

/** The type of the one block in such an entry. */
export const TERMINAL_BLOCK = "terminal.output";
export type TranscriptRow = typeof transcriptEntries.$inferSelect;

const source = (streamId: string, last: number) =>
  `terminal:${streamId}:${String(last)}`;
const streamOf = sql`split_part(${transcriptEntries.sourceEntryId}, ':', 2)`;
const isTerminal = sql`${transcriptEntries.sourceEntryId} LIKE 'terminal:%'`;

/** Only this device's own entries, so an ID alone reveals nothing. */
export async function findDeviceEntry(
  db: DatabaseExecutor,
  entry: { deviceId: string; id: string },
): Promise<TranscriptRow | undefined> {
  const [row] = await db
    .select({ entry: transcriptEntries })
    .from(transcriptEntries)
    .innerJoin(sessions, eq(transcriptEntries.sessionId, sessions.id))
    .where(
      and(
        eq(transcriptEntries.id, entry.id),
        eq(sessions.deviceId, entry.deviceId),
      ),
    );
  return row?.entry;
}

/** The newest entry of one stream. Lock the run first. */
export async function lastTerminalEntry(
  tx: DatabaseExecutor,
  sessionId: string,
  streamId: string,
): Promise<TranscriptRow | undefined> {
  const [row] = await tx
    .select()
    .from(transcriptEntries)
    .where(
      and(
        eq(transcriptEntries.sessionId, sessionId),
        isTerminal,
        eq(streamOf, streamId),
      ),
    )
    .orderBy(desc(transcriptEntries.seq))
    .limit(1);
  return row;
}
/** Whether an entry of the stream ends at or after this record. */
export async function hasTerminalFrom(
  tx: DatabaseExecutor,
  sessionId: string,
  streamId: string,
  seq: number,
): Promise<boolean> {
  const [row] = await tx
    .select({
      // The first one that ends there also contains it, or begins later.
      first: sql<number>`(${transcriptEntries.content} #>> '{blocks,0,data,first}')::int`,
    })
    .from(transcriptEntries)
    .where(
      and(
        eq(transcriptEntries.sessionId, sessionId),
        isTerminal,
        eq(streamOf, streamId),
        sql`split_part(${transcriptEntries.sourceEntryId}, ':', 3)::int >= ${seq}`,
      ),
    )
    .orderBy(asc(transcriptEntries.seq))
    .limit(1);
  return row !== undefined && row.first <= seq;
}

/** One row for a whole batch. Lock the run first, for the next number. */
export async function insertTerminalEntry(
  tx: DatabaseExecutor,
  entry: {
    id: string;
    sessionId: string;
    streamId: string;
    last: number;
    createdAt: Date;
    data: Record<string, unknown>;
  },
): Promise<void> {
  const { id, sessionId, streamId, last, createdAt, data } = entry;
  await tx.insert(transcriptEntries).values({
    ...{ id, sessionId, createdAt },
    seq: sql`(SELECT coalesce(max(seq), 0) + 1 FROM transcript_entries WHERE session_id = ${sessionId})`,
    ...{ role: "system", entryType: "other" },
    content: { blocks: [{ type: TERMINAL_BLOCK, data }] },
    sourceEntryId: source(streamId, last),
  });
}

/** One page in the asked direction, always limited to what the reader owns. */
export async function listTerminalEntries(
  db: DatabaseExecutor,
  reader: Reader,
  sessionId: string,
  page: { before?: bigint; after?: bigint; limit: number },
): Promise<TranscriptRow[]> {
  const { before, after, limit } = page;
  const rows = await db
    .select({ entry: transcriptEntries })
    .from(transcriptEntries)
    .innerJoin(sessions, eq(transcriptEntries.sessionId, sessions.id))
    .innerJoin(devices, eq(sessions.deviceId, devices.id))
    .where(
      and(
        eq(transcriptEntries.sessionId, sessionId),
        readableRun(reader),
        isTerminal,
        before === undefined ? undefined : lt(transcriptEntries.seq, before),
        after === undefined ? undefined : gt(transcriptEntries.seq, after),
      ),
    )
    .orderBy(
      after === undefined
        ? desc(transcriptEntries.seq)
        : asc(transcriptEntries.seq),
    )
    .limit(limit);
  return rows.map(({ entry }) => entry);
}

/**
 * Removes text but keeps the newest entry of each stream without it. That one
 * proves what was stored, so a machine that never got the confirmation cannot
 * bring back what was deleted. Returns how many entries lost their text.
 */
async function removeText(
  db: DatabaseExecutor,
  chosen: ReturnType<typeof sql>,
): Promise<number> {
  const { rowCount } = await db.execute(sql`
    WITH chosen AS (
      SELECT t.id, EXISTS (
        SELECT 1 FROM transcript_entries n
        WHERE n.session_id = t.session_id AND n.seq > t.seq
          AND split_part(n.source_entry_id, ':', 1) = 'terminal'
          AND split_part(n.source_entry_id, ':', 2) = split_part(t.source_entry_id, ':', 2)
      ) AS older
      FROM transcript_entries t
      JOIN sessions s ON s.id = t.session_id
      JOIN devices d ON d.id = s.device_id
      LEFT JOIN user_preferences p ON p.user_id = d.user_id
      WHERE t.source_entry_id LIKE 'terminal:%'
        AND NOT coalesce((t.content #>> '{blocks,0,data,removed}')::boolean, false)
        AND ${chosen}
      LIMIT 500
    ), gone AS (
      DELETE FROM transcript_entries WHERE id IN (SELECT id FROM chosen WHERE older)
      RETURNING id
    ), emptied AS (
      UPDATE transcript_entries SET content = jsonb_set(
        jsonb_set(content, '{blocks,0,data,records}', '[]'),
        '{blocks,0,data,removed}', 'true')
      WHERE id IN (SELECT id FROM chosen WHERE NOT older)
      RETURNING id
    )
    SELECT id FROM gone UNION ALL SELECT id FROM emptied`);
  return rowCount ?? 0;
}
/** Up to 500 at a time. Each owner decides how long theirs are kept. */
export const expireTerminalText = (db: DatabaseExecutor) =>
  removeText(
    db,
    sql`t.received_at < clock_timestamp() - make_interval(days => coalesce(p.log_retention_days, 30))`,
  );
export const removeTerminalText = (
  db: DatabaseExecutor,
  target: { userId: string; sessionId: string },
) =>
  removeText(
    db,
    sql`t.session_id = ${target.sessionId} AND d.user_id = ${target.userId}`,
  );

/** Nobody is asked to accept terminal output without having chosen it. */
export async function getLogSettings(db: DatabaseExecutor, reader: Reader) {
  const [row] = await db
    .select({
      terminalOutput: userPreferences.transcriptCollectionEnabled,
      retentionDays: userPreferences.logRetentionDays,
    })
    .from(userPreferences)
    .where(eq(userPreferences.userId, ownerOf(reader)));
  return row ?? { terminalOutput: false, retentionDays: 30 };
}
export async function setLogSettings(
  db: DatabaseExecutor,
  userId: string,
  settings: { terminalOutput: boolean; retentionDays: number },
): Promise<void> {
  const values = {
    transcriptCollectionEnabled: settings.terminalOutput,
    logRetentionDays: settings.retentionDays,
  };
  await db
    .insert(userPreferences)
    .values({ userId, ...values })
    .onConflictDoUpdate({
      target: userPreferences.userId,
      set: { ...values, updatedAt: clock },
    });
}
