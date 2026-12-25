import type { Logger } from "@matka/logger";
import { Hono } from "hono";
import type { AuthRuntime } from "../auth.ts";
import { LOCAL_WEB_ORIGINS } from "../config.ts";
import { createTrpcController } from "../controllers/trpc.controller.ts";
import { allowedOrigin, browserCors } from "../middleware/origin.middleware.ts";
import { rateLimit } from "../middleware/rate-limit.middleware.ts";
import { maxBodySize } from "../middleware/validation.middleware.ts";
import type { AppEnv } from "../types.ts";
import { asyncHandler } from "../utils/async-handler.ts";
import type { ClientIp } from "../utils/client-ip.ts";

export function trpcRoutes(
  auth: AuthRuntime | undefined,
  clientIp: ClientIp,
  logger: Logger,
) {
  const origins = auth?.webOrigins ?? LOCAL_WEB_ORIGINS;
  const controller = createTrpcController(auth, logger);
  return new Hono<AppEnv>()
    .use("/trpc/*", browserCors(origins))
    .use("/trpc/*", allowedOrigin(origins))
    .use(
      "/trpc/*",
      // Only requests that make the server verify a token count.
      rateLimit(
        300,
        clientIp,
        (c) => c.req.header("authorization") !== undefined,
      ),
    )
    .use("/trpc/*", maxBodySize(16_384))
    .on(["GET", "POST"], "/trpc/*", asyncHandler(controller.handle));
}
