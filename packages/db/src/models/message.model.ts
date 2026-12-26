import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  inArray,
  isNull,
  lte,
  ne,
  sql,
} from "drizzle-orm";
import {
  devices,
  mcpConnections,
  sessionMessageConsents,
  sessionMessages,
  sessions,
} from "../schema/index.ts";
import { before, position, type Page } from "./cursor.ts";
import { clock, seconds, type DatabaseExecutor } from "./executor.ts";
import { readableRun, type Reader } from "./reader.ts";

const isQueued = and(
  eq(sessionMessages.status, "queued"),
  gt(sessionMessages.expiresAt, clock),
);

/** Locks nothing. Callers hold the run's lock when it matters. */
export async function acceptsMessages(
  db: DatabaseExecutor,
  sessionId: string,
): Promise<boolean> {
  const rows = await db
    .select({ id: sessionMessageConsents.sessionId })
    .from(sessionMessageConsents)
    .where(
      and(
        eq(sessionMessageConsents.sessionId, sessionId),
        isNull(sessionMessageConsents.disabledAt),
      ),
    );
  return rows.length > 0;
}
export async function setMessageConsent(
  tx: DatabaseExecutor,
  { userId, sessionId }: { userId: string; sessionId: string },
  enabled: boolean,
): Promise<void> {
  if (enabled)
    await tx
      .insert(sessionMessageConsents)
      .values({ sessionId, userId, enabledAt: clock })
      .onConflictDoUpdate({
        target: sessionMessageConsents.sessionId,
        set: { userId, enabledAt: clock, disabledAt: null },
        setWhere: sql`${sessionMessageConsents.disabledAt} IS NOT NULL`,
      });
  else
    await tx
      .update(sessionMessageConsents)
      .set({ disabledAt: clock })
      .where(
        and(
          eq(sessionMessageConsents.sessionId, sessionId),
          isNull(sessionMessageConsents.disabledAt),
        ),
      );
}

const selectMessages = (db: DatabaseExecutor) =>
  db
    .select({
      message: sessionMessages,
      connectionName: mcpConnections.name,
      overdue: sql<boolean>`${sessionMessages.expiresAt} <= clock_timestamp()`,
      position: position(sessionMessages.createdAt),
    })
    .from(sessionMessages)
    .innerJoin(
      mcpConnections,
      eq(sessionMessages.connectionId, mcpConnections.id),
    )
    .innerJoin(sessions, eq(sessionMessages.sessionId, sessions.id))
    .innerJoin(devices, eq(sessions.deviceId, devices.id));
export type MessageDetails = Awaited<ReturnType<typeof selectMessages>>[number];

/** Newest first. */
export function listMessages(
  db: DatabaseExecutor,
  reader: Reader,
  sessionId: string,
  page: Page,
): Promise<MessageDetails[]> {
  return selectMessages(db)
    .where(
      and(
        readableRun(reader),
        eq(sessionMessages.sessionId, sessionId),
        before(sessionMessages.createdAt, sessionMessages.id, page),
      ),
    )
    .orderBy(desc(sessionMessages.createdAt), desc(sessionMessages.id))
    .limit(page.limit);
}
export async function getMessage(
  db: DatabaseExecutor,
  reader: Reader,
  id: string,
): Promise<MessageDetails | undefined> {
  const [row] = await selectMessages(db).where(
    and(readableRun(reader), eq(sessionMessages.id, id)),
  );
  return row;
}
export async function findMessageByKey(
  db: DatabaseExecutor,
  connectionId: string,
  idempotencyKey: string,
): Promise<{ id: string; bodyDigest: string } | undefined> {
  const [row] = await db
    .select({ id: sessionMessages.id, bodyDigest: sessionMessages.bodyDigest })
    .from(sessionMessages)
    .where(
      and(
        eq(sessionMessages.connectionId, connectionId),
        eq(sessionMessages.idempotencyKey, idempotencyKey),
      ),
    );
  return row;
}
export async function countQueuedMessages(
  db: DatabaseExecutor,
  sessionId: string,
): Promise<number> {
  const [row] = await db
    .select({ queued: count() })
    .from(sessionMessages)
    .where(and(eq(sessionMessages.sessionId, sessionId), isQueued));
  return row?.queued ?? 0;
}
export async function insertMessage(
  tx: DatabaseExecutor,
  input: Pick<
    typeof sessionMessages.$inferInsert,
    | "connectionId"
    | "userId"
    | "sessionId"
    | "idempotencyKey"
    | "body"
    | "bodyDigest"
  > & { ttlSeconds: number },
): Promise<string> {
  const { ttlSeconds, ...values } = input;
  const [row] = await tx
    .insert(sessionMessages)
    .values({
      ...values,
      createdAt: clock,
      expiresAt: sql`${clock} + ${seconds(ttlSeconds)}`,
    })
    .returning({ id: sessionMessages.id });
  if (!row) throw new Error("Message could not be stored");
  return row.id;
}

