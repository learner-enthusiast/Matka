import type { Logger } from "@matka/logger";
import {
  registerHttpStatus,
  type RegisterRequest,
  type RemoteRequest,
  type ReportRequest,
} from "@matka/protocol";
import type { InterventionService } from "@matka/services/auth";
import type { Context } from "hono";
import type { JsonInput } from "../middleware/validation.middleware.ts";
import type { DeviceEnv } from "../types.ts";

type Input<T> = Context<DeviceEnv, string, JsonInput<T>>;

export const createInterventionController = (
  interventions: Pick<InterventionService, "register" | "report" | "setRemote">,
  logger: Logger,
) => ({
  remote: async (c: Input<RemoteRequest>) => {
    const { enabled } = c.req.valid("json");
    await interventions.setRemote(c.get("device"), enabled);
    logger.info("remote answers changed", {
      requestId: c.get("requestId"),
      outcome: enabled ? "on" : "off",
    });
    return c.json({ status: "updated" });
  },

  register: async (c: Input<RegisterRequest>) => {
    const request = c.req.valid("json");
    const result = await interventions.register(c.get("device"), request);
    logger.info("intervention registered", {
      requestId: c.get("requestId"),
      ...{ runId: request.runId, interventionId: request.id },
      outcome: result.status === "refused" ? result.reason : result.status,
    });
    return c.json(result, registerHttpStatus[result.status]);
  },

  report: async (c: Input<ReportRequest>) => {
    const request = c.req.valid("json");
    const result = await interventions.report(c.get("device"), request);
    logger.info("intervention reported", {
      requestId: c.get("requestId"),
      interventionId: request.id,
      outcome: result.status === "unknown" ? "unknown" : request.outcome,
    });
    return c.json(result);
  },
});
