import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Lab-only hook. It records the raw synthetic payload inside the disposable
 * namespace and answers as the experiment asks. The safe probe is src/main.ts.
 */
type Behavior = {
  delayMs?: number;
  stdout?: string;
  stderr?: string;
  exit?: number;
  /** Answer only this exact prompt. */
  onlyPrompt?: string;
};
const [lab = "", label = ""] = process.argv.slice(2);
const at = (kind: string, extra: object = {}) => {
  appendFileSync(
    join(lab, "hooks.jsonl"),
    JSON.stringify({
      kind,
      label,
      at: Date.now(),
      pid: process.pid,
      ...extra,
    }) + "\n",
  );
};
for (const signal of ["SIGTERM", "SIGINT", "SIGHUP"] as const)
  process.on(signal, () => {
    at("signal", { signal });
    process.exit(143);
  });
const payload = JSON.parse(readFileSync(0, "utf8")) as { prompt?: string };
const file = join(lab, `${label}.json`);
const configured: Behavior = existsSync(file)
  ? (JSON.parse(readFileSync(file, "utf8")) as Behavior)
  : {};
const behavior =
  configured.onlyPrompt === undefined ||
  configured.onlyPrompt === payload.prompt
    ? configured
    : {};
at("start", { payload });
await new Promise((done) => setTimeout(done, behavior.delayMs ?? 0));
if (behavior.stdout) process.stdout.write(behavior.stdout);
if (behavior.stderr) process.stderr.write(behavior.stderr);
at("end");
process.exitCode = behavior.exit ?? 0;
