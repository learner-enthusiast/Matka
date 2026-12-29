import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AgentKind } from "@matka/protocol";
import { onTestFinished, vi } from "vitest";

export const main = join(import.meta.dirname, "../dist/main.js");

export function temporaryHome() {
  const home = mkdtempSync(join(tmpdir(), "matka-"));
  onTestFinished(() => {
    // A daemon that is ending may still write its last files there.
    rmSync(home, { recursive: true, force: true, maxRetries: 5 });
  });
  return home;
}

/** Nothing from the developer's environment, agents or account. */
export const isolated = (home: string, extra: NodeJS.ProcessEnv = {}) => ({
  HOME: home,
  PATH: "/usr/bin:/bin",
  ...extra,
});

type Payload = Record<string, unknown>;
const load = (directory: string) =>
  (
    JSON.parse(
      readFileSync(
        join(
          import.meta.dirname,
          `../../../scripts/agent-probe/fixtures/${directory}/events.json`,
        ),
        "utf8",
      ),
    ) as { events: Record<string, Payload> }
  ).events;
const fixtures: Record<AgentKind, Record<string, Payload>> = {
  ...{ claude_code: load("claude"), codex: load("codex") },
  ...{ grok: load("grok"), cursor: load("cursor") },
  ...{ copilot: load("copilot"), gemini: load("gemini") },
  antigravity: load("agy"),
};
/** A payload captured from the real agent, with a session of our choice. */
export const payload = (
  agent: AgentKind,
  event: string,
  session: string,
  changes: Payload = {},
) => {
  const captured = fixtures[agent][event];
  return {
    ...captured,
    // Some send both, and Matka refuses them if they do not agree.
    ...(captured?.["sessionId"] ? { sessionId: session } : {}),
    ...(captured?.["conversationId"]
      ? { conversationId: session, rootConversationId: session }
      : {}),
    ...(["copilot", "antigravity"].includes(agent) && !captured?.["session_id"]
      ? {}
      : { session_id: session }),
    ...changes,
  };
};

/** The built CLI in its own process. */
export function matka(
  home: string,
  args: string[],
  input?: string,
  env: NodeJS.ProcessEnv = {},
) {
  const child = spawn(process.execPath, [main, ...args], {
    env: isolated(home, env),
    cwd: home,
  });
  onTestFinished(() => {
    child.kill("SIGKILL");
  });
  const output = { stdout: "", stderr: "" };
  child.stdout.on("data", (chunk) => (output.stdout += String(chunk)));
  child.stderr.on("data", (chunk) => (output.stderr += String(chunk)));
  child.stdin.on("error", () => undefined);
  if (input !== undefined) child.stdin.end(input);
  const done = new Promise<{ code: number | null } & typeof output>((resolve) =>
    child.on("close", (code) => {
      resolve({ code, ...output });
    }),
  );
  return { child, output, done };
}

export const hook = (
  home: string,
  agent: AgentKind,
  event: string,
  body: object | string,
  env?: NodeJS.ProcessEnv,
) =>
  matka(
    home,
    ["hook", agent, event],
    typeof body === "string" ? body : JSON.stringify(body),
    env,
  ).done;

export async function daemonProcess(home: string, args: string[] = []) {
  const daemon = matka(home, ["daemon", ...args]);
  await vi.waitFor(
    () => {
      if (!daemon.output.stderr.includes("Listening"))
        throw new Error("not ready: " + daemon.output.stderr);
    },
    { timeout: 15_000 },
  );
  return daemon;
}
