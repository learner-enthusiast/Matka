import type { DeviceService } from "@matka/services/auth";
import type { RenewRequest } from "@matka/protocol";
import type { Context } from "hono";
import type { DeviceEnv } from "../types.ts";

export const createDeviceController = (
  devices: Pick<DeviceService, "me" | "logout" | "renew">,
) => ({
  me: async (c: Context<DeviceEnv>) => {
    return c.json(await devices.me(c.get("device")));
  },

  renew: async (
    c: Context<DeviceEnv, string, { out: { json: RenewRequest } }>,
  ) => c.json(await devices.renew(c.get("device"), c.req.valid("json"))),

  logout: async (c: Context<DeviceEnv>) => {
    await devices.logout(c.get("device"));
    return c.json({ status: "revoked" });
  },
});
