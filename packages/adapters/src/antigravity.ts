import { remoteSupport } from "@matka/protocol";
import { z } from "zod";
import {
  createNormalizer,
  hostedOnly,
  promptMeaning,
  renaming,
  shellLine,
  toolEvent,
  type Adapter,
  type Meaning,
  type Payload,
} from "./adapter.ts";
import { byLevel, linesLike } from "./models.ts";

const common = renaming({
  ...{ conversationId: "session_id", hookEventName: "hook_event_name" },
  lastUserInput: "prompt",
});
const callSchema = z.looseObject({
  toolCall: z.looseObject({
    id: z.unknown().optional(),
    name: z.unknown().optional(),
  }),
});
const stateSchema = z.looseObject({
  agent_state: z.string(),
  tool_confirmation_pending: z.boolean().optional(),
});
/** Matka's name for what the command for the title of the window gets. */
const STATE = "title";
/** Undefined for moments that say nothing about the conversation. */
function shownState(payload: Payload): Meaning | undefined {
  const { agent_state: state, tool_confirmation_pending: isAsking } =
    stateSchema.parse(payload);
  if (isAsking) return { state: "asking" };
  if (state === "idle") return { state };
  return ["working", "tool_use"].includes(state)
    ? { state: "working" }
    : undefined;
}

/** The tool stands in an object of its own. */
function translate(original: unknown) {
  const payload = common(original);
  const state = stateSchema.safeParse(payload);
  // It is no hook, so it does not name one.
  if (state.success && !Object.hasOwn(state.data, "hook_event_name"))
    return { ...state.data, hook_event_name: STATE };
  const { data } = callSchema.safeParse(payload);
  if (!data) return payload;
  const { id, name } = data.toolCall;
  // Calls an MCP tool, which it names in the arguments.
  const tool_name = name === "call_mcp_tool" ? "mcp_" : name;
  return { ...data, tool_name, ...(id ? { tool_use_id: id } : {}) };
}

/**
 * The desktop app and the editor run the hooks of the same file, and their
 * records are elsewhere. A subagent has a conversation of its own, but names
 * the one that it works for.
 */
const inTerminal =
  (toMeaning: (payload: Payload) => Meaning | undefined) =>
  (payload: Payload) =>
    /[\\/]antigravity-cli[\\/]/u.test(String(payload["transcriptPath"])) &&
    payload["rootConversationId"] === payload.session_id
      ? toMeaning(payload)
      : undefined;

export const antigravity: Adapter = {
  agent: "antigravity",
  name: "Antigravity CLI",
  launch: {
    ...{ word: "agy", programs: [{ name: "agy" }], firstWins: true },
    host: { args: (effort) => [...effort, "acp"], resumes: "all" },
    directory: { folder: ".gemini" },
    resume: (sessionId) => ["--conversation", sessionId],
    prompt: (text) => ["-i", ` ${text}`],
    modes: { plan: ["--mode", "plan"] },
    model: "--model",
    models: {
      ...{ source: "account", args: ["models"] },
      read: byLevel(linesLike(/^(\S+)\t(.+)$/u)),
    },
    shellMark: "ANTIGRAVITY_AGENT",
    // True for all but its shared server, which has to be asked for.
    ...{ hooksInherit: true, endsReplaced: false, named: "first_prompt" },
    // /clear and /resume change to another conversation without a word.
    ...{ oneAtATime: false, resumesSilently: true, endsSilently: true },
  },
  hookFile: {
    file: "config/hooks.json",
    // One wrong entry turns off every hook in the file, also those of others.
    layout: {
      ...{ key: "matka", events: "entries", beside: ["enabled"] },
      grouped: ["PreToolUse", "PostToolUse"],
    },
    handler: (argv, timeout) => ({
      ...{ type: "command", command: shellLine(argv), timeout },
    }),
  },
  stateCommand: {
    ...{ file: "antigravity-cli/settings.json", event: STATE },
    places: [
      { key: "title" },
      { key: "statusLine", further: { stack_with_default: true } },
    ],
  },
  nextStep:
    "Antigravity CLI: restart it, then type $matka start in a session, or run matka-cli track.",
  command: "$matka",
  verifiedVersion: "1.6.4",
  capabilities: {
    ...{ toolFailure: false, turnFailure: false, hostedTools: false },
    remote: remoteSupport.antigravity,
  },
  hooks: [
    { event: "SessionStart", timeoutSeconds: 5 },
    { event: "PreInvocation", timeoutSeconds: 5 },
    { event: "PreToolUse", matcher: "*", timeoutSeconds: 5 },
    { event: "PostToolUse", matcher: "*", timeoutSeconds: 5 },
    { event: "Stop", timeoutSeconds: 5 },
  ],
  limitations: [
    "A session is known only once you send it a prompt, also when you resume it.",
    "Antigravity does not say when a session ends. Matka notices a few seconds later that its program is gone.",
    "Matka learns from Antigravity's command for the window title when it waits for you and when you stop it. If you use both that and the status line yourself, such a session looks as if it was working.",
    "When a subagent reports back, that looks like another prompt.",
    "Sessions of the Antigravity app and editor and what subagents do are not reported.",
    "Sessions of its shared server (agy --server, agy agentview) are not connected to a run of Matka.",
    "Only sessions that Matka hosts can be answered from elsewhere. Start one with matka-cli run agy --answers.",
  ],
  ...hostedOnly,
  controlReply: (message) =>
    JSON.stringify({
      injectSteps: [{ errorMessage: { userMessage: message } }],
      terminationBehavior: "terminate",
    }),
  normalize: createNormalizer(
    "antigravity",
    {
      [STATE]: shownState,
      // Only a new conversation has one, together with its first prompt.
      SessionStart: inTerminal(() => ({
        event: { type: "session.started", source: "startup" },
      })),
      // It runs before each request to the model. The first is the prompt's.
      PreInvocation: inTerminal((payload) =>
        payload["invocationNum"] === 0 ? promptMeaning(payload) : undefined,
      ),
      PreToolUse: inTerminal((payload) => ({
        event: toolEvent("tool.started", payload),
      })),
      PostToolUse: inTerminal((payload) => ({
        event: {
          ...toolEvent("tool.finished", payload),
          ...(payload["error"] ? { failed: true as const } : {}),
        },
      })),
      Stop: inTerminal((payload) => {
        const reason = payload["terminationReason"];
        // Matka stopped it, because the prompt was a command for Matka.
        if (
          reason === "TERMINAL_CUSTOM_HOOK" &&
          "control" in promptMeaning(payload)
        )
          return undefined;
        if (reason === "USER_CANCELED")
          return { event: { type: "turn.interrupted" } };
        const hasFailed = reason === "ERROR" || Boolean(payload["error"]);
        return {
          event: { type: hasFailed ? "turn.failed" : "turn.completed" },
        };
      }),
    },
    {
      translate,
      hooks: { PreInvocation: "UserPromptSubmit", [STATE]: undefined },
    },
  ),
};
