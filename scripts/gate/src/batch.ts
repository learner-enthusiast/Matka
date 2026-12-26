import { writeFileSync } from "node:fs";
import fc from "fast-check";
import { families, mcpFamilies } from "./families/index.ts";
import { scenarioId, type Scenario } from "./family.ts";

/**
 * Runs one batch in a process of its own.
 *
 *   node src/batch.ts FAMILY SEED COUNT RESULT-FILE
 *
 * The seed decides every input, so a batch can be repeated exactly. Inputs
 * that came before in this batch are skipped and not counted.
 */
const [name, seedText, countText, file] = process.argv.slice(2);
const family = [...families, ...mcpFamilies].find(({ id }) => id === name);
if (!family || !file) throw new Error("Usage: batch.ts FAMILY SEED COUNT FILE");
const [seed, count] = [Number(seedText), Number(countText)];
const started = Date.now();
const passed = new Map<string, string>();
const failures: object[] = [];
let attempts = 0;
let slowest = 0;
const failing = new Set<string>();
/** "fetch failed" alone does not help anyone. */
const explain = (error: unknown) =>
  (
    String(error) +
    (error instanceof Error && error.cause
      ? `, ${JSON.stringify(error.cause, ["code"])}`
      : "")
  ).slice(0, 1_000);

const world = await family.open();
try {
  const property = fc.asyncProperty(
    world.scenarios,
    async (scenario: Scenario) => {
      const id = scenarioId(family.id, scenario);
      if (passed.size >= count || passed.has(id)) return;
      attempts++;
      const begin = Date.now();
      try {
        await world.run(scenario);
      } catch (error) {
        // Before it is made smaller, in case that finds another problem.
        if (!failing.size)
          failures.push({
            seed,
            scenario,
            error: explain(error),
          });
        failing.add(id);
        throw error;
      }
      slowest = Math.max(slowest, Date.now() - begin);
      passed.set(id, scenario.kind);
    },
  );
  const result = await fc.check(property, {
    ...{ seed, numRuns: count * 4 },
    examples: (world.examples ?? []).map((one): [Scenario] => [one]),
    interruptAfterTimeLimit: 1_200_000,
    endOnFailure: process.env["GATE_NO_SHRINK"] !== undefined,
  });
  if (result.failed && result.counterexample)
    failures.push({
      seed: result.seed,
      path: result.counterexamplePath,
      shrinks: result.numShrinks,
      scenario: result.counterexample[0],
      error: String(result.errorInstance).slice(0, 1_000),
    });
} finally {
  try {
    await world.close();
  } catch (error) {
    failures.push({
      seed,
      error: "While closing: " + String(error).slice(0, 1_000),
    });
  }
}
writeFileSync(
  file,
  JSON.stringify({
    ...{ family: family.id, seed, count, attempts, slowestMs: slowest },
    ...{ failedAttempts: failing.size, ms: Date.now() - started, failures },
    memoryMb: Math.round(process.memoryUsage().rss / 1_048_576),
    passed: Object.fromEntries(passed),
  }),
);
process.exit(failures.length ? 1 : 0);
