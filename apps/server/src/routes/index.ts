import { AppError } from "@matka/core";
import type { Logger } from "@matka/logger";
import { paths } from "@matka/protocol";
import { Hono } from "hono";
import type { AuthRuntime } from "../auth.ts";
import { healthController } from "../controllers/health.controller.ts";
import { rateLimit } from "../middleware/rate-limit.middleware.ts";
import { maxBodySize } from "../middleware/validation.middleware.ts";
import type { AppEnv } from "../types.ts";
import type { ClientIp } from "../utils/client-ip.ts";
import { authRoutes } from "./auth.routes.ts";
import { deviceRoutes } from "./device.routes.ts";
import { trpcRoutes } from "./trpc.routes.ts";

/** Limits and headers shared by the machine API, then its routes. */
function machineRoutes(auth: AuthRuntime | undefined, clientIp: ClientIp) {
  const app = new Hono<AppEnv>()
    .use("/v1/*", async (c, next) => {
      c.header("Cache-Control", "no-store");
      await next();
    })
    .use("/v1/*", maxBodySize(4096))
    .use(paths.start, rateLimit(10, clientIp))
    .use(paths.poll, rateLimit(120, clientIp))
    .use(paths.me, rateLimit(120, clientIp))
    .use(paths.logout, rateLimit(20, clientIp));
  if (!auth)
    return app.all("/v1/*", () => {
      throw new AppError("AUTH_UNAVAILABLE");
    });
  return app.route("/", authRoutes(auth)).route("/", deviceRoutes(auth));
}

export function routes(
  auth: AuthRuntime | undefined,
  clientIp: ClientIp,
  logger: Logger,
) {
  return new Hono<AppEnv>()
    .get("/health", healthController.show)
    .route("/", machineRoutes(auth, clientIp))
    .route("/", trpcRoutes(auth, clientIp, logger));
}
