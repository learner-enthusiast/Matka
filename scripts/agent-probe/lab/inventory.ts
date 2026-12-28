import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { findAgent, namespace } from "./namespace.ts";

/**
 * What the installed agents that Matka does not support yet say about
 * themselves, and what their hooks send. See newcomers.ts for the limits.
 * --record replaces the committed result.
 */
const out = join(import.meta.dirname, ".out");
mkdirSync(out, { recursive: true, mode: 0o700 });
const root = mkdtempSync(join(out, "run-"));
const installed = (name: string) => {
  try {
    return { [name]: findAgent(name) };
  } catch {
    return {};
  }
};
try {
  mkdirSync(join(root, "out"));
  const { status } = spawnSync(
    "bwrap",
    namespace({
      // Copilot and Gemini CLI come with Node's own directory.
      agents: { ...installed("cursor-agent"), ...installed("agy") },
      ...{ out: join(root, "out"), bridge: undefined, args: [] },
      script: join(import.meta.dirname, "newcomers.ts"),
    }),
    { stdio: "inherit", timeout: 90_000 },
  );
  if (status !== 0) throw new Error("The inventory failed");
  const text = readFileSync(join(root, "out/report.json"), "utf8");
  const report = {
    platform: `${process.platform}-${process.arch}`,
    // A program updates itself, so its version can differ in a person's home.
    environment: "isolated, without network, sign-in or model",
    agents: JSON.parse(text) as Record<string, object>,
  };
  const file = process.argv.includes("--record")
    ? resolve(import.meta.dirname, "../fixtures/newcomers.json")
    : join(out, "newcomers.json");
  writeFileSync(file, JSON.stringify(report, null, 2) + "\n");
  for (const [name, one] of Object.entries(report.agents))
    console.log(name, JSON.stringify({ ...one, events: undefined }));
  console.log(file);
  if (Object.values(report.agents).some((one) => "failed" in one))
    process.exitCode = 1;
} finally {
  rmSync(root, { recursive: true, force: true });
}
