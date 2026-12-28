import type { AgentStatus, LifecycleEvent } from "@matka/protocol";
import { nextStatus } from "@matka/core/tracking";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Questions } from "../src/local/questions.ts";

const one = { agent: "cursor", sessionId: "session-aaaaaaaa" } as const;
const other = { agent: "cursor", sessionId: "session-bbbbbbbb" } as const;
const PID = 4_000;
let status: AgentStatus | undefined;
let shells: number[] | undefined;
let said: string[];
let questions: Questions;
/** As the registry does it. */
const happens = (event: LifecycleEvent) => {
  said.push(event.type);
  status = nextStatus(status ?? "unknown", event);
};
beforeEach(() => {
  vi.useFakeTimers();
  [status, shells, said] = ["working", [1, 2], []];
  questions = new Questions({
    status: ({ sessionId }) => (sessionId === one.sessionId ? status : "idle"),
    report: (_, event) => {
      happens(event);
    },
    shells: () => Promise.resolve(shells),
  });
});
afterEach(() => {
  questions.stop();
  vi.useRealTimers();
});
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const over = (type: "tool.finished" | "turn.interrupted", call?: string) => {
  questions.seen({
    ...one,
    occurredAt: new Date().toISOString(),
    ...(call ? { toolCallId: call } : {}),
    event: type === "tool.finished" ? { type, tool: "Shell" } : { type },
  });
};

test("a command that does not start is a question, until it starts", async () => {
  await questions.announced(one, "a", PID);
  await pass(2_500);
  expect(said).toEqual([]);
  await pass(1_000);
  expect(said).toEqual(["permission.requested"]);
  // Said once, however long the person is away.
  await pass(3_600_000);
  expect(said).toHaveLength(1);
  shells = [1, 2, 3];
  await pass(1_000);
  expect(said).toEqual(["permission.requested", "permission.answered"]);
  await pass(60_000);
  over("tool.finished", "a");
  shells = [1, 2];
  await pass(60_000);
  expect(said).toHaveLength(2);
});

test("a command that starts at once is no question", async () => {
  await questions.announced(one, "a", PID);
  shells = [1, 2, 3];
  await pass(600_000);
  expect(said).toEqual([]);
  // Nor one that ended before anybody looked.
  over("tool.finished", "a");
  shells = [1, 2];
  await questions.announced(one, "b", PID);
  over("tool.finished", "b");
  await pass(60_000);
  expect(said).toEqual([]);
});

test("a short hook of somebody else does not hide the question", async () => {
  await questions.announced(one, "a", PID);
  shells = [1, 2, 9];
  await pass(1_000);
  shells = [1, 2];
  await pass(3_000);
  expect(said).toEqual(["permission.requested"]);
});

test("of two commands, one runs and one waits", async () => {
  await questions.announced(one, "a", PID);
  shells = [1, 2, 3];
  await questions.announced(one, "b", PID);
  await pass(4_000);
  expect(said).toEqual(["permission.requested"]);
  // The first ends. The second still has to be allowed.
  over("tool.finished", "a");
  shells = [1, 2];
  status = "working";
  await pass(2_000);
  expect(said).toHaveLength(2);
  shells = [1, 2, 4];
  await pass(1_000);
  expect(said.at(-1)).toBe("permission.answered");
});

test("nothing is said once the turn, the session or the program is over", async () => {
  await questions.announced(one, "a", PID);
  over("turn.interrupted");
  await pass(10_000);
  await questions.announced(one, "b", PID);
  // Another session has nothing to do with it.
  questions.seen({
    ...{ ...other, occurredAt: new Date().toISOString() },
    event: { type: "session.ended" },
  });
  shells = undefined;
  await pass(10_000);
  shells = [1, 2];
  await pass(10_000);
  expect(said).toEqual([]);
  // A program that cannot be looked at is not watched at all.
  shells = undefined;
  await questions.announced(one, "c", PID);
  shells = [];
  await pass(10_000);
  expect(said).toEqual([]);
});

test("what an agent shows becomes events, once each and in order", async () => {
  questions.state(one, "working", 1);
  questions.state(one, "asking", 5);
  questions.state(one, "asking", 6);
  // Overtaken by the two after it.
  questions.state(one, "working", 2);
  expect(said).toEqual(["permission.requested"]);
  questions.state(one, "working", 7);
  questions.state(one, "working", 8);
  expect(said).toEqual(["permission.requested", "permission.answered"]);

  // The end of a turn is also reported by a hook.
  questions.state(one, "idle", 9);
  await pass(500);
  happens({ type: "turn.completed" });
  await pass(10_000);
  expect(said).toHaveLength(3);

  // Refused, which no hook reports.
  happens({ type: "prompt.submitted" });
  questions.state(one, "asking", 10);
  questions.state(one, "idle", 11);
  await pass(4_000);
  expect(said.slice(4)).toEqual(["permission.requested", "turn.interrupted"]);

  // Idle for a moment before the next prompt.
  happens({ type: "prompt.submitted" });
  questions.state(one, "idle", 12);
  await pass(1_000);
  questions.state(one, "working", 13);
  await pass(10_000);
  expect(status).toBe("working");

  // Nobody knows this session, or it ended.
  status = undefined;
  const before = said.length;
  questions.state(one, "asking", 14);
  questions.state(one, "idle", 15);
  await pass(10_000);
  expect(said).toHaveLength(before);
});
