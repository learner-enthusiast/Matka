import type { McpEndpoint } from "@matka/mcp";
import type { McpConnectionService } from "@matka/services/auth";
import type { MiddlewareHandler } from "hono";
import type { McpEnv } from "../types.ts";
import { bearerToken } from "../utils/bearer-token.ts";

/**
 * Requires an OAuth access token for this endpoint and an active connection.
 * Session tokens and device credentials are not accepted. The answer to a
 * refused one tells the client where to sign in.
 */
export function mcpAuth(
  connections: Pick<McpConnectionService, "authenticate">,
  endpoint: Pick<McpEndpoint, "challenge" | "ended">,
): MiddlewareHandler<McpEnv> {
  return async (c, next) => {
    const token = bearerToken(c.req.header("authorization"));
    if (!token) return endpoint.challenge("missing");
    const connection = await connections.authenticate(
      token,
      c.get("requestId"),
    );
    if (!connection) return endpoint.challenge("invalid");
    if (connection.kind === "ended") return endpoint.ended(connection.ended);
    c.set("connection", connection);
    await next();
    return undefined;
  };
}
