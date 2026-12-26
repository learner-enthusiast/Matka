import { AppError } from "@matka/core";
import type { Logger } from "@matka/logger";
import { createMcpEndpoint } from "@matka/mcp";
import { Hono } from "hono";
import type { AuthRuntime } from "../auth.ts";
import { MCP_PATH } from "../config.ts";
import { createMcpController } from "../controllers/mcp.controller.ts";
import { mcpAuth } from "../middleware/mcp-auth.middleware.ts";
import { allowedOrigin } from "../middleware/origin.middleware.ts";
import {
  limitConnection,
  rateLimit,
} from "../middleware/rate-limit.middleware.ts";
import { maxBodySize } from "../middleware/validation.middleware.ts";
import type { AppEnv, McpEnv } from "../types.ts";
import { asyncHandler } from "../utils/async-handler.ts";
import type { ClientIp } from "../utils/client-ip.ts";

const MAX_MCP_BYTES = 65_536;

/** The endpoint for connected agents and the document that describes it. */
export function mcpRoutes(
  auth: AuthRuntime | undefined,
  clientIp: ClientIp,
  logger: Logger,
) {
  const app = new Hono<AppEnv>();
  if (!auth?.mcp)
    return app.all(MCP_PATH, () => {
      throw new AppError("NOT_FOUND");
    });
  const endpoint = createMcpEndpoint(auth.mcp);
  const controller = createMcpController(endpoint, logger);
  const mcp = new Hono<McpEnv>().all(
    MCP_PATH,
    allowedOrigin(auth.webOrigins),
    // Before authentication, which asks the identity provider every time.
    maxBodySize(MAX_MCP_BYTES),
    mcpAuth(auth.connections, endpoint),
    limitConnection({ perMinute: 240, atOnce: 8 }),
    asyncHandler(controller.handle),
  );
  return app
    .use(MCP_PATH, rateLimit(300, clientIp))
    .use(MCP_PATH, async (c, next) => {
      c.header("Cache-Control", "no-store");
      await next();
    })
    .get(endpoint.metadataPath, controller.metadata)
    .route("/", mcp);
}
