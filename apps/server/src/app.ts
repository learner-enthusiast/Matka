import type { Logger } from "@matka/logger";
import { Hono } from "hono";
import type { AuthRuntime } from "./auth.ts";
import {
  errorHandler,
  notFoundHandler,
} from "./middleware/error.middleware.ts";
import { requestId } from "./middleware/request-id.middleware.ts";
import { routes } from "./routes/index.ts";
import type { AppEnv } from "./types.ts";
import { socketIp, type ClientIp } from "./utils/client-ip.ts";

export type AppOptions = {
  logger: Logger;
  /** Without this, health works and every protected route fails closed. */
  auth?: AuthRuntime | undefined;
  clientIp?: ClientIp;
};

export function createApp({ logger, auth, clientIp = socketIp }: AppOptions) {
  return new Hono<AppEnv>()
    .onError(errorHandler(logger))
    .notFound(notFoundHandler)
    .use(requestId)
    .route("/", routes(auth, clientIp, logger));
}
