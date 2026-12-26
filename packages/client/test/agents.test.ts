import { mcpScopes, type McpAuditEntry, type McpScope } from "@matka/protocol";
import { expect, test } from "vitest";
import {
  agentActionText,
  isChange,
  setupSteps,
  type SetupStep,
} from "../src/index.ts";

const entry = (action: string, outcome: string) =>
  agentActionText({ action, outcome } as McpAuditEntry);

test("a refused attempt never reads as if it had worked", () => {
  expect(entry("approve", "recorded")).toBe("Approved a request.");
  for (const outcome of ["forbidden", "not_found", "already_answered"])
    expect(entry("approve", outcome)).toMatch(/^Tried: /u);
});

test("setup names the connection's own scopes and holds no secret", () => {
  const scopes: McpScope[] = ["matka:connection:read", "matka:devices:read"];
  const text = (steps: SetupStep[]) => steps.map(({ copy }) => copy).join("\n");
  const base = { oauthClientId: "client123", scopes };
  const url = "https://mcp.test/mcp";
  const claude = text(setupSteps({ ...base, clientKind: "claude_code" }, url));
  const json = /'(.+)'/u.exec(claude)?.[1] ?? "";
  expect(JSON.parse(json)).toEqual({
    ...{ type: "http", url },
    oauth: {
      ...{ clientId: "client123", callbackPort: 8765 },
      scopes: scopes.join(" "),
    },
  });
  for (const clientKind of ["claude_code", "codex", "other"] as const) {
    const all = text(setupSteps({ ...base, clientKind }, url));
    expect(all).toContain("client123");
    for (const scope of Object.keys(mcpScopes))
      expect([scope, all.includes(scope)]).toEqual([
        scope,
        (scopes as string[]).includes(scope),
      ]);
    expect(all).not.toMatch(/secret|token/iu);
  }
});

test("taking messages counts as doing, because it empties the mailbox", () => {
  expect(isChange("matka:messages:read")).toBe(true);
  expect(isChange("matka:events:read")).toBe(false);
  expect(isChange("matka:inputs:approve")).toBe(true);
});
