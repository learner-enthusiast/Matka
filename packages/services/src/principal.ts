import type { McpScope } from "@matka/protocol";

export type HumanPrincipal = {
  kind: "human";
  /** Internal users.id. Every ownership check uses this value. */
  userId: string;
};
/**
 * An agent that a person connected over MCP. It acts for that person within
 * its grant. Which agent session is calling is unknown.
 */
export type ConnectionPrincipal = {
  kind: "connection";
  connectionId: string;
  userId: string;
  name: string;
  /** Granted by the person in Matka and present in the OAuth token. */
  scopes: readonly McpScope[];
  expiresAt: Date;
  requestId?: string;
};
export type DevicePrincipal = {
  kind: "device";
  deviceId: string;
  credentialId: string;
  userId: string;
};
export type Principal =
  { kind: "anonymous" } | HumanPrincipal | DevicePrincipal;

/** Resolves a bearer token to a verified Clerk user ID, or undefined. */
export interface HumanVerifier {
  verify(token: string): Promise<string | undefined>;
}

/** What an OAuth access token says, once the provider confirmed it. */
export type VerifiedOAuthToken = {
  /** The provider's ID of the person. */
  subject: string;
  clientId: string;
  scopes: readonly string[];
  /** Seconds since 1970. */
  expiresAt: number;
};
export interface OAuthVerifier {
  /**
   * Undefined for anything but a valid access token for this server's MCP
   * address. Throws AUTH_UNAVAILABLE when that cannot be determined.
   */
  verify(token: string): Promise<VerifiedOAuthToken | undefined>;
}

/** Public OAuth clients at the identity provider, one for each connection. */
export interface OAuthClients {
  create(client: {
    name: string;
    redirectUris: readonly string[];
    scopes: readonly McpScope[];
  }): Promise<{ clientId: string; applicationId: string }>;
  update(
    applicationId: string,
    client: { name: string; scopes: readonly McpScope[] },
  ): Promise<void>;
  /** Also ends every token of the client. Succeeds when it is gone already. */
  remove(applicationId: string): Promise<void>;
}

/** A person's own agent whose connection to Matka is over. */
export type EndedConnection = { kind: "ended"; ended: "expired" | "revoked" };
