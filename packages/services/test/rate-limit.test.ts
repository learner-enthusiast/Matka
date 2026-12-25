import { expect, test } from "vitest";
import { RateLimiter } from "../src/utils/rate-limiter.ts";

test("limits per key, reports the wait and recovers after the window", () => {
  let now = 0;
  const limiter = new RateLimiter(2, 10_000, { now: () => now });
  expect([1, 2].map(() => limiter.attempt("a"))).toEqual([0, 0]);
  now = 4_000;
  expect(limiter.attempt("a")).toBe(6);
  expect(limiter.attempt("b")).toBe(0);
  now = 10_000;
  expect(limiter.attempt("a")).toBe(0);
});

test("memory stays bounded when keys are never repeated", () => {
  const limiter = new RateLimiter(1, 60_000, { maxKeys: 3, now: () => 0 });
  for (const key of ["a", "b", "c", "d"]) limiter.attempt(key);
  expect(limiter.attempt("d")).toBeGreaterThan(0);
  expect(limiter.attempt("a")).toBe(0);
});
