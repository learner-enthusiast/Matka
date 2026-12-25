import type { Logger } from "@matka/logger";
import {
  endRunRequestSchema,
  ingestRequestSchema,
  MAX_BATCH_BYTES,
  paths,
} from "@matka/protocol";
import { Hono } from "hono";
import type { AuthRuntime } from "../auth.ts";
import { createIngestionController } from "../controllers/ingestion.controller.ts";
import { deviceAuth } from "../middleware/device-auth.middleware.ts";
import { rateLimitDevice } from "../middleware/rate-limit.middleware.ts";
import {
  maxBodySize,
  validateJson,
} from "../middleware/validation.middleware.ts";
import type { DeviceEnv } from "../types.ts";
import { asyncHandler } from "../utils/async-handler.ts";

/** Shared session events. The body is read only after authentication. */
export function ingestionRoutes(
  { devices, ingestion }: AuthRuntime,
  logger: Logger,
) {
  const controller = createIngestionController(ingestion, logger);
  const access = deviceAuth(devices);
  const limit = rateLimitDevice(240);
  return new Hono<DeviceEnv>()
    .post(
      paths.events,
      access,
      limit,
      maxBodySize(MAX_BATCH_BYTES),
      validateJson(ingestRequestSchema),
      asyncHandler(controller.ingest),
    )
    .post(
      paths.endRun,
      access,
      limit,
      validateJson(endRunRequestSchema),
      asyncHandler(controller.endRun),
    );
}
