import { createClerkClient } from "@clerk/backend";
import {
  isClerkAPIResponseError,
  TokenVerificationError,
} from "@clerk/backend/errors";
import type {
  HumanVerifier,
  OAuthClients,
  OAuthVerifier,
} from "@matka/services/auth";
import type { AuthConfig } from "./config.ts";

type ClerkConfig = Pick<AuthConfig, "clerk">;
const connect = ({ clerk: { publishableKey, secretKey } }: ClerkConfig) =>
  createClerkClient({
    ...{ publishableKey, secretKey },
    telemetry: { disabled: true },
  });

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
  const { jwtKey, issuer } = config.clerk;
  const client = connect(config);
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

const status = (error: unknown) =>
  isClerkAPIResponseError(error) ? error.status : undefined;

/**
 * Asks Clerk about every OAuth access token, so a revoked one stops working at
 * once. Tokens of any other kind are refused here and never sent anywhere.
 */
export function createClerkOAuthVerifier(
  config: ClerkConfig,
  resource: string,
  client: Pick<ReturnType<typeof connect>, "idPOAuthAccessToken"> = connect(
    config,
  ),
): OAuthVerifier {
  return {
    async verify(token) {
      if (!/^oat_\w{1,512}$/u.test(token)) return undefined;
      let found;
      try {
        found = await client.idPOAuthAccessToken.verify(token, {
          audience: resource,
        });
      } catch (error) {
        // Not made for this server, or unknown to Clerk.
        if (error instanceof TokenVerificationError) return undefined;
        if ([400, 404, 422].includes(status(error) ?? 0)) return undefined;
        // Clerk is down, busy or refuses our own key. The token may be fine.
        throw error;
      }
      const { subject, clientId, scopes, revoked, expired, expiration, aud } =
        found;
      // The SDK checks the audience too. This is what keeps out tokens that
      // were made for other servers, so it does not rest on an option alone.
      if (revoked || expired || !expiration || !aud?.includes(resource))
        return undefined;
      return { subject, clientId, scopes, expiresAt: expiration };
    },
  };
}

/** Public clients, which prove themselves with PKCE and have no secret. */
export function createClerkOAuthClients(
  config: ClerkConfig,
  client: Pick<ReturnType<typeof connect>, "oauthApplications"> = connect(
    config,
  ),
): OAuthClients {
  const { oauthApplications } = client;
  return {
    async create({ name, redirectUris, scopes }) {
      const { id, clientId } = await oauthApplications.create({
        ...{ name, redirectUris: [...redirectUris], public: true },
        scopes: scopes.join(" "),
      });
      return { clientId, applicationId: id };
    },
    async update(oauthApplicationId, { name, scopes }) {
      await oauthApplications.update({
        ...{ oauthApplicationId, name, scopes: scopes.join(" ") },
      });
    },
    async remove(applicationId) {
      try {
        await oauthApplications.delete(applicationId);
      } catch (error) {
        if (status(error) !== 404) throw error;
      }
    },
  };
}
