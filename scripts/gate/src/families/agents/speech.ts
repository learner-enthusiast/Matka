import { readFileSync } from "node:fs";
import type { AgentKind } from "@matka/protocol";

/**
 * What each agent says, written down by hand from what the lab recorded and
 * what the makers document. The adapters are not asked, so that a mistake in
 * them cannot also be here.
 */
export const moments = [
  ...["start", "resume", "clear", "prompt", "tool", "tooled", "failed"],
  ...["asked", "done", "end"],
] as const;
export type Moment = string;
type Payload = Record<string, unknown>;

export const agents = [
  ...["claude_code", "codex", "grok", "cursor", "copilot", "antigravity"],
  "gemini",
] as readonly AgentKind[];
const folder: Record<string, string> = {
  ...{ claude_code: "claude", antigravity: "agy" },
};
const fixtures = Object.fromEntries(
  agents.map((agent) => [
    agent,
    (
      JSON.parse(
        readFileSync(
          new URL(
            `../../../../agent-probe/fixtures/${folder[agent] ?? agent}/events.json`,
            import.meta.url,
          ),
          "utf8",
        ),
      ) as { events: Record<string, Payload> }
    ).events,
  ]),
);

const usual = {
  ...{ start: "SessionStart", resume: "SessionStart", clear: "SessionStart" },
  ...{ prompt: "UserPromptSubmit", tool: "PreToolUse", tooled: "PostToolUse" },
  ...{ done: "Stop", end: "SessionEnd" },
};
/** The agent's name of the hook for each moment. Absent if it has none. */
export const hookOf: Record<AgentKind, Record<Moment, string>> = {
  claude_code: {
    ...usual,
    ...{ failed: "PostToolUseFailure", asked: "PermissionRequest" },
  },
  codex: { ...usual, asked: "PermissionRequest" },
  grok: { ...without(usual, "clear"), asked: "Notification" },
  copilot: { ...without(usual, "clear"), asked: "Notification" },
  cursor: {
    ...{ start: "sessionStart", prompt: "beforeSubmitPrompt" },
    ...{ tool: "preToolUse", tooled: "postToolUse", done: "stop" },
    ...{ failed: "postToolUseFailure", end: "sessionEnd" },
  },
  antigravity: {
    ...{ start: "SessionStart", prompt: "PreInvocation", done: "Stop" },
    ...{ tool: "PreToolUse", tooled: "PostToolUse", failed: "PostToolUse" },
  },
  gemini: {
    ...without(usual, "prompt", "tool", "tooled", "done"),
    ...{ prompt: "BeforeAgent", tool: "BeforeTool", tooled: "AfterTool" },
    ...{ done: "AfterAgent", asked: "Notification" },
  },
};
function without(all: Record<string, string>, ...names: string[]) {
  return Object.fromEntries(
    Object.entries(all).filter(([name]) => !names.includes(name)),
  );
}
/** Matka's own name of the hook, which its records use for all agents. */
export const recordedAs: Record<Moment, string> = {
  ...usual,
  failed: "PostToolUseFailure",
};

const sources: Partial<Record<AgentKind, Record<string, string>>> = {
  claude_code: { start: "startup", resume: "resume", clear: "clear" },
  codex: { start: "startup", resume: "resume", clear: "clear" },
  gemini: { start: "startup", resume: "resume", clear: "clear" },
  grok: { start: "new", resume: "load" },
  copilot: { start: "new", resume: "resume" },
};
/** Under each name that the agent has for it. */
const everywhere = (payload: Payload, names: string[], value: unknown) =>
  Object.fromEntries(
    names.filter((name) => Object.hasOwn(payload, name)).map((n) => [n, value]),
  );

export type Words = {
  session: string;
  prompt?: string;
  tool?: string;
  /** A different one for each call, as the agents do. */
  call?: string;
};
/** What the real agent would send. */
export function say(agent: AgentKind, moment: Moment, words: Words) {
  const event = hookOf[agent][moment];
  const captured = event && fixtures[agent]?.[event];
  if (!event || !captured) throw new Error(`${agent} never says ${moment}`);
  const ids = [
    ...["session_id", "sessionId", "conversation_id", "conversationId"],
    "rootConversationId",
  ];
  const payload: Payload = {
    ...captured,
    ...everywhere(captured, ids, words.session),
  };
  const source = sources[agent]?.[moment];
  if (source) payload["source"] = source;
  if (words.prompt !== undefined && moment === "prompt")
    payload[agent === "antigravity" ? "lastUserInput" : "prompt"] =
      words.prompt;
  if (["tool", "tooled", "failed", "asked"].includes(moment)) {
    if (words.tool !== undefined)
      Object.assign(
        payload,
        everywhere(captured, ["tool_name", "toolName"], words.tool),
      );
    if (words.call !== undefined)
      Object.assign(
        payload,
        everywhere(captured, ["tool_use_id", "toolUseId"], words.call),
      );
    if (agent === "antigravity") {
      const call = captured["toolCall"] as Payload;
      payload["toolCall"] = {
        ...call,
        ...(words.tool === undefined ? {} : { name: words.tool }),
        ...(words.call === undefined ? {} : { id: words.call }),
      };
      if (moment === "failed") payload["error"] = "it did not work";
    }
  }
  return { event, payload };
}
/**
 * What Antigravity tells the command for the title of the window, written down
 * from what it showed while a question was open and after it was answered.
 */
export const title = (session: string, moment: "asked" | "allowed") => ({
  event: "title",
  payload: {
    ...{ conversation_id: session, session_id: session },
    ...{ agent_state: moment === "asked" ? "tool_use" : "working" },
    ...(moment === "asked" ? { tool_confirmation_pending: true } : {}),
  },
});
/** The exact prompt with which a person controls Matka. */
export const command = (action: string) => `$matka ${action}`;
/** Only the terminal program of Cursor sets this. */
export const terminalOf: Partial<Record<AgentKind, NodeJS.ProcessEnv>> = {
  cursor: { CURSOR_INVOKED_AS: "cursor-agent" },
};
