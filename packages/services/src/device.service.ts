import { AppError } from "@matka/core";
import {
  models,
  type DeviceRow,
  type MatkaDatabase,
  type Reader,
} from "@matka/db";
import {
  deviceTokenSchema,
  type DeviceMeResponse,
  type DeviceView,
} from "@matka/protocol";
import { cancelWaiting } from "./intervention.service.ts";
import type { DevicePrincipal } from "./principal.ts";
import { digestSecret } from "./utils/device-secrets.ts";
import type { Signals } from "./utils/signals.ts";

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
  private readonly signals: Signals | undefined;
  constructor(db: MatkaDatabase, signals?: Signals) {
    this.db = db;
    this.signals = signals;
  }

  async list(reader: Reader): Promise<DeviceView[]> {
    const rows = await models.listDevicesByOwner(this.db, reader);
    return rows.map(toDeviceView);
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

  /** Records activity. Fails if access was revoked since authentication. */
  async me(principal: DevicePrincipal): Promise<DeviceMeResponse> {
    const seen = await models.recordDeviceActivity(this.db, principal);
    if (!seen) throw new AppError("UNAUTHENTICATED");
    return {
      device: toDeviceView(seen.device),
      credentialExpiresAt: seen.credentialExpiresAt.toISOString(),
    };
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
    const revoked = await this.db.transaction(async (tx) => {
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
      return true;
    });
    if (revoked) {
      this.signals?.devices.emit(deviceId, { type: "revoked" });
      this.signals?.users.emit(userId, { type: "devices" });
    }
    return revoked;
  }
}
