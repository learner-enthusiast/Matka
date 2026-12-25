import { expect, it } from "vitest";
import {
  agentSessionIdSchema,
  localRequestSchema,
  localResponseSchema,
  localResults,
  sequenceSchema,
  sessionEventSchema,
} from "../src/index.ts";

const id = "00000000-0000-4000-8000-000000000001";
const sessionId = "00000000-0000-4000-8000-00000000000a";
const occurredAt = "2026-01-01T00:00:00.000Z";
const observe = {
  v: 1,
  id,
  type: "observe",
  observation: {
    agent: "codex",
    sessionId,
    occurredAt,
    event: { type: "tool.started", tool: "Bash" },
  },
};
const observing = (changes: object) => ({
  ...observe,
  observation: { ...observe.observation, ...changes },
});
const valid = (value: unknown) => localRequestSchema.safeParse(value).success;

it("round-trips requests, responses and events", () => {
  const selector = { agent: "codex", id: sessionId };
  for (const request of [
    observe,
    { ...observe, type: "control", action: "start" },
    { v: 1, id, type: "sessions" },
    { v: 1, id, type: "status" },
    { v: 1, id, type: "track", selector },
    { v: 1, id, type: "events", selector: { id: "0000000a" }, limit: 5 },
  ])
    expect(
      localRequestSchema.parse(JSON.parse(JSON.stringify(request))),
    ).toEqual(request);
  const event = {
    v: 1,
    id,
    runId: id,
    seq: "9007199254740993",
    occurredAt,
    event: { type: "turn.completed" },
  };
  // A JSON number would have been rounded to ...992.
  expect(sessionEventSchema.parse(JSON.parse(JSON.stringify(event)))).toEqual(
    event,
  );
  for (const response of [
    { v: 1, id, ok: true, result: {} },
    { v: 1, id: null, ok: false, error: { code: "invalid_request" } },
  ])
    expect(localResponseSchema.parse(response)).toEqual(response);
  expect(localResults.observe.parse({})).toEqual({});
});

it("rejects unknown versions, requests, events and agents", () => {
  expect(valid({ ...observe, v: 2 })).toBe(false);
  expect(valid({ ...observe, type: "approve" })).toBe(false);
  expect(valid(observing({ event: { type: "tool.exploded" } }))).toBe(false);
  expect(valid(observing({ agent: "other" }))).toBe(false);
});

it("rejects missing, malformed and conflicting identity", () => {
  const selector = (value: object) =>
    valid({ v: 1, id, type: "track", selector: value });
  expect(valid(observing({ sessionId: undefined }))).toBe(false);
  expect(valid(observing({ sessionId: "short" }))).toBe(false);
  expect(valid(observing({ sessionId: "bad id\u001b[31m" }))).toBe(false);
  expect(valid({ ...observe, id: "1" })).toBe(false);
  expect(selector({})).toBe(false);
  expect(selector({ agent: "codex" })).toBe(false);
  expect(selector({ id: sessionId, sessionId: "another-session" })).toBe(false);
  expect(agentSessionIdSchema.safeParse("x".repeat(129)).success).toBe(false);
});

it("has no place for content", () => {
  for (const extra of [
    { prompt: "secret" },
    { cwd: "/home/someone" },
    { transcriptPath: "/x" },
    { event: { type: "tool.started", tool: "Bash", input: "rm" } },
    { event: { type: "tool.started", tool: "rm -rf /" } },
  ])
    expect(valid(observing(extra))).toBe(false);
});

it("limits sequences to positive PostgreSQL bigints", () => {
  for (const seq of ["1", "9223372036854775807"])
    expect(sequenceSchema.safeParse(seq).success).toBe(true);
  for (const seq of ["0", "-1", "01", "1.5", "9223372036854775808", 1])
    expect(sequenceSchema.safeParse(seq).success).toBe(false);
});
