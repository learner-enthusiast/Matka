import { Writable } from "node:stream";
import { createLogger } from "@matka/logger";

export type LogRecord = Record<string, unknown>;

/** The real logger, writing to memory. */
export function captureLogs() {
  const lines: string[] = [];
  const logger = createLogger({
    service: "matka-server",
    level: "debug",
    stream: new Writable({
      write(chunk, _encoding, done) {
        lines.push(String(chunk));
        done();
      },
    }),
  });
  const records = (event?: string) =>
    lines
      .map((line) => JSON.parse(line) as LogRecord)
      .filter((record) => !event || record["event"] === event);
  return { lines, logger, records };
}

/** Parses a child process's stdout. Every line must be a complete record. */
export const parseLog = (stdout: string) =>
  stdout
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const { timestamp, service, ...rest } = JSON.parse(line) as LogRecord;
      if (
        service !== "matka-server" ||
        Number.isNaN(Date.parse(String(timestamp)))
      )
        throw new Error("Malformed log record");
      return rest;
    });
