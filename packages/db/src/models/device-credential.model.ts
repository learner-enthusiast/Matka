import { and, eq, gt, inArray, isNull, ne, sql } from "drizzle-orm";
import { deviceCredentials, devices } from "../schema/index.ts";
import { clock, seconds, type DatabaseExecutor } from "./executor.ts";

/** Usable right now: not revoked, not expired, on a device not revoked. */
export const activeCredential = (
  credential: { digest: string } | { id: string },
) =>
  and(
    "digest" in credential
      ? eq(deviceCredentials.tokenDigest, credential.digest)
      : eq(deviceCredentials.id, credential.id),
    isNull(deviceCredentials.revokedAt),
    gt(deviceCredentials.expiresAt, clock),
    isNull(devices.revokedAt),
  );

export async function findActiveCredential(
  db: DatabaseExecutor,
  tokenDigest: string,
): Promise<
  { credentialId: string; deviceId: string; userId: string } | undefined
> {
  const [row] = await db
    .select({
      credentialId: deviceCredentials.id,
      deviceId: devices.id,
      userId: devices.userId,
    })
    .from(deviceCredentials)
    .innerJoin(devices, eq(deviceCredentials.deviceId, devices.id))
    .where(activeCredential({ digest: tokenDigest }));
  return row;
}

/** Checked again under the device lock, because access may have ended since. */
export async function isCredentialActive(
  db: DatabaseExecutor,
  credential: { credentialId: string; deviceId: string },
): Promise<boolean> {
  const rows = await db
    .select({ id: deviceCredentials.id })
    .from(deviceCredentials)
    .innerJoin(devices, eq(deviceCredentials.deviceId, devices.id))
    .where(
      and(
        eq(devices.id, credential.deviceId),
        activeCredential({ id: credential.credentialId }),
      ),
    );
  return rows.length > 0;
}

/** One question for all open connections, however many there are. */
export async function listActiveCredentials(
  db: DatabaseExecutor,
  ids: readonly string[],
): Promise<string[]> {
  if (!ids.length) return [];
  const rows = await db
    .select({ id: deviceCredentials.id })
    .from(deviceCredentials)
    .innerJoin(devices, eq(deviceCredentials.deviceId, devices.id))
    .where(
      and(
        inArray(deviceCredentials.id, [...ids]),
        isNull(deviceCredentials.revokedAt),
        gt(deviceCredentials.expiresAt, clock),
        isNull(devices.revokedAt),
      ),
    );
  return rows.map(({ id }) => id);
}

export async function isCredentialUnrevoked(
  db: DatabaseExecutor,
  credential: { credentialId: string; deviceId: string },
): Promise<boolean> {
  const rows = await db
    .select({ id: deviceCredentials.id })
    .from(deviceCredentials)
    .where(
      and(
        eq(deviceCredentials.id, credential.credentialId),
        eq(deviceCredentials.deviceId, credential.deviceId),
        isNull(deviceCredentials.revokedAt),
      ),
    );
  return rows.length > 0;
}

export async function revokeDeviceCredentials(
  db: DatabaseExecutor,
  deviceId: string,
): Promise<void> {
  await db
    .update(deviceCredentials)
    .set({
      revokedAt: sql`greatest(clock_timestamp(), ${deviceCredentials.issuedAt})`,
    })
    .where(
      and(
        eq(deviceCredentials.deviceId, deviceId),
        isNull(deviceCredentials.revokedAt),
      ),
    );
}

export async function insertCredential(
  db: DatabaseExecutor,
  input: { deviceId: string; tokenDigest: string; ttlSeconds: number },
): Promise<{ expiresAt: Date }> {
  const [row] = await db
    .insert(deviceCredentials)
    .values({
      deviceId: input.deviceId,
      tokenDigest: input.tokenDigest,
      issuedAt: clock,
      expiresAt: sql`${clock} + ${seconds(input.ttlSeconds)}`,
    })
    .returning({ expiresAt: deviceCredentials.expiresAt });
  if (!row) throw new Error("Credential could not be issued");
  return row;
}

export async function findCredential(
  db: DatabaseExecutor,
  tokenDigest: string,
): Promise<
  { id: string; deviceId: string; expiresAt: Date; usable: boolean } | undefined
> {
  const [row] = await db
    .select({
      id: deviceCredentials.id,
      deviceId: deviceCredentials.deviceId,
      expiresAt: deviceCredentials.expiresAt,
      usable: sql<boolean>`${deviceCredentials.revokedAt} IS NULL AND ${deviceCredentials.expiresAt} > ${clock}`,
    })
    .from(deviceCredentials)
    .where(eq(deviceCredentials.tokenDigest, tokenDigest));
  return row;
}

/** Whether a credential is in the last third of its time. */
export async function isCredentialEnding(
  db: DatabaseExecutor,
  credentialId: string,
): Promise<boolean> {
  const { issuedAt, expiresAt, id } = deviceCredentials;
  const rows = await db
    .select({ id })
    .from(deviceCredentials)
    .where(
      and(
        eq(id, credentialId),
        sql`${expiresAt} - ${clock} <= (${expiresAt} - ${issuedAt}) / 3`,
      ),
    );
  return rows.length > 0;
}

/**
 * Ends the others of a machine: the older ones once a newer one is in use, or
 * all of them, such as renewals that were never picked up.
 */
export async function revokeOtherCredentials(
  db: DatabaseExecutor,
  kept: { deviceId: string; credentialId: string },
  which: "older" | "all",
): Promise<void> {
  const { deviceId, id, revokedAt, issuedAt } = deviceCredentials;
  await db
    .update(deviceCredentials)
    .set({ revokedAt: sql`greatest(clock_timestamp(), ${issuedAt})` })
    .where(
      and(
        eq(deviceId, kept.deviceId),
        ne(id, kept.credentialId),
        isNull(revokedAt),
        which === "older"
          ? sql`${issuedAt} < (SELECT kept.issued_at FROM device_credentials kept WHERE kept.id = ${kept.credentialId})`
          : undefined,
      ),
    );
}
