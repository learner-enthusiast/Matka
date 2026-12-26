import { readFileSync } from "node:fs";
import { mcpScopes } from "@matka/protocol";
import { router } from "@matka/trpc/server";
import { toolNames } from "@matka/mcp";
import { expect, test } from "vitest";

const text = readFileSync(
  new URL("../../../docs/mcp/api-parity.md", import.meta.url),
  "utf8",
);
/** The first cells of all tables, without their marks. */
const listed = [...text.matchAll(/^\| `([^`]+)`/gmu)].map(([, name]) => name);

test("the parity table covers the whole API, every tool and every scope", () => {
  const { procedures } = router._def as unknown as {
    procedures: Record<string, unknown>;
  };
  const known = [...Object.keys(procedures), ...toolNames];
  expect(known.length).toBeGreaterThan(30);
  // A new procedure or tool needs a decision there.
  expect(known.filter((name) => !listed.includes(name))).toEqual([]);
  for (const scope of Object.keys(mcpScopes)) expect(text).toContain(scope);
});
