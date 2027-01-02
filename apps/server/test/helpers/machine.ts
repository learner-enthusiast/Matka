import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import type { AgentKind, InterventionDecision } from "@matka/protocol";
import type { CodexThreads } from "../../../cli/src/remote/codex-thread.ts";
import type { RemoteOptions } from "../../../cli/src/remote/answers.ts";
import type { LaunchOptions } from "../../../cli/src/launch/service.ts";
import type { LogOptions } from "../../../cli/src/logs/service.ts";
import type { LinkTimings } from "../../../cli/src/link/connection.ts";
import type { buildHarness } from "./harness.ts";

// The compiled CLI, exactly as it is installed.
const dist = (path: string) =>
  new URL(`../../../cli/dist/${path}`, import.meta.url).href;
const { startDaemon } = (await import(
  dist("local/daemon.js")
)) as typeof import("../../../cli/src/local/daemon.ts");
const { createDaemonClient, DaemonError } = (await import(
  dist("local/client.js")
)) as typeof import("../../../cli/src/local/client.ts");
const { handleHook } = (await import(
  dist("local/hook.js")
)) as typeof import("../../../cli/src/local/hook.ts");
const { Store } = (await import(
  dist("auth/store.js")
)) as typeof import("../../../cli/src/auth/store.ts");

type Payload = Record<string, unknown>;
const captured = (agent: string) =>
  (
    JSON.parse(
      readFileSync(
        new URL(
          `../../../../scripts/agent-probe/fixtures/${agent}/events.json`,
          import.meta.url,
        ),
        "utf8",
      ),
    ) as { events: Record<string, Payload> }
  ).events;
const fixtures: Record<AgentKind, Record<string, Payload>> = {
  ...{ claude_code: captured("claude"), codex: captured("codex") },
  ...{ grok: captured("grok"), cursor: captured("cursor") },
  ...{ copilot: captured("copilot"), gemini: captured("gemini") },
  antigravity: captured("agy"),
};

export type FakeThreads = CodexThreads & {
  sent: { threadId: string; text: string }[];
  ran: { threadId: string; command: string }[];
  idle: Set<string>;
  /** In the middle of a turn, which a message can join. */
  working: Set<string>;
  /** What became of a message that Codex took. */
  fates: Awaited<ReturnType<CodexThreads["fate"]>>[];
  result: Awaited<ReturnType<CodexThreads["send"]>>;
};
/** Stands in for Codex's shared server. The live lab tests the real one. */
export function fakeThreads(): FakeThreads {
  const threads: FakeThreads = {
    ran: [],
    ...{ sent: [], idle: new Set(), working: new Set(), result: "started" },
    fates: [],
    isIdle: (id) => Promise.resolve(threads.idle.has(id)),
    send(threadId, text) {
      if (!threads.idle.has(threadId)) return Promise.resolve("unavailable");
      if (threads.result !== "unavailable")
        threads.sent.push({ threadId, text });
      return Promise.resolve(threads.result);
    },
    fate: () => Promise.resolve(threads.fates.shift() ?? "read"),
    /** It asks nothing. Who follows it leaves with the turn. */
    questions: (_id, _asked, signal) =>
      new Promise((resolve) => {
        signal.addEventListener("abort", () => {
          resolve();
        });
      }),
    command(threadId, command, begin) {
      if (!threads.idle.has(threadId) || !begin())
        return Promise.resolve("unavailable");
      if (threads.result === "started") threads.ran.push({ threadId, command });
      return Promise.resolve(threads.result);
    },
    prompt(threadId, { text }, begin) {
      const there = threads.idle.has(threadId) || threads.working.has(threadId);
      if (!there || !begin()) return Promise.resolve("unavailable");
      if (threads.result !== "unavailable")
        threads.sent.push({ threadId, text });
      return Promise.resolve(
        threads.result === "started" ? { turnId: "turn" } : threads.result,
      );
    },
  };
  return threads;
}

type Options = {
  remote?: RemoteOptions;
  link?: LinkTimings;
  token?: string;
  /** Another machine's home, to restart its daemon. */
  home?: string;
  /** Where agents are found that somebody starts from elsewhere. */
  launch?: LaunchOptions;
  /** Another way for terminal output than the daemon's connection. */
  logs?: (destination: { server: string; deviceId: string }) => LogOptions;
};

/**
 * A paired machine with its own home, socket, credential and daemon. Hooks run
 * the shipped code against the real local socket, in this process for speed.
 * Payloads were captured from the real agents.
 */
