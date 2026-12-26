import { afterEach, expect, test, vi } from "vitest";
import {
  createClerkOAuthClients,
  createClerkOAuthVerifier,
} from "../src/clerk.ts";

// The official SDK against answers written like Clerk's. The live lab uses the
// real service.
const resource = "https://mcp.matka.example/mcp";
const config = {
  clerk: {
    publishableKey: "pk_test_ZXhhbXBsZS5jbGVyay5hY2NvdW50cy5kZXYk",
    secretKey: "sk_test_unused",
    jwtKey: undefined,
    issuer: "https://example.clerk.accounts.dev",
  },
};
const token = "oat_" + "a".repeat(32);
const valid = {
  ...{ object: "clerk_idp_oauth_access_token", id: "oat_1" },
  ...{ client_id: "client_1", type: "oauth_token", subject: "user_alice" },
  ...{ scopes: ["matka:connection:read", "offline_access"] },
  ...{ revoked: false, revocation_reason: null, expired: false },
  ...{ expiration: 4_000_000_000, created_at: 1, updated_at: 1 },
  aud: [resource],
};
const calls: { url: string; method: string; body: unknown }[] = [];
function answer(status: number, body: unknown = { errors: [] }) {
  calls.length = 0;
  vi.stubGlobal("fetch", async (input: unknown, init?: RequestInit) => {
    const request = new Request(input as string, init);
    const text = await request.text();
    calls.push({
      ...{ url: request.url, method: request.method },
      body: text ? (JSON.parse(text) as unknown) : undefined,
    });
    return Response.json(body, { status });
  });
}
afterEach(() => {
  vi.unstubAllGlobals();
});
const verify = (value = token) =>
  createClerkOAuthVerifier(config, resource).verify(value);

test("accepts a token that Clerk confirms for this server", async () => {
  answer(200, valid);
  expect(await verify()).toEqual({
    ...{ subject: "user_alice", clientId: "client_1" },
    scopes: ["matka:connection:read", "offline_access"],
    expiresAt: 4_000_000_000,
  });
  expect(calls).toHaveLength(1);
});

test.each([
  ["for another server", { aud: ["https://other.example/mcp"] }],
  ["for a longer address", { aud: [resource + "/x"] }],
  ["for no server", { aud: undefined }],
  ["for an empty list", { aud: [] }],
  ["revoked", { revoked: true }],
  ["expired", { expired: true }],
  ["without an end", { expiration: null }],
])("refuses a token that is %s", async (_label, changes) => {
  answer(200, { ...valid, ...changes });
  expect(await verify()).toBeUndefined();
});

test.each([400, 404, 422])(
  "refuses what Clerk answers with %i",
  async (status) => {
    answer(status);
    expect(await verify()).toBeUndefined();
  },
);

test.each([401, 403, 429, 500, 503])(
  "does not call a token bad when Clerk answers %i",
  async (status) => {
    answer(status);
    await expect(verify()).rejects.toThrow();
  },
);

test("does not call a token bad when Clerk cannot be reached", async () => {
  vi.stubGlobal("fetch", () => Promise.reject(new TypeError("fetch failed")));
  await expect(verify()).rejects.toThrow();
});

test("never sends other credentials to Clerk", async () => {
  answer(200, valid);
  for (const other of [
    ...["matka_dev_" + "a".repeat(43), "ak_" + "a".repeat(32)],
    ...["mt_" + "a".repeat(32), "eyJhbGciOiJub25lIn0.e30.", "", "oat_a/../b"],
  ])
    expect(await verify(other)).toBeUndefined();
  expect(calls).toEqual([]);
});

test("creates public clients and removes them once", async () => {
  const clients = createClerkOAuthClients(config);
  answer(200, {
    object: "oauth_application",
    id: "oa_1",
    client_id: "client_1",
    redirect_uris: [],
  });
  const redirectUris = ["http://localhost:8765/callback"];
  expect(
    await clients.create({
      ...{ name: "Matka: Helper", redirectUris },
      scopes: ["matka:connection:read", "matka:sessions:read"],
    }),
  ).toEqual({ clientId: "client_1", applicationId: "oa_1" });
  expect(calls[0]).toMatchObject({
    method: "POST",
    body: {
      ...{ public: true, redirect_uris: redirectUris },
      scopes: "matka:connection:read matka:sessions:read",
    },
  });
  answer(404);
  await clients.remove("oa_1");
  answer(500);
  await expect(clients.remove("oa_1")).rejects.toThrow();
});
