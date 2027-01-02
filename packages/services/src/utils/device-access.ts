import { AppError } from "@matka/core";
import { models, type DatabaseExecutor } from "@matka/db";
import type { DevicePrincipal } from "../principal.ts";

/**
 * Locks the device, then checks the credential again. A revocation either
 * finished first and is seen here, or waits until this commit.
 */
export async function lockAccess(
  tx: DatabaseExecutor,
  principal: DevicePrincipal,
) {
  await models.lockDeviceForIngestion(tx, principal);
  // A statement of its own: it has to see what was committed during the wait.
  if (!(await models.recordDeviceActivity(tx, principal)))
    throw new AppError("UNAUTHENTICATED");
}
