import { execFileSync, spawn } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { MAX_INPUT_BYTES } from "../src/inspect.ts";
import { fixture } from "./helpers.ts";

const main = join(import.meta.dirname, "../src/main.ts");
const manual = join(import.meta.dirname, "../lab/manual.ts");
let root: string;
let report: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "matka-probe-"));
  report = join(root, "report");
  execFileSync(process.execPath, [main, "--init", report]);
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

/** `undefined` input leaves stdin open, like an agent that never closes it. */
function probe(input: string | undefined, args?: string[]) {
  const started = Date.now();
  const child = spawn(process.execPath, [
    main,
    ...(args ?? ["--agent", "codex", "--event", "Stop", "--report", report]),
  ]);
  let output = "";
  child.stdout.on("data", (chunk) => (output += String(chunk)));
  child.stderr.on("data", (chunk) => (output += String(chunk)));
  // The probe may exit before it has read an oversized payload.
  child.stdin.on("error", () => undefined);
  if (input !== undefined) child.stdin.end(input);
  return new Promise<{ code: number | null; output: string; ms: number }>(
    (resolve) =>
      child.on("close", (code) => {
        child.stdin.destroy();
        resolve({ code, output, ms: Date.now() - started });
      }),
  );
}
const lines = () =>
  readFileSync(join(report, "report.jsonl"), "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line) as Record<string, unknown>);
const stop = (session: string) =>
  JSON.stringify(fixture("codex", "Stop", { session_id: session }));
const neutral = { code: 0, output: "" };

it("reports a valid event and says nothing to the agent", async () => {
  expect(await probe(stop("a"))).toMatchObject(neutral);
  expect(lines()).toHaveLength(1);
  expect(lines()[0]).toHaveProperty("session");
  expect(statSync(report).mode & 0o777).toBe(0o700);
  expect(statSync(join(report, "report.jsonl")).mode & 0o777).toBe(0o600);
  expect(statSync(join(report, "correlation.key")).mode & 0o777).toBe(0o600);
});

it("stays neutral for unusable input", async () => {
  const inputs = ["{", "", "x".repeat(MAX_INPUT_BYTES * 2)];
  for (const input of inputs) expect(await probe(input)).toMatchObject(neutral);
  expect(lines().map((line) => line["rejected"])).toEqual([
    "malformed_json",
    "malformed_json",
    "too_large",
  ]);
});

it("gives up on a stdin that never closes", async () => {
  const result = await probe(undefined);
  expect(result).toMatchObject(neutral);
  expect(result.ms).toBeLessThan(5_000);
  expect(lines()[0]).toHaveProperty("rejected", "timeout");
});

it("stays neutral when it is misconfigured", async () => {
  const missing = join(root, "missing");
  for (const args of [
    [],
    ["--agent", "other", "--event", "Stop", "--report", report],
    ["--agent", "codex", "--event", "Stop", "--report", missing],
  ])
    expect(await probe(stop("a"), args)).toMatchObject(neutral);
  expect(existsSync(missing)).toBe(false);
  expect(existsSync(join(report, "report.jsonl"))).toBe(false);
});

it("keeps concurrent sessions in one directory apart", async () => {
  const results = await Promise.all(
    Array.from({ length: 12 }, (_, index) =>
      probe(stop(index % 2 ? "a" : "b")),
    ),
  );
  for (const result of results) expect(result).toMatchObject(neutral);
  const sessions = lines().map((line) => line["session"]);
  expect(sessions).toHaveLength(12);
  const [first] = sessions;
  expect(new Set(sessions).size).toBe(2);
  expect(sessions.filter((session) => session === first)).toHaveLength(6);
});

it("prepares a manual test directory whose hooks work", () => {
  const target = join(root, "it's manual");
  execFileSync(process.execPath, [manual, target, "1"]);
  const settings = JSON.parse(
    readFileSync(join(target, "claude-settings.json"), "utf8"),
  ) as {
    hooks: Record<string, [{ hooks: [{ command: string }] }]>;
  };
  const command = settings.hooks["PermissionRequest"]?.[0].hooks[0].command;
  expect(command).toMatch(/^sleep 1; /u);
  const output = execFileSync("sh", ["-c", command ?? "false"], {
    input: JSON.stringify(fixture("claude_code", "PermissionRequest")),
    encoding: "utf8",
  });
  expect(output).toBe("");
  const text = readFileSync(join(target, "report/report.jsonl"), "utf8");
  expect(text).toContain('"session"');
  // An existing directory is never reused or overwritten.
  writeFileSync(join(target, "keep"), "");
  expect(() =>
    execFileSync(process.execPath, [manual, target], { stdio: "ignore" }),
  ).toThrow();
});
