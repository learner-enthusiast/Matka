import type { DeviceService } from "@matka/services/auth";
import type { MiddlewareHandler } from "hono";
import type { DeviceEnv } from "../types.ts";
import { bearerToken } from "../utils/bearer-token.ts";

/** Requires a device credential. Human session tokens are not accepted. */
export function deviceAuth(
  devices: Pick<DeviceService, "authenticate">,
): MiddlewareHandler<DeviceEnv> {
  return async (c, next) => {
    const token = bearerToken(c.req.header("authorization"));
    c.set("device", await devices.authenticate(token));
    await next();
  };
}
