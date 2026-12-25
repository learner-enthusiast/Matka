import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { models, type DatabaseHandle } from "@matka/db";
import { eq, schema } from "@matka/db/testing";
import { disposableDatabase, postgresReady } from "./helpers/harness.ts";

const ready = await postgresReady();

describe.runIf(ready)("models", () => {
  let database: DatabaseHandle;
  let cleanup: () => Promise<void>;
  beforeAll(async () => {
    ({ database, cleanup } = await disposableDatabase());
  });
  afterAll(() => cleanup());

  const user = async () => {
    const id = await models.insertUserIfAbsent(database.db, randomUUID());
    if (!id) throw new Error("missing user");
    return id;
  };
  const details = { name: "laptop", os: "Linux", cliVersion: "0.1.0" };

  it("take part in the transaction they are given", async () => {
    const userId = await user();
    const machineId = randomUUID();
    await expect(
      database.db.transaction(async (tx) => {
        const device = await models.upsertPairedDevice(tx, {
          userId,
          machineId,
          ...details,
        });
        await models.insertCredential(tx, {
          deviceId: device.id,
          tokenDigest: "a".repeat(64),
          ttlSeconds: 60,
        });
        expect(await models.listDevicesByOwner(tx, userId)).toHaveLength(1);
        // Not visible outside, so the write did not use another connection.
        expect(await models.listDevicesByOwner(database.db, userId)).toEqual(
          [],
        );
        throw new Error("roll back");
      }),
    ).rejects.toThrow("roll back");
    expect(await models.listDevicesByOwner(database.db, userId)).toEqual([]);
    expect(
      await models.findActiveCredential(database.db, "a".repeat(64)),
    ).toBeUndefined();
  });

  it("never reach a device through another owner", async () => {
    const [owner, other] = [await user(), await user()];
    const machineId = randomUUID();
    const device = await models.upsertPairedDevice(database.db, {
      userId: owner,
      machineId,
      ...details,
    });
    const foreign = { userId: other, deviceId: device.id };
    expect(
      await models.findOwnedMachineId(database.db, foreign),
    ).toBeUndefined();
    await models.markDeviceRevoked(database.db, foreign);
    // The same machine ID under another account is a different device.
    const second = await models.upsertPairedDevice(database.db, {
      userId: other,
      machineId,
      ...details,
      name: "changed",
    });
    expect(second.id).not.toBe(device.id);
    const [row] = await database.db
      .select()
      .from(schema.devices)
      .where(eq(schema.devices.id, device.id));
    expect(row).toMatchObject({
      userId: owner,
      name: "laptop",
      revokedAt: null,
    });
  });
});
