import { and, eq, gt, isNull, sql } from "drizzle-orm";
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
