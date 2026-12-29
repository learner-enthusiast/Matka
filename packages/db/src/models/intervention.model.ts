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
  sql,
  type SQL,
} from "drizzle-orm";
import {
  approvalAudit,
  devices,
  pendingInputs,
  sessions,
} from "../schema/index.ts";
import type {
  PendingInputAnswer,
  PendingInputRequest,
} from "../schema/types.ts";
import { before, position, type Page } from "./cursor.ts";
import { clock, seconds, type DatabaseExecutor } from "./executor.ts";
import { readableRun, type Reader } from "./reader.ts";

export type InterventionRow = typeof pendingInputs.$inferSelect;
export type AuditRow = typeof approvalAudit.$inferSelect;
export type NewAudit = Pick<
  typeof approvalAudit.$inferInsert,
  "pendingInputId" | "actorType" | "actorUserId" | "action" | "metadata"
>;

const isOpen = and(
  eq(pendingInputs.status, "waiting"),
  gt(pendingInputs.expiresAt, clock),
);

/** A place for a message that nobody asked for, not a question. */
const isPrompt = sql<boolean>`(${pendingInputs.request}->'context'->>'kind' = 'prompt')`;

export async function insertAudit(
  tx: DatabaseExecutor,
  rows: readonly NewAudit[],
): Promise<void> {
  if (rows.length)
    await tx
      .insert(approvalAudit)
      // The time of the change, not of the start of the transaction.
      .values(rows.map((row) => ({ ...row, createdAt: clock })));
}

export async function countOpenInterventions(
  db: DatabaseExecutor,
  deviceId: string,
  kind: "asked" | "prompt",
): Promise<number> {
  const [row] = await db
    .select({ open: count() })
    .from(pendingInputs)
    .innerJoin(sessions, eq(pendingInputs.sessionId, sessions.id))
    .where(
      and(
        eq(sessions.deviceId, deviceId),
        isOpen,
        kind === "prompt" ? isPrompt : sql`NOT ${isPrompt}`,
      ),
    );
  return row?.open ?? 0;
}

/** Undefined when the ID is taken, whoever has it. */
export async function insertIntervention(
  tx: DatabaseExecutor,
  input: {
    id: string;
    sessionId: string;
    type: InterventionRow["type"];
    request: PendingInputRequest;
    ttlSeconds: number;
  },
): Promise<InterventionRow | undefined> {
  const { ttlSeconds, ...row } = input;
  const [created] = await tx
    .insert(pendingInputs)
    .values({
      ...row,
      createdAt: sql`now()`,
      expiresAt: sql`${clock} + ${seconds(ttlSeconds)}`,
    })
    .onConflictDoNothing()
    .returning();
  return created;
}

/** Finds the device and run to lock, which come before the question. */
export async function findOwnedIntervention(
  db: DatabaseExecutor,
  target: { id: string } & ({ reader: Reader } | { deviceId: string }),
): Promise<{ deviceId: string; runId: string } | undefined> {
  const [row] = await db
    .select({ deviceId: sessions.deviceId, runId: sessions.id })
    .from(pendingInputs)
    .innerJoin(sessions, eq(pendingInputs.sessionId, sessions.id))
    .innerJoin(devices, eq(sessions.deviceId, devices.id))
    .where(
      and(
        eq(pendingInputs.id, target.id),
        "reader" in target
          ? readableRun(target.reader)
          : eq(sessions.deviceId, target.deviceId),
      ),
    );
  return row;
}

export async function lockIntervention(
  tx: DatabaseExecutor,
  target: { id: string; runId: string },
): Promise<(InterventionRow & { overdue: boolean }) | undefined> {
  const [row] = await tx
    .select()
    .from(pendingInputs)
    .where(
      and(
        eq(pendingInputs.id, target.id),
        eq(pendingInputs.sessionId, target.runId),
      ),
    )
    .for("update");
  if (!row) return undefined;
  // Read after the lock was granted, because waiting for it takes time.
  const [time] = await tx
    .select({
      overdue: sql<boolean>`${pendingInputs.expiresAt} <= ${clock}`,
    })
    .from(pendingInputs)
    .where(eq(pendingInputs.id, target.id));
  return { ...row, overdue: time?.overdue ?? true };
}

