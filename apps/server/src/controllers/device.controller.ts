import type { DeviceService } from "@matka/services/auth";
import type { Context } from "hono";
import type { DeviceEnv } from "../types.ts";

export const createDeviceController = (
  devices: Pick<DeviceService, "me" | "logout">,
) => ({
  me: async (c: Context<DeviceEnv>) => {
    return c.json(await devices.me(c.get("device")));
  },

  logout: async (c: Context<DeviceEnv>) => {
    await devices.logout(c.get("device"));
    return c.json({ status: "revoked" });
  },
});
