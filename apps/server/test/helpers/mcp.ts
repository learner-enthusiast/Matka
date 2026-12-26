import { randomUUID } from "node:crypto";
import {
  mcpScopeList,
  type ConnectionView,
  type CreateConnectionInput,
  type McpAccess,
} from "@matka/protocol";
import type { OAuthClients, OAuthVerifier } from "@matka/services/auth";
import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import type { buildHarness } from "./harness.ts";

export const MCP_RESOURCE = "http://api.test/mcp";
export const MCP_ISSUER = "https://issuer.test";
export const allScopes = mcpScopeList;
export const everything: McpAccess = {
  ...{ allDevices: true, devices: [], sessionIds: [] },
};
export const nothing: McpAccess = { ...everything, allDevices: false };

type Claims = {
  subject: string;
  clientId: string;
  scopes: readonly string[];
  expiresAt?: number;
  audience?: string;
};

/**
 * Stands in for the identity provider. The token says what the provider would
 * answer, so this tests everything behind that answer and nothing before it.
 */
export function fakeOAuth() {
  const state = { down: false, verified: 0, failRemove: false };
  const revoked = new Set<string>();
  const applications = new Map<
    string,
    { clientId: string; scopes: readonly string[]; redirectUris?: unknown }
  >();
  const verifier: OAuthVerifier = {
    verify(token) {
      state.verified++;
      if (state.down) return Promise.reject(new Error("canary-provider-down"));
      if (!token.startsWith("oat_") || revoked.has(token))
        return Promise.resolve(undefined);
      try {
        const claims = JSON.parse(
          Buffer.from(token.slice(4), "base64url").toString("utf8"),
        ) as Required<Claims>;
        const { audience, ...rest } = claims;
        return Promise.resolve(audience === MCP_RESOURCE ? rest : undefined);
      } catch {
        return Promise.resolve(undefined);
      }
    },
  };
  const clients: OAuthClients = {
    create({ scopes, redirectUris }) {
      if (state.down) return Promise.reject(new Error("canary-provider-down"));
      const applicationId = "oa_" + randomUUID();
      const clientId = "client-" + randomUUID();
      applications.set(applicationId, { clientId, scopes, redirectUris });
      return Promise.resolve({ applicationId, clientId });
    },
    update(id, { scopes }) {
      const found = applications.get(id);
      if (found) applications.set(id, { ...found, scopes });
      return Promise.resolve();
    },
    remove(id) {
      if (state.failRemove) return Promise.reject(new Error("canary-remove"));
      applications.delete(id);
      return Promise.resolve();
    },
  };
  const token = (claims: Claims) =>
    "oat_" +
    Buffer.from(
      JSON.stringify({
        ...{ audience: MCP_RESOURCE, nonce: randomUUID() },
        expiresAt: Math.floor(Date.now() / 1000) + 3600,
        ...claims,
      }),
    ).toString("base64url");
  return { ...{ verifier, clients, state, revoked, applications, token } };
}

type Harness = ReturnType<typeof buildHarness>;

/** The official client, routed to the in-process app. */
export async function mcpClient(
  harness: Pick<Harness, "app">,
  token: string,
  options: ConstructorParameters<typeof Client>[1] = {},
) {
  const client = new Client({ name: "test", version: "1" }, options);
  await client.connect(
    new StreamableHTTPClientTransport(new URL(MCP_RESOURCE), {
      requestInit: { headers: { authorization: `Bearer ${token}` } },
      fetch: (input, init) => Promise.resolve(harness.app.request(input, init)),
    }),
  );
  /** The result of a call, or the code of its error. */
  const call = async <T = Record<string, unknown>>(
    name: string,
    args: Record<string, unknown> = {},
  ): Promise<{ data?: T; error?: string; message?: string }> => {
    const result = await client.callTool({ name, arguments: args });
    if (!result.isError) return { data: result.structuredContent as T };
    const [content] = result.content;
    const text = content?.type === "text" ? content.text : "";
    try {
      const { error } = JSON.parse(text) as {
        error: { code: string; message: string };
      };
      return { error: error.code, message: error.message };
    } catch {
      return { error: "INVALID_ARGUMENTS", message: text };
    }
  };
  return { client, call, close: () => client.close() };
}

/** A connection that its owner made, and a client that signed in with it. */
export async function connectAgent(
  harness: Harness,
  owner: string,
  changes: Partial<CreateConnectionInput> = {},
) {
  const connection: ConnectionView = await harness
    .human(owner)
    .connections.create.mutate({
      ...{ name: "Helper", clientKind: "claude_code" },
      ...{ scopes: allScopes, access: everything, ...changes },
    });
  const token = harness.oauth.token({
    ...{ subject: owner, clientId: connection.oauthClientId },
    scopes: connection.scopes,
  });
  const agent = await mcpClient(harness, token);
  return { ...agent, connection, token };
}
