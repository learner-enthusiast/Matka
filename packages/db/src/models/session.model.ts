import { and, eq, isNull, sql } from "drizzle-orm";
import { sessions } from "../schema/index.ts";
import { clock, type DatabaseExecutor } from "./executor.ts";

export type SessionRow = typeof sessions.$inferSelect;
/** A run is only ever addressed together with its device. */
export type DeviceRun = { deviceId: string; runId: string };

const onDevice = ({ deviceId, runId }: DeviceRun) =>
  and(eq(sessions.id, runId), eq(sessions.deviceId, deviceId));

export async function lockRun(
  tx: DatabaseExecutor,
  run: DeviceRun,
): Promise<SessionRow | undefined> {
  const [row] = await tx
    .select()
    .from(sessions)
    .where(onDevice(run))
    .for("update");
  return row;
}

/** Undefined when the ID is taken, whichever device has it. */
export async function insertRun(
  tx: DatabaseExecutor,
  run: Pick<
    typeof sessions.$inferInsert,
    | "id"
    | "deviceId"
    | "agent"
    | "agentSessionId"
    | "status"
    | "startedAt"
    | "lastEventAt"
  >,
): Promise<SessionRow | undefined> {
  const [row] = await tx
    .insert(sessions)
    .values(run)
    .onConflictDoNothing()
    .returning();
  return row;
}

/** Applies what newly stored events say about the session. */
export async function projectRun(
  tx: DatabaseExecutor,
  run: DeviceRun,
  state: {
    status: SessionRow["status"];
    lastEventAt: Date;
    endedAt?: Date | undefined;
  },
): Promise<void> {
  await tx
    .update(sessions)
    .set({
      status: state.status,
      // Events are ordered by sequence, so an older time can come later.
      lastEventAt: sql`greatest(${sessions.lastEventAt}, ${state.lastEventAt.toISOString()}::timestamptz)`,
      ...(state.endedAt ? { endedAt: state.endedAt } : {}),
    })
    .where(onDevice(run));
}

/** Keeps the first end. False when this device has no such run. */
export async function endRunTracking(
  tx: DatabaseExecutor,
  run: DeviceRun,
  end: { endedAt: Date; reason: string },
): Promise<boolean> {
  const rows = await tx
    .update(sessions)
    .set({
      endReason: sql`CASE WHEN ${sessions.trackingEndedAt} IS NULL THEN ${end.reason} ELSE ${sessions.endReason} END`,
      trackingEndedAt: sql`coalesce(${sessions.trackingEndedAt}, ${end.endedAt.toISOString()}::timestamptz)`,
    })
    .where(onDevice(run))
    .returning({ id: sessions.id });
  return rows.length > 0;
}

/** For a machine that loses its access and so cannot end its runs itself. */
export async function endDeviceTracking(
  tx: DatabaseExecutor,
  deviceId: string,
  reason: string,
): Promise<void> {
  await tx
    .update(sessions)
    .set({ trackingEndedAt: clock, endReason: reason })
    .where(
      and(eq(sessions.deviceId, deviceId), isNull(sessions.trackingEndedAt)),
    );
}
