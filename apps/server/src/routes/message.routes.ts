import type { Logger } from "@matka/logger";
import { paths, receiveRequestSchema } from "@matka/protocol";
import { Hono } from "hono";
import type { AuthRuntime } from "../auth.ts";
import { createMessageController } from "../controllers/message.controller.ts";
import { deviceAuth } from "../middleware/device-auth.middleware.ts";
import { rateLimitDevice } from "../middleware/rate-limit.middleware.ts";
import { validateJson } from "../middleware/validation.middleware.ts";
import type { DeviceEnv } from "../types.ts";
import { asyncHandler } from "../utils/async-handler.ts";

/** A machine fetches the messages of its runs. Nothing is pushed to it. */
export function messageRoutes(
  { devices, messages }: AuthRuntime,
  logger: Logger,
) {
  const controller = createMessageController(messages, logger);
  return new Hono<DeviceEnv>().post(
    paths.messages,
    deviceAuth(devices),
    rateLimitDevice(60),
    validateJson(receiveRequestSchema),
    asyncHandler(controller.receive),
  );
}
