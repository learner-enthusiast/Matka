import { expect, it } from "vitest";
import {
  endRunRequestSchema,
  ingestHttpStatus,
  ingestRequestSchema,
  ingestResponseSchema,
} from "../src/index.ts";

const id = (digit: number) =>
  `00000000-0000-4000-8000-${String(digit).padStart(12, "0")}`;
const time = "2026-01-01T00:00:00.000Z";
const item = (seq: string, changes: object = {}) => ({
  ...{ id: id(Number(seq.slice(-3))), seq, occurredAt: time },
  ...{ hook: "Stop", status: "idle", event: { type: "turn.completed" } },
  ...changes,
});
const first = {
  ...{ id: id(1), seq: "1", occurredAt: time, status: "unknown" },
  event: { type: "tracking.started" },
};
const request = (...events: object[]) => ({
  v: 1,
  run: {
    ...{ id: id(500), agent: "codex", agentSessionId: "session-1" },
    startedAt: time,
  },
  events,
});
const valid = (value: unknown) => ingestRequestSchema.safeParse(value).success;

it("round-trips batches, including sequences beyond safe integers", () => {
  for (const batch of [
    request(first, item("2"), item("3")),
    request(item("9007199254740993"), item("9007199254740994")),
    request(item("9223372036854775807")),
  ])
    expect(
      ingestRequestSchema.parse(JSON.parse(JSON.stringify(batch))),
    ).toEqual(batch);
});

it("requires order, a proper start and unique IDs", () => {
  expect(valid(request(item("2"), item("4")))).toBe(false);
  expect(valid(request(item("3"), item("2")))).toBe(false);
  expect(valid(request(item("2"), item("2")))).toBe(false);
  expect(valid(request(item("2"), item("3", { id: id(2) })))).toBe(false);
  expect(valid(request(item("1")))).toBe(false);
  expect(valid(request({ ...first, seq: "2" }))).toBe(false);
  expect(valid(request({ ...first, hook: "Stop" }))).toBe(false);
  // Must be refused, not thrown.
  for (const seq of ["", "x", "1.5", "1e3", "٣", " 2", "9".repeat(400)])
    expect(valid(request(item("2"), item("3", { seq })))).toBe(false);
});

it("does not confuse the end of the agent with other events", () => {
  expect(valid(request(item("2", { status: "ended" })))).toBe(false);
  const event = { type: "session.ended" };
  expect(valid(request(item("2", { status: "ended", event })))).toBe(true);
  // Reported late, when something newer is already known.
  expect(valid(request(item("2", { event })))).toBe(true);
});

it("has no room for content, owners or devices", () => {
  const change = (event: object) => valid(request(item("2", { event })));
  expect(change({ type: "tool.started", category: "shell" })).toBe(true);
  expect(change({ type: "tool.started", tool: "Bash" })).toBe(false);
  expect(change({ type: "prompt.submitted", prompt: "x" })).toBe(false);
  expect(valid({ ...request(first), userId: id(1) })).toBe(false);
  expect(valid({ ...request(first), deviceId: id(1) })).toBe(false);
});

it("answers have a status, and ending names a known reason", () => {
  for (const response of [
    { status: "committed", committedSeq: "2", accepted: 1, duplicates: 1 },
    { status: "gap", expectedSeq: "1" },
    { status: "conflict", reason: "run_closed" },
  ] as const) {
    const { status } = response;
    expect(ingestResponseSchema.parse(response)).toEqual(response);
    expect(ingestHttpStatus[status]).toBe(
      response.status === "committed" ? 200 : 409,
    );
  }
  const end = { v: 1, runId: id(1), endedAt: time, reason: "unshared" };
  expect(endRunRequestSchema.parse(end)).toEqual(end);
  expect(
    endRunRequestSchema.safeParse({ ...end, reason: "because" }).success,
  ).toBe(false);
});
