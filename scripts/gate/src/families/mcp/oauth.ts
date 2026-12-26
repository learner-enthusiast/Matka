import { createServer } from "node:http";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { eq, schema } from "@matka/db/testing";
import type { McpScope } from "@matka/protocol";
import { createClerkClient } from "@clerk/backend";
import fc from "fast-check";
import { createClerkOAuthVerifier } from "../../../../../apps/server/src/clerk.ts";
import { MCP_RESOURCE } from "../../../../../apps/server/test/helpers/mcp.ts";
import { check, same, type Family } from "../../family.ts";
import { allScopes, everything, toolsFor, unwrap, world } from "./world.ts";

const scopes = fc
  .uniqueArray(fc.constantFrom(...allScopes), { maxLength: 11 })
  .map((list) =>
    allScopes.filter(
      (one) => one === "matka:connection:read" || list.includes(one),
    ),
  );
const audiences: Record<string, unknown> = {
  right: [MCP_RESOURCE],
  "one of two": ["https://other.test/mcp", MCP_RESOURCE],
  other: ["https://other.test/mcp"],
  longer: [MCP_RESOURCE + "/x"],
  slash: [MCP_RESOURCE + "/"],
  shorter: [MCP_RESOURCE.slice(0, -1)],
  origin: [new URL(MCP_RESOURCE).origin],
  upper: [MCP_RESOURCE.toUpperCase()],
  empty: [],
  none: undefined,
};
const token = fc.record({
  kind: fc.constant("token"),
  audience: fc.constantFrom(
    ...["right", "right", "right", "right", "right"],
    ...Object.keys(audiences),
  ),
  client: fc.constantFrom("own", "own", "own", "own", "second", "unknown"),
  subject: fc.constantFrom("owner", "owner", "owner", "other", "unknown"),
  state: fc.constantFrom(
    ...["fine", "fine", "fine", "fine", "revoked", "expired", "no end"],
    "in the past",
  ),
  /** What Clerk itself answers. */
  provider: fc.constantFrom(
    ...[200, 200, 200, 200, 200, 200, 400, 401, 404, 422, 429, 500, 503],
  ),
  granted: scopes,
  issued: scopes,
  foreignScopes: fc.boolean(),
});
const credential = fc.record({
  kind: fc.constant("credential"),
  what: fc.constantFrom(
    ...["session", "device", "connection id", "client id", "jwt", "api key"],
    ...["machine token", "path", "long", "empty", "valid", "valid"],
  ),
  where: fc.constantFrom(
    ...["Bearer", "Bearer", "bearer", "BEARER", "Basic", "Token", "query"],
    ...["cookie", "session header", "twice", "body"],
  ),
  method: fc.constantFrom("POST", "POST", "GET", "DELETE", "PUT", "OPTIONS"),
  origin: fc.constantFrom(
    ...[undefined, undefined, "https://evil.test", "null", "own"],
  ),
});
const lifecycle = fc.record({
  kind: fc.constant("lifecycle"),
  granted: fc.tuple(scopes, scopes),
  steps: fc.array(
    fc.record({
      do: fc.constantFrom(
        ...["narrow", "change", "revoke", "expire", "token revoked"],
        ...["sign in again", "provider down", "removal fails", "use"],
      ),
      which: fc.nat({ max: 1 }),
      scopes,
    }),
    { minLength: 1, maxLength: 7 },
  ),
});

type Issued = {
  subject: string;
  client: string;
  scopes: readonly string[];
  aud: unknown;
  revoked: boolean;
  expired: boolean;
  expiration: number | null;
  status: number;
};

