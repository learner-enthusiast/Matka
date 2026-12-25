import type { Logger } from "@matka/logger";
import {
  MAX_INTERVENTION_BYTES,
  paths,
  registerRequestSchema,
  remoteRequestSchema,
  reportRequestSchema,
} from "@matka/protocol";
import { Hono } from "hono";
import type { AuthRuntime } from "../auth.ts";
import { createInterventionController } from "../controllers/intervention.controller.ts";
import { deviceAuth } from "../middleware/device-auth.middleware.ts";
import { rateLimitDevice } from "../middleware/rate-limit.middleware.ts";
import {
  maxBodySize,
  validateJson,
} from "../middleware/validation.middleware.ts";
import type { DeviceEnv } from "../types.ts";
import { asyncHandler } from "../utils/async-handler.ts";

/** Questions of agents. Bodies are read only after authentication. */
export function interventionRoutes(
  { devices, interventions }: AuthRuntime,
  logger: Logger,
) {
  const controller = createInterventionController(interventions, logger);
  const access = deviceAuth(devices);
  const limit = rateLimitDevice(600);
  return new Hono<DeviceEnv>()
    .post(
      paths.interventions,
      access,
      limit,
      maxBodySize(MAX_INTERVENTION_BYTES),
      validateJson(registerRequestSchema),
      asyncHandler(controller.register),
    )
    .post(
      paths.report,
      access,
      limit,
      validateJson(reportRequestSchema),
      asyncHandler(controller.report),
    )
    .post(
      paths.remote,
      access,
      limit,
      validateJson(remoteRequestSchema),
      asyncHandler(controller.remote),
    );
}
