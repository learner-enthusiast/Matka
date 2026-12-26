import { createClerkClient } from "@clerk/backend";
import type { HumanVerifier } from "@matka/services/auth";
import type { AuthConfig } from "./config.ts";

/**
 * Whether a token names no origin at all. It is read before the signature is
 * checked, so it only chooses which rule applies.
 */
function namesNoOrigin(token: string): boolean {
  try {
    const claims: unknown = JSON.parse(
      Buffer.from(token.split(".")[1] ?? "", "base64url").toString("utf8"),
    );
    return typeof claims === "object" && claims !== null && !("azp" in claims);
  } catch {
    return false;
  }
}

/**
 * Verifies Clerk session tokens. With CLERK_JWT_KEY this needs no network.
 * Otherwise the SDK fetches and caches the instance's JWKS.
 */
export function createClerkVerifier(
  config: Pick<AuthConfig, "clerk" | "webOrigins"> &
    Partial<Pick<AuthConfig, "nativeClients">>,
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
      // Browsers always state their origin when Clerk issues a token, and a page
      // cannot prevent that. Only an app's token names none, so no website gains
      // anything here. A token that names an origin has to name one of ours.
      const native = config.nativeClients === true && namesNoOrigin(token);
      const state = await client.authenticateRequest(request, {
        acceptsToken: "session_token",
        ...(native ? {} : { authorizedParties: config.webOrigins }),
        issuer,
        ...(jwtKey ? { jwtKey } : {}),
      });
      if (!state.isAuthenticated) return undefined;
      const { userId, sessionClaims } = state.toAuth();
      if (native && sessionClaims.azp !== undefined) return undefined;
      return userId;
    },
  };
}
