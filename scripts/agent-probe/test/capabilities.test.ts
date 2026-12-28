import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { recordSchema } from "../src/capabilities.ts";

const root = join(import.meta.dirname, "..");
const load = (path: string) =>
  JSON.parse(readFileSync(join(root, path), "utf8")) as Record<string, unknown>;
const { agents } = recordSchema.parse(load("fixtures/capabilities.json"));

test("whatever is called proved names evidence that exists", () => {
  for (const [agent, { can }] of Object.entries(agents))
    for (const [name, one] of Object.entries(can)) {
      if (!("evidence" in one)) continue;
      const [file = "", experiment] = one.evidence.split("#");
      const report = load(file);
      if (!experiment) continue;
      const results = (report["results"] ?? report["agents"]) as object;
      expect(results, `${agent} ${name}`).toHaveProperty(experiment);
      expect(
        JSON.stringify(results[experiment as keyof typeof results]),
      ).not.toContain('"failed"');
    }
});

test("an agent that could not be tried has nothing proved", () => {
  for (const { version, blocked, can } of Object.values(agents))
    if (blocked !== undefined || version === null)
      for (const { state } of Object.values(can))
        expect(["documented", "unsupported", "unknown"]).toContain(state);
});
