import type { Logger } from "@matka/logger";
import type { McpEndpoint } from "@matka/mcp";
import type { Context } from "hono";
import { logUnexpected } from "../middleware/error.middleware.ts";
import type { AppEnv, McpEnv } from "../types.ts";

/** Hands the request to the MCP SDK, which keeps its own error format. */
export const createMcpController = (endpoint: McpEndpoint, logger: Logger) => ({
  metadata: (c: Context<AppEnv>) => {
    c.header("Access-Control-Allow-Origin", "*");
    return c.json(endpoint.metadata);
  },
  handle: (c: Context<McpEnv>) => {
    const connection = c.get("connection");
    return endpoint.handle(c.req.raw, connection, {
      onTool(tool, outcome) {
        logger.info("mcp tool called", {
          requestId: c.get("requestId"),
          ...{ connectionId: connection.connectionId, tool, outcome },
        });
      },
      onError(error) {
        logUnexpected(logger, c, error);
      },
    });
  },
});