export async function machine(
  harness: ReturnType<typeof buildHarness>,
  origin: string,
  owner: string,
  options: Options = {},
) {
  const base = options.home ?? mkdtempSync(join(tmpdir(), "matka-"));
  const home = join(base, "m");
  const store = new Store(home);
  const paired = await harness.pair(owner);
  const deviceId = (paired.body["device"] as { id: string }).id;
  await store.saveCredentials({
    ...{ version: 1, server: origin, webOrigin: "http://127.0.0.1:3000" },
    ...{ token: paired.token, deviceId },
    expiresAt: paired.body["tokenExpiresAt"] as string,
  });
  const codex = fakeThreads();
  const destination = { server: origin, deviceId };
  const start = () =>
    startDaemon({
      home,
      sharing: { minIntervalMs: 1 },
      remote: { codex, ...options.remote },
      // Faster than in real life, so outages in tests are short.
      link: { baseMs: 100, maxMs: 1_000, ...options.link },
      ...(options.launch ? { launch: options.launch } : {}),
      ...(options.logs ? { logs: options.logs(destination) } : {}),
    });
  let daemon = await start();
  const client = createDaemonClient(home);

  /** Why hooks gave up. The agents never learn of it, but a test should. */
  const gaveUp = new Map<string, { code: string; ms: number }>();
  function hook(
    agent: AgentKind,
    event: string,
    session: string,
    changes: Payload = {},
    managedRun?: string,
    ageMs = () => 0,
  ) {
    const body = {
      ...fixtures[agent][event],
      ...{ hook_event_name: event, session_id: session },
      ...(agent === "antigravity"
        ? { conversationId: session, rootConversationId: session }
        : {}),
      // Grok and Copilot have a second name for it.
      ...(fixtures[agent][event]?.["sessionId"] ? { sessionId: session } : {}),
      ...changes,
    };
    const started = performance.now();
    return handleHook(
      ...([agent, event] as const),
      Readable.from([Buffer.from(JSON.stringify(body))]),
      client,
      {
        ...{ home: "/home/person", managedRun, ageMs },
        // What Cursor's terminal program gives to its hooks.
        env: { CURSOR_INVOKED_AS: "cursor-agent" },
      },
      // As in runHook: the agent gets no answer, and never an error.
    ).catch((error: unknown) => {
      const code = error instanceof DaemonError ? error.code : String(error);
      gaveUp.set(session, { code, ms: performance.now() - started });
      return undefined;
    });
  }
  return {
    ...{
      home,
      client,
      codex,
      deviceId,
      hook,
      gaveUp,
      store,
      token: paired.token,
    },
    destination,
    daemon: () => daemon,
    /** Tracked, shared and open to remote answers, as far as asked. */
    async session(
      agent: AgentKind = "claude_code",
      level:
        | ("seen" | "track" | "share" | "remote")
        | ("prompts" | "commands") = "remote",
    ) {
      const id = randomUUID();
      await hook(agent, "SessionStart", id, { source: "startup" });
      const selector = { agent, id };
      if (level === "seen") return id;
      await client.request("track", { selector });
      if (level === "track") return id;
      await client.request("share", { selector, destination });
      if (level === "share") return id;
      await client.request("remote", {
        ...{ selector, destination },
        ...(level === "prompts" || level === "commands"
          ? { prompts: true }
          : {}),
        ...(level === "commands" ? { commands: true } : {}),
      });
      return id;
    },
    /** Runs the hook like an agent does, including the last confirmation. */
    async ask(
      agent: AgentKind,
      session: string,
      changes: Payload = {},
    ): Promise<string | undefined> {
      const output = await hook(agent, "PermissionRequest", session, changes);
      await output?.written?.().catch(() => undefined);
      return output?.text;
    },
    async runId(session: string) {
      const { sessions } = await client.request("sessions", {});
      return sessions.find(({ sessionId }) => sessionId === session)?.sharing
        ?.runId;
    },
    status: () => client.request("status", {}),
    /** What the daemon does every hour. */
    renew: () => daemon.renew(),
    async restart() {
      await daemon.close();
      daemon = await start();
    },
    async stop() {
      await daemon.close();
      if (!options.home) rmSync(base, { recursive: true, force: true });
    },
  };
}
export type Machine = Awaited<ReturnType<typeof machine>>;

export const askInput = (text = "Which color?") => ({
  tool_name: "AskUserQuestion",
  tool_input: {
    questions: [
      {
        ...{ question: text, header: "Color", multiSelect: false },
        options: [{ label: "Red", description: "Warm" }],
      },
    ],
  },
});
export const bash = (command: string) => ({
  tool_name: "Bash",
  tool_input: { command },
});
/** What the agent reads from the hook. */
export const spoken = (text: string | undefined) =>
  text === undefined
    ? undefined
    : (
        JSON.parse(text) as {
          hookSpecificOutput: {
            decision: {
              behavior: string;
              updatedInput?: { answers: Record<string, string> };
            };
          };
        }
      ).hookSpecificOutput.decision;
export const expected = (decision: InterventionDecision) =>
  decision.kind === "permission"
    ? decision.action === "approve"
      ? "allow"
      : "deny"
    : "allow";
