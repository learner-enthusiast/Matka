import { describe, expect, it } from "vitest";
import { configSchema } from "../src/config.ts";

const env = {
  DATABASE_URL: "postgres://user:pass@127.0.0.1/matka",
  REDIS_URL: "redis://:pass@127.0.0.1:6379",
};
describe("worker configuration", () => {
  it("has bounded defaults that can be changed", () => {
    expect(configSchema.parse(env)).toMatchObject({
      connections: 10,
      concurrency: { commands: 4, critical: 2, events: 3, terminal: 5 },
    });
    expect(
      configSchema.parse({ ...env, WORKER_TERMINAL_CONCURRENCY: "9" }),
    ).toMatchObject({ concurrency: { terminal: 9 } });
  });
  it.each([
    { REDIS_URL: "redis://127.0.0.1:6379" },
    { REDIS_URL: undefined },
    { DATABASE_URL: "mysql://127.0.0.1/matka" },
    { WORKER_TERMINAL_CONCURRENCY: "0" },
    { WORKER_EVENTS_CONCURRENCY: "5000" },
  ])("refuses %o", (change) => {
    expect(configSchema.safeParse({ ...env, ...change }).success).toBe(false);
  });
});
