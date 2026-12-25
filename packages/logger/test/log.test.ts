import { Writable } from "node:stream";
import { expect, test } from "vitest";
import { createLogger, describeError, type LogLevel } from "../src/index.ts";

function capture(level?: LogLevel) {
  const lines: string[] = [];
  const stream = new Writable({
    write(chunk, _encoding, done) {
      lines.push(String(chunk));
      done();
    },
  });
  const logger = createLogger({
    service: "test",
    stream,
    ...(level ? { level } : {}),
  });
  return { lines, logger };
}
const parse = (line = "") => JSON.parse(line) as Record<string, unknown>;

test("writes one structured line per event and honours the level", () => {
  const { lines, logger } = capture();
  logger.debug("listening");
  logger.info("listening", { port: 4000 });
  expect(lines).toHaveLength(1);
  const { timestamp, ...record } = parse(lines[0]);
  expect(record).toEqual({
    level: "info",
    service: "test",
    event: "listening",
    port: 4000,
  });
  expect(new Date(String(timestamp)).toISOString()).toBe(timestamp);
  const debug = capture("debug");
  debug.logger.debug("listening");
  expect(debug.lines).toHaveLength(1);
});

test("drops unknown fields and values of the wrong shape", () => {
  const { lines, logger } = capture();
  const hostile = {
    port: Number.NaN,
    token: "sentinel",
    authorization: "Bearer sentinel",
    requestId: "sentinel",
    route: "/trpc/x?code=sentinel",
    method: "GET\nsentinel",
    errorName: "sentinel: secret",
    errorCode: "sentinel",
    errorFrames: ["at sentinel"],
  };
  logger.info("listening", hostile);
  expect(lines.join("")).not.toContain("sentinel");
  expect(lines).toHaveLength(1);
});

test("describes errors without messages, even forged stack lines", () => {
  const cause = Object.assign(
    new Error("password=sentinel\n    at sentinel (sentinel.js:1:1)"),
    { code: "42P01" },
  );
  const described = describeError(new Error("sentinel query", { cause }));
  expect(described).toMatchObject({ errorName: "Error", errorCode: "42P01" });
  expect(described.errorFrames?.[0]).toMatch(/log\.test\.ts:\d+:\d+/u);
  expect(JSON.stringify(described)).not.toContain("sentinel");

  const changed = new Error("before");
  void changed.stack; // Rendered now, so it keeps the old message.
  changed.message = "sentinel";
  expect(describeError(changed).errorFrames).toEqual([]);
  expect(describeError("sentinel")).toEqual({ errorName: "NonError" });
});
