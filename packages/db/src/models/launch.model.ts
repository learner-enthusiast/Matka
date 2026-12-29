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
  or,
  sql,
} from "drizzle-orm";
import { deviceCommands, devices } from "../schema/index.ts";
import { before, position, type Page } from "./cursor.ts";
import { clock, seconds, type DatabaseExecutor } from "./executor.ts";
import { readableDevice, startableDevice, type Reader } from "./reader.ts";

export type LaunchRow = typeof deviceCommands.$inferSelect;
type Target = { deviceId: string; id: string };

/** Reached the machine, or may have, and its end is not known yet. */
const underWay = ["received", "starting", "unconfirmed"];
const open = inArray(deviceCommands.state, ["requested", ...underWay]);
const overdue = sql<boolean>`${deviceCommands.expiresAt} <= clock_timestamp()`;
const onDevice = ({ deviceId, id }: Target) =>
  and(eq(deviceCommands.id, id), eq(deviceCommands.deviceId, deviceId));

/** Undefined when this key was used before for the same machine. */
export async function insertLaunch(
  tx: DatabaseExecutor,
  input: Pick<
    typeof deviceCommands.$inferInsert,
    | "userId"
    | "deviceId"
    | "connectionId"
    | "kind"
    | "agent"
    | "idempotencyKey"
    | "requestDigest"
    | "request"
    | "project"
    | "targetId"
    | "sessionId"
    | "promptState"
  > & { ttlSeconds: number },
): Promise<LaunchRow | undefined> {
  const { ttlSeconds, ...row } = input;
  const [created] = await tx
    .insert(deviceCommands)
    .values({
      ...row,
      createdAt: sql`now()`,
      expiresAt: sql`${clock} + ${seconds(ttlSeconds)}`,
    })
    .onConflictDoNothing()
    .returning();
  return created;
}

export async function findLaunchByKey(
  db: DatabaseExecutor,
  key: { userId: string; deviceId: string; idempotencyKey: string },
): Promise<LaunchRow | undefined> {
  const [row] = await db
    .select()
    .from(deviceCommands)
    .where(
      and(
        eq(deviceCommands.userId, key.userId),
        eq(deviceCommands.deviceId, key.deviceId),
        eq(deviceCommands.idempotencyKey, key.idempotencyKey),
      ),
    );
  return row;
}

export async function countOpenLaunches(
  db: DatabaseExecutor,
  deviceId: string,
): Promise<number> {
  const [row] = await db
    .select({ open: count() })
    .from(deviceCommands)
    .where(and(eq(deviceCommands.deviceId, deviceId), open));
  return row?.open ?? 0;
}

export async function lockLaunch(
  tx: DatabaseExecutor,
  target: Target,
): Promise<(LaunchRow & { overdue: boolean; validForMs: number }) | undefined> {
  const [row] = await tx
    .select()
    .from(deviceCommands)
    .where(onDevice(target))
    .for("update");
  if (!row) return undefined;
  // Read after the lock was granted, because waiting for it takes time.
  const [time] = await tx
    .select({
      overdue,
      validForMs: sql<number>`(extract(epoch FROM ${deviceCommands.expiresAt} - clock_timestamp()) * 1000)::int`,
    })
    .from(deviceCommands)
    .where(onDevice(target));
  return {
    ...row,
    overdue: time?.overdue ?? true,
    validForMs: time?.validForMs ?? 0,
  };
}

export async function recordLaunchAttempt(
  tx: DatabaseExecutor,
  id: string,
): Promise<void> {
  await tx
    .update(deviceCommands)
    .set({ deliveryAttempts: sql`${deviceCommands.deliveryAttempts} + 1` })
    .where(eq(deviceCommands.id, id));
}

/** The caller holds the lock and decided that this step may follow. */
export async function advanceLaunch(
  tx: DatabaseExecutor,
  id: string,
  change: {
    state: string;
    /** Nothing more is expected. */
    final: boolean;
    reason?: string | null;
    promptState?: string;
    sessionId?: string;
  },
): Promise<void> {
  const { final, ...values } = change;
  await tx
    .update(deviceCommands)
    .set({
      ...values,
      ...{ request: null, updatedAt: clock },
      ...(change.state === "received" ? { receivedAt: clock } : {}),
      finishedAt: final
        ? sql`coalesce(${deviceCommands.finishedAt}, clock_timestamp())`
        : null,
    })
    .where(eq(deviceCommands.id, id));
}

type Closed = { id: string; userId: string; deviceId: string };
const closed = {
  id: deviceCommands.id,
  userId: deviceCommands.userId,
  deviceId: deviceCommands.deviceId,
};
const over = { request: null, updatedAt: clock, finishedAt: clock } as const;

/** Requests that no machine took in time. Skips what is being decided. */
export async function expireLaunches(
  tx: DatabaseExecutor,
  limit: number,
): Promise<Closed[]> {
  const due = tx
    .select({ id: deviceCommands.id })
    .from(deviceCommands)
    .where(
      and(
        eq(deviceCommands.state, "requested"),
        lte(deviceCommands.expiresAt, clock),
      ),
    )
    .orderBy(asc(deviceCommands.expiresAt))
    .limit(limit)
    .for("update", { skipLocked: true });
  return tx
    .update(deviceCommands)
    .set({ ...over, state: "expired" })
    .where(inArray(deviceCommands.id, due))
    .returning(closed);
}