/** False when it expired in the last moment. */
export async function recordAnswer(
  tx: DatabaseExecutor,
  id: string,
  answer: PendingInputAnswer,
  by: {
    userId: string;
    responderType: "human" | "supervisor";
    via: "web" | "supervisor";
  },
): Promise<boolean> {
  const rows = await tx
    .update(pendingInputs)
    .set({
      status: "answered",
      answer,
      answeredByUserId: by.userId,
      responderType: by.responderType,
      answeredVia: by.via,
      answeredAt: clock,
    })
    .where(and(eq(pendingInputs.id, id), isOpen))
    .returning({ id: pendingInputs.id });
  return rows.length > 0;
}

export async function recordAttempt(
  tx: DatabaseExecutor,
  id: string,
): Promise<void> {
  await tx
    .update(pendingInputs)
    .set({ deliveryAttempts: sql`${pendingInputs.deliveryAttempts} + 1` })
    .where(eq(pendingInputs.id, id));
}

/** Keeps the first time of each step. */
export async function recordProgress(
  tx: DatabaseExecutor,
  id: string,
  step: "received" | "handed_off",
): Promise<void> {
  await tx
    .update(pendingInputs)
    .set({
      receivedAt: sql`coalesce(${pendingInputs.receivedAt}, clock_timestamp())`,
      ...(step === "handed_off"
        ? {
            handedOffAt: sql`coalesce(${pendingInputs.handedOffAt}, clock_timestamp())`,
          }
        : {}),
    })
    .where(and(eq(pendingInputs.id, id), eq(pendingInputs.status, "answered")));
}

const cancellation = { status: "cancelled", cancelledAt: clock } as const;

/** Cancels what nobody answered yet and returns its IDs. */
export async function cancelWaiting(
  tx: DatabaseExecutor,
  target: { id: string } | { runId: string } | { deviceId: string },
): Promise<{ id: string; sessionId: string }[]> {
  const where: SQL =
    "id" in target
      ? eq(pendingInputs.id, target.id)
      : "runId" in target
        ? eq(pendingInputs.sessionId, target.runId)
        : inArray(
            pendingInputs.sessionId,
            tx
              .select({ id: sessions.id })
              .from(sessions)
              .where(eq(sessions.deviceId, target.deviceId)),
          );
  return tx
    .update(pendingInputs)
    .set(cancellation)
    .where(and(where, eq(pendingInputs.status, "waiting")))
    .returning({ id: pendingInputs.id, sessionId: pendingInputs.sessionId });
}

/** Skips what another transaction is just deciding. */
export async function expireOverdue(
  tx: DatabaseExecutor,
  limit: number,
): Promise<{ id: string; sessionId: string }[]> {
  const due = tx
    .select({ id: pendingInputs.id })
    .from(pendingInputs)
    .where(
      and(
        eq(pendingInputs.status, "waiting"),
        lte(pendingInputs.expiresAt, clock),
      ),
    )
    .orderBy(asc(pendingInputs.expiresAt))
    .limit(limit)
    .for("update", { skipLocked: true });
  return tx
    .update(pendingInputs)
    .set({ status: "expired" })
    .where(inArray(pendingInputs.id, due))
    .returning({ id: pendingInputs.id, sessionId: pendingInputs.sessionId });
}

export async function markExpired(
  tx: DatabaseExecutor,
  id: string,
): Promise<void> {
  await tx
    .update(pendingInputs)
    .set({ status: "expired" })
    .where(and(eq(pendingInputs.id, id), eq(pendingInputs.status, "waiting")));
}

