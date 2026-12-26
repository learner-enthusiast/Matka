import { and, asc, eq, gte, lte, sql } from "drizzle-orm";
import { events, sessions } from "../schema/index.ts";
import type { DatabaseExecutor } from "./executor.ts";

export type EventRow = typeof events.$inferSelect;
export type NewEvent = Omit<typeof events.$inferInsert, "receivedAt">;

/** Zero when the run has no events. */
export async function lastEventSeq(
  db: DatabaseExecutor,
  sessionId: string,
): Promise<bigint> {
  const [row] = await db
    .select({ seq: sql<string>`coalesce(max(${events.seq}), 0)::text` })
    .from(events)
    .where(eq(events.sessionId, sessionId));
  return BigInt(row?.seq ?? 0);
}

/** Whether this device's run has this very event. */
export async function hasDeviceEvent(
  db: DatabaseExecutor,
  target: { deviceId: string; runId: string; eventId: string },
): Promise<boolean> {
  const rows = await db
    .select({ id: events.id })
    .from(events)
    .innerJoin(sessions, eq(events.sessionId, sessions.id))
    .where(
      and(
        eq(events.id, target.eventId),
        eq(events.sessionId, target.runId),
        eq(sessions.deviceId, target.deviceId),
      ),
    );
  return rows.length > 0;
}

export function listEventRange(
  db: DatabaseExecutor,
  sessionId: string,
  range: { from: bigint; to: bigint },
): Promise<EventRow[]> {
  return db
    .select()
    .from(events)
    .where(
      and(
        eq(events.sessionId, sessionId),
        gte(events.seq, range.from),
        lte(events.seq, range.to),
      ),
    )
    .orderBy(asc(events.seq));
}

/** False when an ID or a sequence is taken. The caller must then roll back. */
export async function insertEvents(
  tx: DatabaseExecutor,
  rows: readonly NewEvent[],
): Promise<boolean> {
  const inserted = await tx
    .insert(events)
    .values([...rows])
    .onConflictDoNothing()
    .returning({ id: events.id });
  return inserted.length === rows.length;
}