/** Requests whose machine took them and then said nothing for long. */
export async function abandonLaunches(
  tx: DatabaseExecutor,
  after: { startingSeconds: number; unconfirmedSeconds: number },
  limit: number,
): Promise<Closed[]> {
  const silentFor = (time: number) =>
    lte(deviceCommands.updatedAt, sql`${clock} - ${seconds(time)}`);
  const due = tx
    .select({ id: deviceCommands.id })
    .from(deviceCommands)
    .where(
      or(
        and(
          inArray(deviceCommands.state, ["received", "starting"]),
          silentFor(after.startingSeconds),
        ),
        and(
          eq(deviceCommands.state, "unconfirmed"),
          silentFor(after.unconfirmedSeconds),
        ),
      ),
    )
    .limit(limit)
    .for("update", { skipLocked: true });
  return tx
    .update(deviceCommands)
    .set({ ...over, state: "uncertain" })
    .where(inArray(deviceCommands.id, due))
    .returning(closed);
}

/** The machine lost its access, so nobody will report what became of them. */
export async function closeDeviceLaunches(
  tx: DatabaseExecutor,
  deviceId: string,
  reason: string,
): Promise<void> {
  await tx
    .update(deviceCommands)
    .set({
      ...{ ...over, reason },
      state: sql`CASE WHEN ${deviceCommands.state} = 'requested' THEN 'cancelled' ELSE 'uncertain' END`,
    })
    .where(and(eq(deviceCommands.deviceId, deviceId), open));
}

const selectLaunches = (db: DatabaseExecutor) =>
  db
    .select({
      launch: deviceCommands,
      overdue,
      machine: {
        id: devices.id,
        name: devices.name,
        revokedAt: devices.revokedAt,
      },
      position: position(deviceCommands.createdAt),
    })
    .from(deviceCommands)
    .innerJoin(devices, eq(deviceCommands.deviceId, devices.id));
export type LaunchDetails = Awaited<ReturnType<typeof selectLaunches>>[number];

/** A connected agent sees only what it asked for itself. */
const readable = (reader: Reader) =>
  and(
    readableDevice(reader),
    typeof reader === "string"
      ? undefined
      : eq(deviceCommands.connectionId, reader.connectionId),
  );

export async function getLaunch(
  db: DatabaseExecutor,
  reader: Reader,
  id: string,
): Promise<LaunchDetails | undefined> {
  const [row] = await selectLaunches(db).where(
    and(readable(reader), eq(deviceCommands.id, id)),
  );
  return row;
}

export function listLaunches(
  db: DatabaseExecutor,
  reader: Reader,
  filter: { deviceId?: string | undefined },
  page: Page,
): Promise<LaunchDetails[]> {
  return selectLaunches(db)
    .where(
      and(
        readable(reader),
        filter.deviceId
          ? eq(deviceCommands.deviceId, filter.deviceId)
          : undefined,
        before(deviceCommands.createdAt, deviceCommands.id, page),
      ),
    )
    .orderBy(desc(deviceCommands.createdAt), desc(deviceCommands.id))
    .limit(page.limit);
}

/** Of these requests, the one whose agent has this session, if it may know. */
export async function findLaunchOfSession(
  db: DatabaseExecutor,
  reader: Reader,
  sessionId: string,
  among: readonly string[],
): Promise<string | undefined> {
  if (!among.length) return undefined;
  const [row] = await db
    .select({ id: deviceCommands.id })
    .from(deviceCommands)
    .innerJoin(devices, eq(deviceCommands.deviceId, devices.id))
    .where(
      and(
        readable(reader),
        eq(deviceCommands.sessionId, sessionId),
        inArray(deviceCommands.id, [...among]),
        inArray(deviceCommands.kind, ["start", "resume"]),
        eq(deviceCommands.state, "running"),
      ),
    )
    .orderBy(desc(deviceCommands.createdAt))
    .limit(1);
  return row?.id;
}

const undelivered = and(
  eq(deviceCommands.state, "requested"),
  gt(deviceCommands.expiresAt, clock),
  isNull(devices.revokedAt),
);
/** The outbox: the request and its delivery are one row. */
export function listUndeliveredLaunches(
  db: DatabaseExecutor,
  target: { deviceId: string } | { olderThanSeconds: number },
  limit: number,
): Promise<Target[]> {
  return db
    .select({ deviceId: deviceCommands.deviceId, id: deviceCommands.id })
    .from(deviceCommands)
    .innerJoin(devices, eq(deviceCommands.deviceId, devices.id))
    .where(
      and(
        undelivered,
        "deviceId" in target
          ? eq(deviceCommands.deviceId, target.deviceId)
          : lte(
              deviceCommands.createdAt,
              sql`${clock} - ${seconds(target.olderThanSeconds)}`,
            ),
      ),
    )
    .orderBy(asc(deviceCommands.createdAt))
    .limit(limit);
}
export async function isUndeliveredLaunch(
  db: DatabaseExecutor,
  target: Target,
): Promise<boolean> {
  const rows = await db
    .select({ id: deviceCommands.id })
    .from(deviceCommands)
    .innerJoin(devices, eq(deviceCommands.deviceId, devices.id))
    .where(and(undelivered, onDevice(target)));
  return rows.length > 0;
}

/** Machines where this reader may start agents, as far as they allow it. */
export function listStartableDevices(
  db: DatabaseExecutor,
  reader: Reader,
): Promise<Pick<typeof devices.$inferSelect, "id" | "name" | "revokedAt">[]> {
  return db
    .select({
      id: devices.id,
      name: devices.name,
      revokedAt: devices.revokedAt,
    })
    .from(devices)
    .where(and(startableDevice(reader), isNull(devices.revokedAt)))
    .orderBy(asc(devices.name), asc(devices.id));
}
