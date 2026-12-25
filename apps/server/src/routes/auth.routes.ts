import { paths, pollRequestSchema, startRequestSchema } from "@matka/protocol";
import { Hono } from "hono";
import type { AuthRuntime } from "../auth.ts";
import { createAuthController } from "../controllers/auth.controller.ts";
import { validateJson } from "../middleware/validation.middleware.ts";
import type { AppEnv } from "../types.ts";
import { asyncHandler } from "../utils/async-handler.ts";

/** Public: a machine has no credential until pairing finishes. */
export function authRoutes({ deviceAuth }: AuthRuntime) {
  const controller = createAuthController(deviceAuth);
  return new Hono<AppEnv>()
    .post(
      paths.start,
      validateJson(startRequestSchema),
      asyncHandler(controller.start),
    )
    .post(
      paths.poll,
      validateJson(pollRequestSchema),
      asyncHandler(controller.poll),
    );
}
