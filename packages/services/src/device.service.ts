import { AppError } from "@matka/core";
import {
  models,
  type DeviceRow,
  type MatkaDatabase,
  type Reader,
} from "@matka/db";
import {
  cliVersionSchema,
  deviceTokenSchema,
  type DeviceMeResponse,
  type DeviceView,
  type ListedDevice,
  type RenewRequest,
  type RenewResponse,
} from "@matka/protocol";
import { cancelWaiting } from "./intervention.service.ts";
import type { DevicePrincipal } from "./principal.ts";
import { digestSecret } from "./utils/device-secrets.ts";
import { publish, Signals } from "./utils/signals.ts";

export function toDeviceView(row: DeviceRow): DeviceView {
  return {
    id: row.id,
    machineId: row.machineId,
    name: row.name,
    os: row.os,
    cliVersion: row.cliVersion,
    lastSeenAt: row.lastSeenAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    revokedAt: row.revokedAt?.toISOString() ?? null,
  };
}

export class DeviceService {
  private readonly db: MatkaDatabase;
  private readonly signals: Signals;
  private readonly tokenTtlDays: number;
  constructor(db: MatkaDatabase, signals = new Signals(), tokenTtlDays = 90) {
    this.db = db;
    this.tokenTtlDays = tokenTtlDays;
    this.signals = signals;
  }

  async list(reader: Reader): Promise<ListedDevice[]> {
    const rows = await models.listDevicesByOwner(this.db, reader);
    return rows.map((row) => ({
      ...toDeviceView(row),
      connected: this.signals.online.has(row.id),
    }));
  }

  async authenticate(token: string | undefined): Promise<DevicePrincipal> {
    // Human session tokens never have this shape, so they end here.
    const parsed = deviceTokenSchema.safeParse(token);
    const found =
      parsed.data &&
      (await models.findActiveCredential(this.db, digestSecret(parsed.data)));
    if (!found) throw new AppError("UNAUTHENTICATED");
    return { kind: "device", ...found };
  }

  /** Which of these credentials still count. Unknown ones do not. */
  async stillActive(credentialIds: readonly string[]): Promise<Set<string>> {
    return new Set(await models.listActiveCredentials(this.db, credentialIds));
  }

  /** Records activity. Fails if access was revoked since authentication. */
  async me(
    principal: DevicePrincipal,
    /** As the machine says. It changes with every update of the CLI. */
    version?: string,
  ): Promise<DeviceMeResponse> {
    const seen = await models.recordDeviceActivity(
      this.db,
      principal,
      cliVersionSchema.safeParse(version).data,
    );
    if (!seen) throw new AppError("UNAUTHENTICATED");
    return {
      device: toDeviceView(seen.device),
      credentialExpiresAt: seen.credentialExpiresAt.toISOString(),
    };
  }

  /**
   * A second credential for a machine whose own one ends soon. The first stays
   * until the second is used, so a lost reply locks nobody out. The same
   * request again has the same result.
   */
  renew(
    principal: DevicePrincipal,
    { digest }: RenewRequest,
  ): Promise<RenewResponse> {
    const { deviceId, credentialId } = principal;
    return this.db.transaction(async (tx) => {
      await models.lockOwnedDevice(tx, principal);
      // Access may have ended while waiting for the lock.
      if (!(await models.isCredentialActive(tx, principal)))
        throw new AppError("UNAUTHENTICATED");
      const known = await models.findCredential(tx, digest);
      if (known) {
        if (
          known.deviceId !== deviceId ||
          known.id === credentialId ||
          !known.usable
        )
          throw new AppError("VALIDATION_ERROR");
        return { status: "renewed", expiresAt: known.expiresAt.toISOString() };
      }
      if (!(await models.isCredentialEnding(tx, credentialId)))
        return { status: "early" };
      await models.revokeOtherCredentials(tx, principal, "all");
      const { expiresAt } = await models.insertCredential(tx, {
        ...{ deviceId, tokenDigest: digest },
        ttlSeconds: this.tokenTtlDays * 86_400,
      });
      return { status: "renewed", expiresAt: expiresAt.toISOString() };
    });
  }

  /** A machine that connects with a renewed credential needs no older one. */
  async retireOlder(principal: DevicePrincipal): Promise<void> {
    await models.revokeOtherCredentials(this.db, principal, "older");
  }

  /** The same failure for unknown IDs and other people's devices. */
  async revoke(userId: string, deviceId: string): Promise<void> {
    if (!(await this.revokeAccess({ userId, deviceId })))
      throw new AppError("DEVICE_NOT_FOUND");
  }

  /** Revokes the calling machine only. */
  async logout(principal: DevicePrincipal): Promise<void> {
    if (!(await this.revokeAccess(principal)))
      throw new AppError("UNAUTHENTICATED");
  }

  /**
   * Revokes a device, its credentials and any approval not yet redeemed.
   *
   * Its shared runs end too, because the machine can no longer do that itself.
   *
   * Lock order is authorization requests, the device, credentials, runs, then
   * questions.
   * Redemption uses the same order, so it either finishes first and has its
   * new credential revoked here, or finds its approval cancelled.
   *
   * With `credentialId`, nothing happens unless that credential is still
   * unrevoked. This stops a stale logout from revoking a replacement.
   */
  private async revokeAccess(target: {
    userId: string;
    deviceId: string;
    credentialId?: string;
  }): Promise<boolean> {
    const { userId, deviceId, credentialId } = target;
    return publish(this.db, this.signals, async (tx, tell) => {
      const machineId = await models.findOwnedMachineId(tx, target);
      if (!machineId) return false;
      const approvals = await models.lockUnredeemedApprovals(tx, {
        userId,
        machineId,
      });
      await models.lockOwnedDevice(tx, target);
      if (
        credentialId &&
        !(await models.isCredentialUnrevoked(tx, { credentialId, deviceId }))
      )
        return false;
      await models.cancelRequests(tx, approvals);
      await models.markDeviceRevoked(tx, target);
      await models.revokeDeviceCredentials(tx, deviceId);
      await models.endDeviceTracking(tx, deviceId, "access_revoked");
      await cancelWaiting(tx, { deviceId }, "access_revoked", "system");
      await models.cancelMessages(tx, { deviceId });
      await models.closeDeviceLaunches(tx, deviceId, "access_revoked");
      tell(
        { to: "device", deviceId, notice: { type: "revoked" } },
        { to: "user", userId, signal: { type: "devices" } },
      );
      return true;
    });
  }
}
