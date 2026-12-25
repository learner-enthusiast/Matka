import type { Logger } from "@matka/logger";
import {
  ingestHttpStatus,
  type EndRunRequest,
  type IngestRequest,
} from "@matka/protocol";
import type { IngestionService } from "@matka/services/auth";
import type { Context } from "hono";
import type { JsonInput } from "../middleware/validation.middleware.ts";
import type { DeviceEnv } from "../types.ts";

export const createIngestionController = (
  ingestion: Pick<IngestionService, "ingest" | "endRun">,
  logger: Logger,
) => ({
  ingest: async (c: Context<DeviceEnv, string, JsonInput<IngestRequest>>) => {
    const request = c.req.valid("json");
    const result = await ingestion.ingest(c.get("device"), request);
    logger[result.status === "conflict" ? "warn" : "info"]("events ingested", {
      requestId: c.get("requestId"),
      runId: request.run.id,
      outcome: result.status === "conflict" ? result.reason : result.status,
      ...(result.status === "committed"
        ? { accepted: result.accepted, duplicates: result.duplicates }
        : {}),
    });
    return c.json(result, ingestHttpStatus[result.status]);
  },

  endRun: async (c: Context<DeviceEnv, string, JsonInput<EndRunRequest>>) => {
    const request = c.req.valid("json");
    const result = await ingestion.endRun(c.get("device"), request);
    logger.info("run ended", {
      requestId: c.get("requestId"),
      runId: request.runId,
      outcome: result.status,
    });
    return c.json(result);
  },
});
