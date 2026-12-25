import { randomBytes } from "node:crypto";
import {
  constants,
  chmodSync,
  closeSync,
  fstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  writeFileSync,
  writeSync,
} from "node:fs";
import { join } from "node:path";
import type { Report } from "./inspect.ts";

const REPORT = "report.jsonl";
const KEY = "correlation.key";
const MAX_REPORT_BYTES = 5 * 1024 * 1024;

/** Run once per test. The key makes session hashes useless elsewhere. */
export function createReportDirectory(directory: string): void {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  chmodSync(directory, 0o700);
  writeFileSync(join(directory, KEY), randomBytes(32), {
    flag: "wx",
    mode: 0o600,
  });
}

export function readKey(directory: string): Buffer {
  const key = readFileSync(join(directory, KEY));
  if (key.length !== 32) throw new Error("Invalid correlation key");
  return key;
}

/** One O_APPEND write per report, so concurrent hooks never interleave. */
export function appendReport(directory: string, report: Report): void {
  const { O_APPEND, O_CREAT, O_NOFOLLOW, O_WRONLY } = constants;
  const file = openSync(
    join(directory, REPORT),
    O_APPEND | O_CREAT | O_NOFOLLOW | O_WRONLY,
    0o600,
  );
  try {
    if (fstatSync(file).size > MAX_REPORT_BYTES) return;
    writeSync(file, JSON.stringify(report) + "\n");
  } finally {
    closeSync(file);
  }
}
