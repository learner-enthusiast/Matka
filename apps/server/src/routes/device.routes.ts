import { paths, renewRequestSchema } from "@matka/protocol";
import { Hono } from "hono";
import type { AuthRuntime } from "../auth.ts";
import { createDeviceController } from "../controllers/device.controller.ts";
import { deviceAuth } from "../middleware/device-auth.middleware.ts";
import { validateJson } from "../middleware/validation.middleware.ts";
import type { DeviceEnv } from "../types.ts";
import { asyncHandler } from "../utils/async-handler.ts";

/** Everything below /v1/device needs a device credential. */
export function deviceRoutes({ devices }: AuthRuntime) {
  const controller = createDeviceController(devices);
  return new Hono<DeviceEnv>()
    .use("/v1/device/*", deviceAuth(devices))
    .get(paths.me, asyncHandler(controller.me))
    .post(
      paths.renew,
      validateJson(renewRequestSchema),
      asyncHandler(controller.renew),
    )
    .post(paths.logout, asyncHandler(controller.logout));
}
