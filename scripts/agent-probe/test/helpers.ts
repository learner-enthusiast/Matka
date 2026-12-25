import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Agent } from "../src/events.ts";

type Payload = Record<string, unknown>;
const load = (directory: string) =>
  (
    JSON.parse(
      readFileSync(
        join(import.meta.dirname, "../fixtures", directory, "events.json"),
        "utf8",
      ),
    ) as { events: Record<string, Payload> }
  ).events;

/** Sanitized payloads that the real agents sent to the lab's hooks. */
export const fixtures: Record<Agent, Record<string, Payload>> = {
  claude_code: load("claude"),
  codex: load("codex"),
};
export function fixture(agent: Agent, event: string, changes: Payload = {}) {
  const payload = fixtures[agent][event];
  if (!payload) throw new Error(`No fixture for ${agent} ${event}`);
  return { ...payload, ...changes };
}
