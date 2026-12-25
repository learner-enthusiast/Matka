import { chmodSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { eventNames, type Agent } from "../src/events.ts";
import { createReportDirectory } from "../src/report.ts";

/**
 * Prepares a disposable directory for the terminal checks a person must do.
 * It changes nothing outside that directory and starts no agent.
 *
 *   node lab/manual.ts NEW_DIR [seconds PermissionRequest should wait]
 */
const [target, wait = "0"] = process.argv.slice(2);
if (!target || !/^\d{1,3}$/u.test(wait))
  throw new Error("Usage: node lab/manual.ts NEW_DIR [wait seconds]");
const root = resolve(target);
// Fails if the directory exists, so nothing is ever overwritten.
mkdirSync(root, { mode: 0o700 });
chmodSync(root, 0o700);
mkdirSync(join(root, "project"));
mkdirSync(join(root, "codex-home"));
const report = join(root, "report");
createReportDirectory(report);

const quote = (text: string) => `'${text.replaceAll("'", String.raw`'\''`)}'`;
const main = resolve(import.meta.dirname, "../src/main.ts");
const hooks = (agent: Agent) => ({
  hooks: Object.fromEntries(
    eventNames(agent).map((event) => {
      const probe = [process.execPath, main, "--agent", agent]
        .concat("--event", event, "--report", report)
        .map(quote)
        .join(" ");
      const waits = event === "PermissionRequest" && wait !== "0";
      const command = waits ? `sleep ${wait}; ${probe}` : probe;
      return [event, [{ hooks: [{ type: "command", command }] }]];
    }),
  ),
});
const save = (path: string, value: unknown) => {
  writeFileSync(join(root, path), JSON.stringify(value, null, 2) + "\n");
};
save("claude-settings.json", hooks("claude_code"));
save("codex-home/hooks.json", hooks("codex"));

console.log(`Prepared ${root}

Claude Code: cd ${quote(join(root, "project"))} && claude --settings ${quote(join(root, "claude-settings.json"))}
Codex:       cd ${quote(join(root, "project"))} && CODEX_HOME=${quote(join(root, "codex-home"))} codex
Reports:     ${join(report, "report.jsonl")}
Clean up:    rm -r ${quote(root)}`);
