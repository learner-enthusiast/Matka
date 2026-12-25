import { createServer, type Server } from "node:http";
import { getRequestListener } from "@hono/node-server";
import type { Logger } from "@matka/logger";
import type { createApp } from "./app.ts";
import { withAccessLog } from "./middleware/access-log.middleware.ts";

export function createHttpServer(
  app: ReturnType<typeof createApp>,
  logger: Logger,
): Server {
  return createServer(withAccessLog(getRequestListener(app.fetch), logger));
}
