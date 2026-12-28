import { createHash } from "node:crypto";
import type fc from "fast-check";

export type Json =
  | null
  | boolean
  | number
  | string
  | readonly Json[]
  | { readonly [key: string]: Json | undefined };
/** `kind` groups scenarios in the report. The rest is the whole input. */
export type Scenario = { readonly kind: string } & {
  readonly [key: string]: Json | undefined;
};
export type Open = {
  scenarios: fc.Arbitrary<Scenario>;
  /** Inputs that once failed. Every batch starts with them. */
  examples?: readonly Scenario[];
  /** Throws when the product did not do what the scenario's oracle says. */
  run: (scenario: Scenario) => Promise<void> | void;
  close: () => Promise<void> | void;
};
export type Family = {
  id: string;
  title: string;
  minimum: number;
  /** What is real and what is simulated. */
  environment: string;
  database: boolean;
  redis?: true;
  open: () => Promise<Open> | Open;
};

const canonical = (value: unknown): unknown =>
  Array.isArray(value)
    ? value.map(canonical)
    : value && typeof value === "object"
      ? Object.fromEntries(
          Object.entries(value)
            .filter(([, item]) => item !== undefined)
            .sort(([a], [b]) => (a < b ? -1 : 1))
            .map(([key, item]) => [key, canonical(item)]),
        )
      : value;
/** Equal inputs have equal IDs, so repeating one never counts twice. */
export const scenarioId = (family: string, scenario: Scenario) =>
  createHash("sha256")
    .update(family + JSON.stringify(canonical(scenario)))
    .digest("hex")
    .slice(0, 16);

export function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}
export function same(actual: unknown, expected: unknown, message: string) {
  const [a, b] = [actual, expected].map((value) =>
    JSON.stringify(canonical(value)),
  );
  if (a !== b)
    throw new Error(`${message}: got ${String(a)}, expected ${String(b)}`);
}