export const mcpOAuth: Family = {
  id: "mcp-oauth",
  title: "Tokens, scopes and the life of a connection",
  minimum: 2_000,
  environment:
    "The production verifier with the official Clerk SDK, the production route over real HTTP, and PostgreSQL. A local server answers in the format of Clerk's API. The live lab uses the real Clerk.",
  database: true,
  async open() {
    const known = new Map<string, Issued>();
    const asked: string[] = [];
    const clerk = createServer((request, response) => {
      let body = "";
      request.on("data", (chunk) => (body += String(chunk)));
      request.on("end", () => {
        const value =
          (
            JSON.parse(body || "{}") as {
              access_token?: string;
              token?: string;
            }
          ).access_token ??
          (JSON.parse(body || "{}") as { token?: string }).token ??
          "";
        asked.push(value);
        const found = known.get(value);
        const code = found ? found.status : 404;
        response.writeHead(code, { "content-type": "application/json" });
        response.end(
          JSON.stringify(
            found && code === 200
              ? {
                  ...{ object: "clerk_idp_oauth_access_token", id: "oat_1" },
                  ...{ client_id: found.client, type: "oauth_token" },
                  ...{ subject: found.subject, scopes: found.scopes },
                  ...{ revoked: found.revoked, revocation_reason: null },
                  ...{ expired: found.expired, expiration: found.expiration },
                  ...{ created_at: 1, updated_at: 1, aud: found.aud },
                }
              : { errors: [{ code: "canary-provider", message: "canary" }] },
          ),
        );
      });
    }).listen(0, "127.0.0.1");
    await once(clerk, "listening");
    const config = {
      clerk: {
        publishableKey: "pk_test_ZXhhbXBsZS5jbGVyay5hY2NvdW50cy5kZXYk",
        ...{ secretKey: "sk_test_unused", jwtKey: undefined },
        issuer: "https://example.clerk.accounts.dev",
      },
    };
    const the = await world(
      createClerkOAuthVerifier(
        config,
        MCP_RESOURCE,
        createClerkClient({
          ...{ secretKey: "sk_test_unused", telemetry: { disabled: true } },
          apiUrl: `http://127.0.0.1:${String((clerk.address() as AddressInfo).port)}`,
        }),
      ),
    );
    const { harness, server, database } = the;
    let n = 0;
    const issue = (changes: Partial<Issued>) => {
      const value = "oat_" + String(++n).padStart(32, "a");
      known.set(value, {
        ...{ subject: "", client: "", scopes: allScopes, aud: [MCP_RESOURCE] },
        ...{ revoked: false, expired: false, status: 200 },
        expiration: Math.floor(Date.now() / 1_000) + 3_600,
        ...changes,
      });
      return value;
    };
    /** What a request gets: a status, and the tools if it is let in. */
    const visit = async (value: string) => {
      const response = await fetch(server.origin + "/mcp", {
        method: "POST",
        headers: {
          ...{ authorization: `Bearer ${value}` },
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
          "mcp-protocol-version": "2025-06-18",
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      });
      const text = await response.text();
      check(!text.includes("canary"), "The provider's words got out");
      const { result } = unwrap(text) as {
        result?: { tools: { name: string }[] };
      };
      return {
        status: response.status,
        challenge: response.headers.get("www-authenticate"),
        tools: result?.tools.map(({ name }) => name).sort(),
      };
    };
    const oracles: Record<string, (input: never) => Promise<void>> = {
      async token({
        audience,
        client,
        subject,
        state,
        provider,
        granted,
        issued,
        foreignScopes,
      }: Record<"audience" | "client" | "subject" | "state", string> & {
        provider: number;
        granted: McpScope[];
        issued: McpScope[];
        foreignScopes: boolean;
      }) {
        const { owner } = the.person();
        const mine = await the.create(owner, { scopes: granted });
        const second = await the.create(owner, {
          scopes: ["matka:connection:read"],
        });
        const now = Math.floor(Date.now() / 1_000);
        const value = issue({
          subject:
            { owner, other: "other", unknown: "never_seen" }[subject] ?? "",
          client:
            { own: mine.oauthClientId, second: second.oauthClientId }[client] ??
            "client_x",
          scopes: [
            ...issued,
            ...(foreignScopes ? ["openid", "matka:*", "matka:admin"] : []),
          ],
          aud: audiences[audience],
          revoked: state === "revoked",
          expired: state === "expired",
          expiration:
            state === "no end"
              ? null
              : now + (state === "in the past" ? -5 : 600),
          status: provider,
        });
        const { status, challenge, tools } = await visit(value);
        const usable =
          ["right", "one of two"].includes(audience) &&
          state === "fine" &&
          subject === "owner" &&
          client !== "unknown";
        const expected = [400, 404, 422].includes(provider)
          ? 401
          : provider !== 200
            ? 503
            : usable
              ? 200
              : 401;
        same(status, expected, "Status");
        same(
          challenge?.includes('error="invalid_token"') ?? false,
          expected === 401,
          "Challenge",
        );
        if (expected !== 200) return same(tools, undefined, "Tools");
        const allowed = client === "own" ? granted : ["matka:connection:read"];
        same(
          tools,
          toolsFor(issued.filter((one) => allowed.includes(one))),
          "Tools",
        );
      },

      async credential({
        what,
        where,
        method,
        origin,
      }: Record<"what" | "where" | "method", string> & { origin?: string }) {
        const { owner, machines } = the.person();
        const mine = await the.create(owner);
        const claims = { subject: owner, client: mine.oauthClientId };
        const valid = issue(claims);
        const value =
          {
            ...{ valid, session: `human.${owner}`, device: machines[0]?.token },
            ...{ "connection id": mine.id, "client id": mine.oauthClientId },
            ...{
              jwt: "eyJhbGciOiJub25lIn0.e30.",
              "api key": "ak_" + "a".repeat(32),
            },
            ...{ "machine token": "mt_" + "a".repeat(32), path: "oat_a/../b" },
            ...{ long: "oat_" + "a".repeat(600), empty: "" },
          }[what] ?? "";
        const before = asked.length;
        const headers = new Headers({
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
        });
        const isBearer = where.toLowerCase() === "bearer";
        if (isBearer || ["Basic", "Token"].includes(where))
          headers.set("authorization", `${where} ${value}`);
        else if (where === "twice")
          headers.set("authorization", `Bearer ${value}, Bearer ${value}`);
        else if (where === "cookie")
          headers.set("cookie", `__session=${encodeURIComponent(value)}`);
        else if (where === "session header")
          headers.set("mcp-session-id", encodeURIComponent(value));
        if (origin)
          headers.set(
            "origin",
            origin === "own" ? "http://127.0.0.1:3000" : origin,
          );
        const url =
          server.origin +
          "/mcp" +
          (where === "query"
            ? `?access_token=${encodeURIComponent(value)}`
            : "");
        const response = await fetch(url, {
          ...{ method, headers },
          ...(["GET", "OPTIONS"].includes(method)
            ? {}
            : {
                body: JSON.stringify({
                  ...{ jsonrpc: "2.0", id: 1, method: "tools/list" },
                  ...(where === "body" ? { access_token: value } : {}),
                }),
              }),
        });
        const text = await response.text();
        const inside = what === "valid" && isBearer;
        if (origin && origin !== "own")
          same(response.status, 403, "Another website");
        else if (!inside) same(response.status, 401, "Without a token");
        else
          same(response.status, method === "POST" ? 200 : 405, "With a token");
        check(
          !text.includes(value) || !value,
          "The answer repeats a credential",
        );
        check(
          !harness.logs.lines.join("").includes(valid),
          "The log holds a token",
        );
        if (what !== "valid")
          same(asked.length, before, "Requests about it to the provider");
        // An OAuth token opens nothing else.
        if (inside) {
          same((await harness.me(valid)).status, 401, "As a machine");
          const other = await harness.app.request("/trpc/devices.list", {
            headers: { authorization: `Bearer ${valid}` },
          });
          same(other.status, 401, "As a person");
        }
        harness.logs.lines.length = 0;
      },

      async lifecycle({
        granted,
        steps,
      }: {
        granted: [McpScope[], McpScope[]];
        steps: { do: string; which: number; scopes: McpScope[] }[];
      }) {
        const { owner } = the.person();
        const api = harness.human(owner);
        const { oauth } = harness;
        const model = await Promise.all(
          granted.map(async (own) => {
            const view = await the.create(owner, { scopes: own });
            const token = issue({
              ...{ subject: owner, client: view.oauthClientId, scopes: own },
            });
            return {
              view,
              token,
              granted: own,
              issued: own,
              active: true,
              good: true,
            };
          }),
        );
        let down = false;
        const verify = async () => {
          for (const one of model) {
            const entry = known.get(one.token);
            if (entry) entry.status = down ? 503 : 200;
            const { status, tools } = await visit(one.token);
            const inside = one.active && one.good;
            // A valid token of an ended connection: signing in cannot help.
            const refused = one.good ? 403 : 401;
            same(status, down ? 503 : inside ? 200 : refused, "Access");
            if (!down && inside)
              same(
                tools,
                toolsFor(one.issued.filter((s) => one.granted.includes(s))),
                "Tools",
              );
          }
        };
        await verify();
        for (const step of steps) {
          const one = model[step.which];
          if (!one) continue;
          const connectionId = one.view.id;
          const entry = known.get(one.token);
          switch (step.do) {
            case "narrow":
            case "change": {
              const next =
                step.do === "narrow"
                  ? one.granted.filter((s) => step.scopes.includes(s))
                  : step.scopes;
              const result = await api.connections.update
                .mutate({ connectionId, scopes: next, access: everything })
                .then(
                  () => true,
                  () => false,
                );
              same(result, one.active, "A change");
              if (result) {
                one.granted = next;
                same(
                  oauth.applications.size > 0 &&
                    [...oauth.applications.values()].find(
                      ({ clientId }) => clientId === one.view.oauthClientId,
                    )?.scopes,
                  next,
                  "The provider's scopes",
                );
              }
              break;
            }
            case "revoke":
            case "removal fails": {
              oauth.state.failRemove = step.do === "removal fails";
              const isExpired = !one.active;
              const result = await api.connections.revoke
                .mutate({ connectionId })
                .catch(() => undefined);
              oauth.state.failRemove = false;
              if (!isExpired)
                same(
                  result?.provider,
                  step.do === "revoke" ? "removed" : "unconfirmed",
                  "The provider",
                );
              one.active = false;
              break;
            }
            case "expire":
              await database.db
                .update(schema.mcpConnections)
                .set({
                  createdAt: new Date(Date.now() - 60_000),
                  expiresAt: new Date(Date.now() - 1_000),
                })
                .where(eq(schema.mcpConnections.id, connectionId));
              one.active = false;
              break;
            case "token revoked":
              if (entry) entry.revoked = true;
              one.good = false;
              break;
            case "sign in again":
              // The provider gives no more than the client may ask for.
              one.issued = one.active ? one.granted : one.issued;
              one.good = true;
              one.token = issue({
                ...{ subject: owner, client: one.view.oauthClientId },
                scopes: one.issued,
              });
              break;
            case "provider down":
              down = !down;
          }
          await verify();
        }
        const { items } = await api.connections.list.query();
        for (const one of model)
          same(
            items.find(({ id }) => id === one.view.id)?.state === "active",
            one.active,
            "The state that its owner sees",
          );
      },
    };
    return {
      scenarios: fc.oneof(
        { weight: 5, arbitrary: token },
        { weight: 2, arbitrary: credential },
        { weight: 4, arbitrary: lifecycle },
      ),
      async run(scenario) {
        const { owner } = await the.advance();
        await oracles[scenario.kind]?.(scenario as never);
        await the.tidy(owner);
      },
      async close() {
        await the.close();
        clerk.close();
      },
    };
  },
};