export function ownersOfRuns(
  db: DatabaseExecutor,
  runIds: readonly string[],
): Promise<{ runId: string; deviceId: string; userId: string }[]> {
  return db
    .select({
      runId: sessions.id,
      deviceId: sessions.deviceId,
      userId: devices.userId,
    })
    .from(sessions)
    .innerJoin(devices, eq(sessions.deviceId, devices.id))
    .where(inArray(sessions.id, [...runIds]));
}

/** Whether it is settled that an answer was not, or may not have been, given. */
export async function hasFate(
  db: DatabaseExecutor,
  id: string,
): Promise<boolean> {
  const rows = await db
    .select({ id: approvalAudit.id })
    .from(approvalAudit)
    .where(
      and(
        eq(approvalAudit.pendingInputId, id),
        inArray(approvalAudit.action, ["rejected", "delivery_uncertain"]),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

/** The last thing that a machine or the server said about its fate. */
const fate = sql<{
  action: AuditRow["action"];
  metadata: Record<string, unknown>;
} | null>`(
  SELECT jsonb_build_object('action', a.action, 'metadata', a.metadata)
  FROM ${approvalAudit} a
  WHERE a.pending_input_id = ${pendingInputs.id}
    AND a.action IN ('cancelled', 'rejected', 'delivery_uncertain')
  ORDER BY a.created_at DESC LIMIT 1
)`;
const details = {
  input: pendingInputs,
  overdue: sql<boolean>`${pendingInputs.expiresAt} <= clock_timestamp()`,
  now: sql<string>`to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`,
  fate,
  agent: sessions.agent,
  agentSessionId: sessions.agentSessionId,
  trackingEndedAt: sessions.trackingEndedAt,
  machine: {
    id: devices.id,
    name: devices.name,
    revokedAt: devices.revokedAt,
  },
};
const selectDetails = (db: DatabaseExecutor) =>
  db
    .select({ ...details, position: position(pendingInputs.createdAt) })
    .from(pendingInputs)
    .innerJoin(sessions, eq(pendingInputs.sessionId, sessions.id))
    .innerJoin(devices, eq(sessions.deviceId, devices.id));
export type InterventionDetails = Awaited<
  ReturnType<typeof selectDetails>
>[number];

export function listInterventions(
  db: DatabaseExecutor,
  reader: Reader,
  filter: { open: boolean; sessionId?: string | undefined },
  page: Page,
): Promise<InterventionDetails[]> {
  return selectDetails(db)
    .where(
      and(
        readableRun(reader),
        filter.sessionId
          ? eq(pendingInputs.sessionId, filter.sessionId)
          : undefined,
        filter.open ? isOpen : undefined,
        // Those that nobody used are shown with their session instead.
        sql`(${pendingInputs.answer} IS NOT NULL OR NOT ${isPrompt})`,
        before(pendingInputs.createdAt, pendingInputs.id, page),
      ),
    )
    .orderBy(desc(pendingInputs.createdAt), desc(pendingInputs.id))
    .limit(page.limit);
}

export async function getIntervention(
  db: DatabaseExecutor,
  reader: Reader,
  id: string,
): Promise<InterventionDetails | undefined> {
  const [row] = await selectDetails(db).where(
    and(readableRun(reader), eq(pendingInputs.id, id)),
  );
  return row;
}

/** Everything about a delivery, for the machine that owns the question. */
export async function lockDelivery(
  tx: DatabaseExecutor,
  target: { deviceId: string; id: string; commandSeconds: number },
): Promise<
  | {
      input: InterventionRow;
      tracking: boolean;
      overdue: boolean;
      /** Long enough that nobody waits for it any more, or expects it. */
      lapsed: boolean;
    }
  | undefined
> {
  const [row] = await tx
    .select({
      input: pendingInputs,
      tracking: sql<boolean>`${isNull(sessions.trackingEndedAt)}`,
      overdue: details.overdue,
      lapsed: sql<boolean>`(
        ${pendingInputs.expiresAt} + interval '5 seconds' <= clock_timestamp()
        OR (${pendingInputs.answer}->'metadata'->'decision'->>'kind' = 'command'
          AND ${pendingInputs.answeredAt} + ${seconds(target.commandSeconds)} <= clock_timestamp())
      )`,
    })
    .from(pendingInputs)
    .innerJoin(sessions, eq(pendingInputs.sessionId, sessions.id))
    .where(
      and(
        eq(pendingInputs.id, target.id),
        eq(sessions.deviceId, target.deviceId),
      ),
    )
    .for("update", { of: pendingInputs });
  return row;
}

const undelivered = and(
  eq(pendingInputs.status, "answered"),
  gt(pendingInputs.expiresAt, clock),
  isNull(pendingInputs.receivedAt),
  isNull(sessions.trackingEndedAt),
  isNull(devices.revokedAt),
  sql`NOT EXISTS (
    SELECT 1 FROM ${approvalAudit} a
    WHERE a.pending_input_id = ${pendingInputs.id}
      AND a.action IN ('rejected', 'delivery_uncertain'))`,
);
/**
 * Answers that were committed and that their machine has not confirmed yet.
 * This is the outbox: the answer and its delivery are one row, so neither can
 * exist without the other. Oldest first, and only while they are of use.
 */
export function listUndelivered(
  db: DatabaseExecutor,
  target: { deviceId: string } | { olderThanSeconds: number },
  limit: number,
): Promise<{ deviceId: string; id: string }[]> {
  return db
    .select({ deviceId: sessions.deviceId, id: pendingInputs.id })
    .from(pendingInputs)
    .innerJoin(sessions, eq(pendingInputs.sessionId, sessions.id))
    .innerJoin(devices, eq(sessions.deviceId, devices.id))
    .where(
      and(
        undelivered,
        "deviceId" in target
          ? eq(sessions.deviceId, target.deviceId)
          : lte(
              pendingInputs.answeredAt,
              sql`${clock} - ${seconds(target.olderThanSeconds)}`,
            ),
      ),
    )
    .orderBy(asc(pendingInputs.answeredAt))
    .limit(limit);
}
export async function isUndelivered(
  db: DatabaseExecutor,
  target: { deviceId: string; id: string },
): Promise<boolean> {
  const rows = await db
    .select({ id: pendingInputs.id })
    .from(pendingInputs)
    .innerJoin(sessions, eq(pendingInputs.sessionId, sessions.id))
    .innerJoin(devices, eq(sessions.deviceId, devices.id))
    .where(
      and(
        undelivered,
        eq(pendingInputs.id, target.id),
        eq(sessions.deviceId, target.deviceId),
      ),
    );
  return rows.length > 0;
}

export function listAudit(db: DatabaseExecutor, userId: string, page: Page) {
  return db
    .select({
      audit: approvalAudit,
      kind: pendingInputs.type,
      answer: pendingInputs.answer,
      sessionId: sessions.id,
      agent: sessions.agent,
      machine: details.machine,
      position: position(approvalAudit.createdAt),
    })
    .from(approvalAudit)
    .innerJoin(
      pendingInputs,
      eq(approvalAudit.pendingInputId, pendingInputs.id),
    )
    .innerJoin(sessions, eq(pendingInputs.sessionId, sessions.id))
    .innerJoin(devices, eq(sessions.deviceId, devices.id))
    .where(
      and(
        eq(devices.userId, userId),
        sql`(NOT ${isPrompt} OR (${pendingInputs.answer} IS NOT NULL AND ${approvalAudit.action} <> 'requested'))`,
        before(approvalAudit.createdAt, approvalAudit.id, page),
      ),
    )
    .orderBy(desc(approvalAudit.createdAt), desc(approvalAudit.id))
    .limit(page.limit);
}
export type AuditDetails = Awaited<ReturnType<typeof listAudit>>[number];
