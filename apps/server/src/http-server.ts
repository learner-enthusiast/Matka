import { createServer, type Server } from "node:http";
import { createServer as createSecureServer } from "node:https";
import { getRequestListener } from "@hono/node-server";
import type { Logger } from "@matka/logger";
import type { createApp } from "./app.ts";
import { withAccessLog } from "./middleware/access-log.middleware.ts";

/** For whoever sends a request too slowly or with too much before its body. */
export const limits = {
  ...{ headersTimeout: 10_000, requestTimeout: 30_000 },
  ...{ connectionsCheckingInterval: 5_000, maxHeaderSize: 16 * 1024 },
};

export function createHttpServer(
  app: ReturnType<typeof createApp>,
  logger: Logger,
  /** Usually a proxy in front of this server ends TLS. */
  tls?: { key: string; cert: string },
): Server {
  const listener = withAccessLog(getRequestListener(app.fetch), logger);
  return tls
    ? createSecureServer({ ...limits, ...tls }, listener)
    : createServer(limits, listener);
}
