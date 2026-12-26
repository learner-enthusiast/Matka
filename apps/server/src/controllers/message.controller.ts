import type { Logger } from "@matka/logger";
import type { ReceiveRequest } from "@matka/protocol";
import type { MessageService } from "@matka/services/auth";
import type { Context } from "hono";
import type { JsonInput } from "../middleware/validation.middleware.ts";
import type { DeviceEnv } from "../types.ts";

export const createMessageController = (
  messages: Pick<MessageService, "receiveOnDevice">,
  logger: Logger,
) => ({
  receive: async (c: Context<DeviceEnv, string, JsonInput<ReceiveRequest>>) => {
    const { runId } = c.req.valid("json");
    const result = await messages.receiveOnDevice(c.get("device"), runId);
    logger.info("messages retrieved", {
      ...{ requestId: c.get("requestId"), runId },
      accepted: result.messages.length,
    });
    return c.json(result);
  },
});
