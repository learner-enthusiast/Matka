import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { expect, test } from "vitest";
import metadata from "../package.json" with { type: "json" };
test.each([
  ["--help", 0, /Usage: matka.*--version/],
  ["--version", 0, metadata.version],
  ["unknown", 1, /Unknown command.*--help/],
] as const)("compiled %s", (arg, status, expected) => {
  const child = spawnSync(
    process.execPath,
    [import.meta.dirname + "/../dist/main.js", arg],
    { cwd: tmpdir(), encoding: "utf8" },
  );
  expect(child.status).toBe(status);
  expect(status ? child.stdout : child.stderr).toBe("");
  expect((status ? child.stderr : child.stdout).trim()).toMatch(expected);
});