/**
 * Each message is given out once. Oldest first. A connection never gets its
 * own messages, or their status would say that the session's side read them.
 */
export async function takeMessages(
  tx: DatabaseExecutor,
  sessionId: string,
  { limit, notFrom }: { limit: number; notFrom?: string | undefined },
): Promise<MessageDetails[]> {
  const next = await tx
    .select({ id: sessionMessages.id })
    .from(sessionMessages)
    .where(
      and(
        eq(sessionMessages.sessionId, sessionId),
        notFrom ? ne(sessionMessages.connectionId, notFrom) : undefined,
        isQueued,
      ),
    )
    .orderBy(asc(sessionMessages.createdAt), asc(sessionMessages.id))
    .limit(limit)
    .for("update");
  if (!next.length) return [];
  const ids = next.map(({ id }) => id);
  const taken = await tx
    .update(sessionMessages)
    .set({ status: "retrieved", retrievedAt: clock })
    .where(and(inArray(sessionMessages.id, ids), isQueued))
    .returning({ id: sessionMessages.id });
  if (!taken.length) return [];
  return selectMessages(tx)
    .where(
      inArray(
        sessionMessages.id,
        taken.map(({ id }) => id),
      ),
    )
    .orderBy(asc(sessionMessages.createdAt), asc(sessionMessages.id));
}

/** Withdraws what nobody read yet. */
export async function cancelMessages(
  tx: DatabaseExecutor,
  target: { runId: string } | { deviceId: string } | { connectionId: string },
): Promise<void> {
  const where =
    "runId" in target
      ? eq(sessionMessages.sessionId, target.runId)
      : "connectionId" in target
        ? eq(sessionMessages.connectionId, target.connectionId)
        : inArray(
            sessionMessages.sessionId,
            tx
              .select({ id: sessions.id })
              .from(sessions)
              .where(eq(sessions.deviceId, target.deviceId)),
          );
  // The same order as takeMessages, so that the two cannot deadlock.
  const waiting = await tx
    .select({ id: sessionMessages.id })
    .from(sessionMessages)
    .where(and(where, eq(sessionMessages.status, "queued")))
    .orderBy(asc(sessionMessages.createdAt), asc(sessionMessages.id))
    .for("update");
  if (waiting.length)
    await tx
      .update(sessionMessages)
      .set({ status: "cancelled", cancelledAt: clock })
      .where(
        and(
          inArray(
            sessionMessages.id,
            waiting.map(({ id }) => id),
          ),
          eq(sessionMessages.status, "queued"),
        ),
      );
}
export async function expireMessages(
  db: DatabaseExecutor,
  limit: number,
): Promise<number> {
  const due = db
    .select({ id: sessionMessages.id })
    .from(sessionMessages)
    .where(
      and(
        eq(sessionMessages.status, "queued"),
        lte(sessionMessages.expiresAt, clock),
      ),
    )
    .limit(limit)
    .for("update", { skipLocked: true });
  const rows = await db
    .update(sessionMessages)
    .set({ status: "expired" })
    .where(inArray(sessionMessages.id, due))
    .returning({ id: sessionMessages.id });
  return rows.length;
}
