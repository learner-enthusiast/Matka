import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Signal } from "@matka/protocol";
import {
  createReader,
  nothingRead,
  type Reader,
  type Reading,
} from "../src/index.ts";

let seen: Reading<number>;
let tell: (signal: Signal) => void;
let reader: Reader;
const load = vi.fn<(options: { signal: AbortSignal }) => Promise<number>>();
const unsubscribe = vi.fn();
const start = () => {
  reader = createReader<number>({
    load,
    concerns: ({ type }) => type === "session",
    subscribe: (listener) => {
      tell = listener;
      return unsubscribe;
    },
    onChange: (change) => {
      seen = change(seen);
    },
    gapMs: 1_000,
  });
};
const session: Signal = {
  type: "session",
  sessionId: "00000000-0000-4000-8000-000000000001",
};
beforeEach(() => {
  vi.useFakeTimers();
  seen = nothingRead;
  load.mockReset();
  unsubscribe.mockReset();
});
afterEach(() => {
  reader.close();
  vi.useRealTimers();
});

test("a burst of signals causes one more reading", async () => {
  let n = 0;
  load.mockImplementation(() => Promise.resolve(++n));
  start();
  await vi.advanceTimersByTimeAsync(0);
  expect(seen).toMatchObject({ data: 1, error: "" });
  for (let i = 0; i < 20; i++) tell(session);
  tell({ type: "devices" });
  await vi.advanceTimersByTimeAsync(5_000);
  expect(load).toHaveBeenCalledTimes(2);
  // Somebody else's change is none of its business.
  tell({ type: "devices" });
  await vi.advanceTimersByTimeAsync(5_000);
  expect(load).toHaveBeenCalledTimes(2);
  // A new connection may have missed anything.
  tell({ type: "ready" });
  await vi.advanceTimersByTimeAsync(5_000);
  expect(load).toHaveBeenCalledTimes(3);
});
test("requests never overlap, and a change during one is not lost", async () => {
  const answers: ((n: number) => void)[] = [];
  load.mockImplementation(
    () => new Promise((resolve) => void answers.push(resolve)),
  );
  start();
  const later = reader.refresh();
  expect(load).toHaveBeenCalledTimes(1);
  answers[0]?.(1);
  await vi.advanceTimersByTimeAsync(0);
  expect(load).toHaveBeenCalledTimes(2);
  answers[1]?.(2);
  await later;
  expect(seen.data).toBe(2);
});
test("without a connection it keeps what it has and tries again", async () => {
  load.mockResolvedValueOnce(1).mockRejectedValueOnce(new Error("offline"));
  load.mockResolvedValue(3);
  start();
  await vi.advanceTimersByTimeAsync(0);
  void reader.refresh();
  await vi.advanceTimersByTimeAsync(0);
  expect(seen.data).toBe(1);
  expect(seen.error).not.toBe("");
  await vi.advanceTimersByTimeAsync(1_000);
  expect(seen).toMatchObject({ data: 3, error: "" });
});
test("after closing, nothing is read, tried again or shown", async () => {
  load.mockRejectedValueOnce(new Error("offline")).mockResolvedValue(9);
  start();
  await vi.advanceTimersByTimeAsync(0);
  reader.close();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(load).toHaveBeenCalledTimes(1);
  expect(load.mock.calls[0]?.[0].signal.aborted).toBe(true);
  expect(unsubscribe).toHaveBeenCalledTimes(1);
  expect(seen.data).toBeUndefined();
});
