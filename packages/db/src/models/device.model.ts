import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { deviceCredentials, devices } from "../schema/index.ts";
import { activeCredential } from "./device-credential.model.ts";
import { clock, type DatabaseExecutor } from "./executor.ts";
import { readableDevice, type Reader } from "./reader.ts";

export type DeviceRow = typeof devices.$inferSelect;
/** A device is only ever addressed together with its owner. */
export type OwnedDevice = { userId: string; deviceId: string };

const owned = ({ userId, deviceId }: OwnedDevice) =>
  and(eq(devices.id, deviceId), eq(devices.userId, userId));

export function listDevicesByOwner(
  db: DatabaseExecutor,
  reader: Reader,
): Promise<DeviceRow[]> {
  return db
    .select()
    .from(devices)
    .where(readableDevice(reader))
    .orderBy(desc(devices.createdAt), devices.id);
}

export async function getOwnedDevice(
  db: DatabaseExecutor,
  userId: string,
  deviceId: string,
): Promise<DeviceRow | undefined> {
  const [row] = await db
    .select()
    .from(devices)
    .where(owned({ userId, deviceId }));
  return row;
}

export async function findOwnedMachineId(
  db: DatabaseExecutor,
  device: OwnedDevice,
): Promise<string | undefined> {
  const [row] = await db
    .select({ machineId: devices.machineId })
    .from(devices)
    .where(owned(device));
  return row?.machineId;
}

export async function lockOwnedDevice(
  tx: DatabaseExecutor,
  device: OwnedDevice,
): Promise<void> {
  await tx
    .select({ id: devices.id })
    .from(devices)
    .where(owned(device))
    .for("update");
}

/**
 * Holds back revocation, pairing and other writers of the same device until
 * the transaction ends. Locks later taken for foreign keys do not conflict.
 */
export async function lockDeviceForIngestion(
  tx: DatabaseExecutor,
  device: OwnedDevice,
): Promise<void> {
  await tx
    .select({ id: devices.id })
    .from(devices)
    .where(owned(device))
    .for("no key update");
}

/** Keeps the time of the first revocation. */
export async function markDeviceRevoked(
  tx: DatabaseExecutor,
  device: OwnedDevice,
): Promise<void> {
  await tx
    .update(devices)
    .set({
      revokedAt: sql`coalesce(${devices.revokedAt}, clock_timestamp())`,
      remoteAnswersEnabled: false,
      updatedAt: clock,
    })
    .where(owned(device));
}

/**
 * Creates or re-enables the owner's device and locks its row. The conflict
 * target includes the owner, so a machine ID alone can never reach another
 * user's device.
 */
export async function upsertPairedDevice(
  tx: DatabaseExecutor,
  input: {
    userId: string;
    machineId: string;
    name: string;
    os: string;
    cliVersion: string;
  },
): Promise<DeviceRow> {
  const { userId, machineId, name, os, cliVersion } = input;
  const reported = { name, os, cliVersion };
  const [device] = await tx
    .insert(devices)
    .values({ userId, machineId, ...reported })
    .onConflictDoUpdate({
      target: [devices.userId, devices.machineId],
      set: {
        ...reported,
        revokedAt: null,
        remoteAnswersEnabled: false,
        updatedAt: clock,
      },
    })
    .returning();
  if (!device) throw new Error("Device could not be registered");
  return device;
}

/** For a transaction that already holds the lock on this device. */
export async function markDeviceSeen(
  tx: DatabaseExecutor,
  device: OwnedDevice,
): Promise<void> {
  await tx.update(devices).set({ lastSeenAt: clock }).where(owned(device));
}

/** Undefined when the credential stopped being active in the meantime. */
export async function recordDeviceActivity(
  db: DatabaseExecutor,
  credential: OwnedDevice & { credentialId: string },
  cliVersion?: string,
): Promise<{ device: DeviceRow; credentialExpiresAt: Date } | undefined> {
  const [row] = await db
    .update(devices)
    .set({ lastSeenAt: clock, ...(cliVersion ? { cliVersion } : {}) })
    .from(deviceCredentials)
    .where(
      and(
        owned(credential),
        eq(deviceCredentials.deviceId, devices.id),
        activeCredential({ id: credential.credentialId }),
      ),
    )
    .returning();
  return (
    row && {
      device: row,
      credentialExpiresAt: row.device_credentials.expiresAt,
    }
  );
}

/** The machine's own consent to accept answers at all. */
export async function setRemoteAnswers(
  tx: DatabaseExecutor,
  deviceId: string,
  enabled: boolean,
): Promise<void> {
  await tx
    .update(devices)
    .set({ remoteAnswersEnabled: enabled, updatedAt: clock })
    .where(eq(devices.id, deviceId));
}
export async function acceptsRemoteAnswers(
  db: DatabaseExecutor,
  deviceId: string,
): Promise<boolean> {
  const [row] = await db
    .select({ enabled: devices.remoteAnswersEnabled })
    .from(devices)
    .where(and(eq(devices.id, deviceId), isNull(devices.revokedAt)));
  return row?.enabled ?? false;
}
