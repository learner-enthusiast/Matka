import { and, desc, eq, gt, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { deviceAuthRequests as requests } from "../schema/index.ts";
import { clock, seconds, type DatabaseExecutor } from "./executor.ts";

export type DeviceAuthRequestRow = typeof requests.$inferSelect;

/** Frees a human code whose previous request timed out without being polled. */
export async function expireStaleUserCode(
  db: DatabaseExecutor,
  userCodeDigest: string,
): Promise<void> {
  await db
    .update(requests)
    .set({ status: "expired" })
    .where(
      and(
        eq(requests.userCodeDigest, userCodeDigest),
        inArray(requests.status, ["pending", "approved"]),
        lte(requests.expiresAt, clock),
      ),
    );
}

/** Undefined when another active request holds the same human code. */
export async function insertAuthRequest(
  db: DatabaseExecutor,
  input: {
    userCodeDigest: string;
    deviceCodeDigest: string;
    machineId: string;
    machineName: string;
    os: string;
    cliVersion: string;
    ttlSeconds: number;
  },
): Promise<{ expiresAt: Date } | undefined> {
  const { ttlSeconds, ...values } = input;
  const [row] = await db
    .insert(requests)
    .values({ ...values, expiresAt: sql`now() + ${seconds(ttlSeconds)}` })
    .onConflictDoNothing()
    .returning({ expiresAt: requests.expiresAt });
  return row;
}

export async function findPendingByUserCode(
  db: DatabaseExecutor,
  userCodeDigest: string,
): Promise<DeviceAuthRequestRow | undefined> {
  const [row] = await db
    .select()
    .from(requests)
    .where(
      and(
        eq(requests.userCodeDigest, userCodeDigest),
        eq(requests.status, "pending"),
        gt(requests.expiresAt, clock),
      ),
    );
  return row;
}

/** The newest request that used this code. Finished codes may be reused. */
export async function findLatestStatusByUserCode(
  db: DatabaseExecutor,
  userCodeDigest: string,
): Promise<DeviceAuthRequestRow["status"] | undefined> {
  const [row] = await db
    .select({ status: requests.status })
    .from(requests)
    .where(eq(requests.userCodeDigest, userCodeDigest))
    .orderBy(desc(requests.createdAt))
    .limit(1);
  return row?.status;
}

/**
 * Records the first valid decision. This single conditional UPDATE is the
 * arbiter: a concurrent loser re-checks `status` and matches nothing. The
 * deciding user is kept for denials too, as audit metadata.
 */
export async function decidePendingRequest(
  db: DatabaseExecutor,
  input: {
    requestId: string;
    userCodeDigest: string;
    userId: string;
    status: "approved" | "denied";
  },
): Promise<{ machineName: string } | undefined> {
  const [row] = await db
    .update(requests)
    .set({ status: input.status, approvedByUserId: input.userId })
    .where(
      and(
        eq(requests.id, input.requestId),
        eq(requests.userCodeDigest, input.userCodeDigest),
        eq(requests.status, "pending"),
        gt(requests.expiresAt, clock),
      ),
    )
    .returning({ machineName: requests.machineName });
  return row;
}

export async function lockByDeviceCode(
  tx: DatabaseExecutor,
  deviceCodeDigest: string,
): Promise<DeviceAuthRequestRow | undefined> {
  const [row] = await tx
    .select()
    .from(requests)
    .where(eq(requests.deviceCodeDigest, deviceCodeDigest))
    .for("update");
  return row;
}

/** True when the request had passed its deadline and is now expired. */
export async function expireIfOverdue(
  tx: DatabaseExecutor,
  requestId: string,
): Promise<boolean> {
  const rows = await tx
    .update(requests)
    .set({ status: "expired" })
    .where(and(eq(requests.id, requestId), lte(requests.expiresAt, clock)))
    .returning({ id: requests.id });
  return rows.length > 0;
}

/** False when the previous accepted poll was less than an interval ago. */
export async function acceptPoll(
  tx: DatabaseExecutor,
  requestId: string,
  intervalSeconds: number,
): Promise<boolean> {
  const rows = await tx
    .update(requests)
    .set({ lastPolledAt: clock })
    .where(
      and(
        eq(requests.id, requestId),
        or(
          isNull(requests.lastPolledAt),
          lte(
            requests.lastPolledAt,
            sql`${clock} - ${seconds(intervalSeconds)}`,
          ),
        ),
      ),
    )
    .returning({ id: requests.id });
  return rows.length > 0;
}

export async function markRequestConsumed(
  tx: DatabaseExecutor,
  requestId: string,
  deviceId: string,
): Promise<void> {
  await tx
    .update(requests)
    .set({ status: "consumed", deviceId, consumedAt: clock })
    .where(eq(requests.id, requestId));
}

/** Locks the owner's approvals for a machine that are not yet redeemed. */
export async function lockUnredeemedApprovals(
  tx: DatabaseExecutor,
  owner: { userId: string; machineId: string },
): Promise<string[]> {
  const rows = await tx
    .select({ id: requests.id })
    .from(requests)
    .where(
      and(
        eq(requests.approvedByUserId, owner.userId),
        eq(requests.machineId, owner.machineId),
        eq(requests.status, "approved"),
      ),
    )
    .orderBy(requests.id)
    .for("update");
  return rows.map(({ id }) => id);
}

export async function cancelRequests(
  tx: DatabaseExecutor,
  requestIds: readonly string[],
): Promise<void> {
  if (!requestIds.length) return;
  await tx
    .update(requests)
    .set({ status: "cancelled" })
    .where(inArray(requests.id, [...requestIds]));
}
