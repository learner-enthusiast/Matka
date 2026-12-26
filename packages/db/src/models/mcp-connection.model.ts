import { and, count, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import {
  devices,
  mcpAssignments,
  mcpAudit,
  mcpConnections,
  sessions,
} from "../schema/index.ts";
import { before, position, type Page } from "./cursor.ts";
import { clock, seconds, type DatabaseExecutor } from "./executor.ts";
import { activeConnection } from "./reader.ts";

export type McpConnectionRow = typeof mcpConnections.$inferSelect;
export type OwnedConnection = { userId: string; connectionId: string };
type AssignmentRow = typeof mcpAssignments.$inferSelect;

const owned = ({ userId, connectionId }: OwnedConnection) =>
  and(eq(mcpConnections.id, connectionId), eq(mcpConnections.userId, userId));

export async function insertConnection(
  tx: DatabaseExecutor,
  input: Pick<
    typeof mcpConnections.$inferInsert,
    | "userId"
    | "name"
    | "clientKind"
    | "oauthClientId"
    | "oauthApplicationId"
    | "scopes"
    | "allDevices"
  > & { ttlSeconds: number },
): Promise<McpConnectionRow> {
  const { ttlSeconds, ...values } = input;
  const [row] = await tx
    .insert(mcpConnections)
    .values({
      ...values,
      createdAt: sql`now()`,
      expiresAt: sql`${clock} + ${seconds(ttlSeconds)}`,
    })
    .returning();
  if (!row) throw new Error("Connection could not be stored");
  return row;
}

/** Holds back other changes to one person's set of connections. */
export const lockConnections = (tx: DatabaseExecutor, userId: string) =>
  tx.execute(
    sql`SELECT pg_advisory_xact_lock(hashtextextended(${"mcp:" + userId}, 0))`,
  );
export async function countActiveConnections(
  db: DatabaseExecutor,
  userId: string,
): Promise<number> {
  const [row] = await db
    .select({ active: count() })
    .from(mcpConnections)
    .where(and(eq(mcpConnections.userId, userId), activeConnection));
  return row?.active ?? 0;
}

const state = sql<"active" | "expired" | "revoked">`CASE
  WHEN ${mcpConnections.revokedAt} IS NOT NULL THEN 'revoked'
  WHEN ${mcpConnections.expiresAt} <= clock_timestamp() THEN 'expired'
  ELSE 'active' END`;
/** Newest first. Long-ended ones stay for the record. */
export function listConnections(
  db: DatabaseExecutor,
  userId: string,
  connectionId?: string,
) {
  return db
    .select({ connection: mcpConnections, state })
    .from(mcpConnections)
    .where(
      and(
        eq(mcpConnections.userId, userId),
        connectionId ? eq(mcpConnections.id, connectionId) : undefined,
      ),
    )
    .orderBy(desc(mcpConnections.createdAt), desc(mcpConnections.id))
    .limit(100);
}

/** The active connection of exactly this person and OAuth client. */
export async function useConnection(
  db: DatabaseExecutor,
  client: { userId: string; oauthClientId: string },
): Promise<McpConnectionRow | undefined> {
  const [row] = await db
    .update(mcpConnections)
    .set({ lastUsedAt: clock })
    .where(
      and(
        eq(mcpConnections.oauthClientId, client.oauthClientId),
        eq(mcpConnections.userId, client.userId),
        activeConnection,
      ),
    )
    .returning();
  return row;
}

/** Why a person's agent has no access any more, if it ever had any. */
export async function endedConnection(
  db: DatabaseExecutor,
  client: { userId: string; oauthClientId: string },
): Promise<"expired" | "revoked" | undefined> {
  const [row] = await db
    .select({ state })
    .from(mcpConnections)
    .where(
      and(
        eq(mcpConnections.oauthClientId, client.oauthClientId),
        eq(mcpConnections.userId, client.userId),
      ),
    );
  return row && row.state !== "active" ? row.state : undefined;
}

/**
 * Taken before any device, run or question. A change waits for the revocation
 * of its own connection, or is finished before it.
 */
export async function lockActiveConnection(
  tx: DatabaseExecutor,
  connection: OwnedConnection,
): Promise<McpConnectionRow | undefined> {
  await tx
    .select({ id: mcpConnections.id })
    .from(mcpConnections)
    .where(owned(connection))
    .for("no key update");
  // Read again, because waiting for the lock takes time.
  const [row] = await tx
    .select()
    .from(mcpConnections)
    .where(and(owned(connection), activeConnection));
  return row;
}

export async function updateConnection(
  tx: DatabaseExecutor,
  connection: OwnedConnection,
  values: { scopes: string[]; allDevices: boolean },
): Promise<void> {
  await tx.update(mcpConnections).set(values).where(owned(connection));
}

/** Keeps the first time. Undefined for unknown and foreign connections. */
export async function revokeConnection(
  tx: DatabaseExecutor,
  connection: OwnedConnection,
): Promise<McpConnectionRow | undefined> {
  const [row] = await tx
    .update(mcpConnections)
    .set({
      revokedAt: sql`coalesce(${mcpConnections.revokedAt}, clock_timestamp())`,
    })
    .where(owned(connection))
    .returning();
  return row;
}

export function listAssignments(
  db: DatabaseExecutor,
  connectionIds: readonly string[],
): Promise<AssignmentRow[]> {
  return db
    .select()
    .from(mcpAssignments)
    .where(
      and(
        inArray(mcpAssignments.connectionId, [...connectionIds]),
        isNull(mcpAssignments.removedAt),
      ),
    )
    .orderBy(mcpAssignments.createdAt, mcpAssignments.id);
}
export async function removeAssignments(
  tx: DatabaseExecutor,
  ids: readonly string[],
): Promise<void> {
  if (ids.length)
    await tx
      .update(mcpAssignments)
      .set({ removedAt: clock })
      .where(inArray(mcpAssignments.id, [...ids]));
}
export async function insertAssignments(
  tx: DatabaseExecutor,
  rows: readonly Pick<
    typeof mcpAssignments.$inferInsert,
    "connectionId" | "userId" | "deviceId" | "sessionId" | "futureRuns"
  >[],
): Promise<void> {
  if (rows.length)
    await tx
      .insert(mcpAssignments)
      .values(rows.map((row) => ({ ...row, createdAt: clock })));
}

/** Which of these a person owns, with the machine of each run. */
export async function ownedTargets(
  db: DatabaseExecutor,
  userId: string,
  ids: { deviceIds: readonly string[]; sessionIds: readonly string[] },
) {
  const [machines, runs] = [
    await db
      .select({ deviceId: devices.id })
      .from(devices)
      .where(
        and(
          eq(devices.userId, userId),
          inArray(devices.id, [...ids.deviceIds]),
        ),
      ),
    await db
      .select({ sessionId: sessions.id, deviceId: devices.id })
      .from(sessions)
      .innerJoin(devices, eq(sessions.deviceId, devices.id))
      .where(
        and(
          eq(devices.userId, userId),
          inArray(sessions.id, [...ids.sessionIds]),
        ),
      ),
  ];
  return { machines, runs };
}

/** False when this very thing is recorded already. */
export async function insertMcpAudit(
  tx: DatabaseExecutor,
  row: Omit<typeof mcpAudit.$inferInsert, "id" | "createdAt">,
): Promise<boolean> {
  const rows = await tx
    .insert(mcpAudit)
    .values({ ...row, createdAt: sql`clock_timestamp()` })
    .onConflictDoNothing()
    .returning({ id: mcpAudit.id });
  return rows.length > 0;
}
export function listMcpAudit(db: DatabaseExecutor, userId: string, page: Page) {
  return db
    .select({
      audit: mcpAudit,
      connectionName: mcpConnections.name,
      position: position(mcpAudit.createdAt),
    })
    .from(mcpAudit)
    .innerJoin(mcpConnections, eq(mcpAudit.connectionId, mcpConnections.id))
    .where(
      and(
        eq(mcpAudit.userId, userId),
        before(mcpAudit.createdAt, mcpAudit.id, page),
      ),
    )
    .orderBy(desc(mcpAudit.createdAt), desc(mcpAudit.id))
    .limit(page.limit);
}
export type McpAuditDetails = Awaited<ReturnType<typeof listMcpAudit>>[number];

/** Requests that a connection passed to the person, among these. */
export async function escalatedAmong(
  db: DatabaseExecutor,
  userId: string,
  ids: readonly string[],
): Promise<string[]> {
  if (!ids.length) return [];
  const rows = await db
    .selectDistinct({ id: mcpAudit.pendingInputId })
    .from(mcpAudit)
    .where(
      and(
        eq(mcpAudit.userId, userId),
        eq(mcpAudit.action, "escalate"),
        eq(mcpAudit.outcome, "recorded"),
        inArray(mcpAudit.pendingInputId, [...ids]),
      ),
    );
  return rows.flatMap(({ id }) => (id ? [id] : []));
}
