import { createClerkClient } from "@clerk/backend";
import type { HumanVerifier } from "@matka/services/auth";
import type { AuthConfig } from "./config.ts";

/**
 * Verifies Clerk session tokens. With CLERK_JWT_KEY this needs no network.
 * Otherwise the SDK fetches and caches the instance's JWKS.
 */
export function createClerkVerifier(
  config: Pick<AuthConfig, "clerk" | "webOrigins">,
): HumanVerifier {
  const { publishableKey, secretKey, jwtKey, issuer } = config.clerk;
  const client = createClerkClient({
    publishableKey,
    secretKey,
    telemetry: { disabled: true },
  });
  return {
    async verify(token) {
      // A fresh request holds nothing but the bearer token, so cookies and
      // forwarded headers from the caller can never influence the outcome.
      const request = new Request(config.webOrigins[0] ?? issuer, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const state = await client.authenticateRequest(request, {
        acceptsToken: "session_token",
        authorizedParties: config.webOrigins,
        issuer,
        ...(jwtKey ? { jwtKey } : {}),
      });
      if (!state.isAuthenticated) return undefined;
      return state.toAuth().userId;
    },
  };
}
