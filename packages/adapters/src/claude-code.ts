import { controlActionSchema, remoteSupport } from "@matka/protocol";
import { z } from "zod";
import {
  blockPrompt,
  createNormalizer,
  named,
  read,
  startMeaning,
  subagentEvent,
  toolEvent,
  type Adapter,
  type Payload,
} from "./adapter.ts";
import { createDescriber } from "./intervention.ts";
import { answerLike } from "./models.ts";

/** Codex puts `turn_id` on its events. Claude Code uses `prompt_id`. */
const isClaude = (payload: Payload) => {
  read(z.undefined(), payload["turn_id"]);
};

/** What its tool for subagents answers names the one that it started. */
const startedSchema = z
  .looseObject({ tool_response: z.looseObject({ agentId: z.string() }) })
  .transform(({ tool_response }) => tool_response.agentId);

const initializedSchema = z
  .looseObject({
    type: z.literal("control_response"),
    response: z.looseObject({
      response: z.looseObject({
        models: z.array(
          z.looseObject({
            ...{ value: z.string(), displayName: z.string() },
            supportedEffortLevels: z.array(z.string()).default([]),
          }),
        ),
      }),
    }),
  })
  .transform(({ response }) =>
    response.response.models
      // The same as naming none.
      .filter(({ value }) => value !== "default")
      .map(({ value, displayName, supportedEffortLevels }) => ({
        ...{ id: value, name: displayName, efforts: supportedEffortLevels },
      })),
  );

export const claudeCode: Adapter = {
  agent: "claude_code",
  name: "Claude Code",
  launch: {
    ...{ word: "claude", programs: [{ name: "claude" }], firstWins: true },
    directory: { folder: ".claude", variable: "CLAUDE_CONFIG_DIR" },
    resume: (sessionId) => ["--resume", sessionId],
    prompt: (text) => [` ${text}`],
    modes: { plan: ["--permission-mode", "plan"] },
    model: "--model",
    effort: {
      args: (level) => ["--effort", level],
      levels: ["low", "medium", "high", "xhigh", "max"],
    },
    models: {
      source: "account",
      // The first message of its own SDK. No hook, MCP server or record.
      args: [
        ...["-p", "--input-format", "stream-json"],
        ...["--output-format", "stream-json", "--verbose"],
        ...["--no-session-persistence", "--strict-mcp-config"],
        ...["--settings", JSON.stringify({ disableAllHooks: true })],
      ],
      input: () => [
        {
          ...{ type: "control_request", request_id: "models" },
          request: { subtype: "initialize" },
        },
      ],
      read: answerLike(initializedSchema),
    },
    shellMark: "CLAUDECODE",
    ...{ hooksInherit: true, endsReplaced: true, named: "at_start" },
    oneAtATime: true,
  },
  hookFile: {
    file: "settings.json",
    layout: { key: "hooks", events: "groups" },
    // Claude Code starts this directly, without a shell.
    handler: ([command, ...args], timeout) => ({
      ...{ type: "command", command, args, timeout },
    }),
  },
  skill: {
    ...{ within: "settings", folder: "skills/matka" },
    front: [
      'argument-hint: "start | stop | status"',
      // Keeps the model and scheduled prompts from using the command.
      "disable-model-invocation: true",
    ],
    files: {},
  },
  nextStep: "Claude Code: open a session and type /matka start to track it.",
  command: "/matka",
  verifiedVersion: "2.1.358",
  capabilities: {
    toolFailure: true,
    turnFailure: true,
    hostedTools: true,
    remote: remoteSupport.claude_code,
  },
  hooks: [
    ...(
      [
        ...["SessionStart", "UserPromptSubmit", "PreToolUse", "PostToolUse"],
        ...["PostToolUseFailure", "SubagentStart", "SubagentStop", "Stop"],
        "StopFailure",
      ] as const
    ).map((event) => ({ event, timeoutSeconds: 5 })),
    // Longer than the wait for an answer. Without remote answers it ends at
    // once. Claude Code shows its own prompt meanwhile.
    { event: "PermissionRequest", timeoutSeconds: 600 },
    { event: "UserPromptExpansion", matcher: "matka", timeoutSeconds: 5 },
    { event: "Interrupt", timeoutSeconds: 3 },
    { event: "SessionEnd", timeoutSeconds: 3 },
  ],
  limitations: [
    "Hooks run in interactive sessions only after you trust the folder.",
    "A message from the dashboard reaches Claude after its next tool or at the end of its turn. An idle session gets it once it works again.",
  ],
  waitMs: 570_000,
  describe: createDescriber({ questions: true }),
  passOn: (event, payload) => {
    const parsed = z
      .looseObject({
        hook_event_name: z.enum(["PostToolUse", "Stop"]),
        // A subagent's hooks reach only the subagent.
        agent_id: z.undefined().optional(),
      })
      .safeParse(payload);
    if (!parsed.success || parsed.data.hook_event_name !== event)
      return undefined;
    return (message) =>
      JSON.stringify({
        // Shown in the terminal, so that nothing happens behind its back.
        systemMessage: `Matka passed on a message: ${message.slice(0, 500)}`,
        hookSpecificOutput: {
          hookEventName: event,
          additionalContext: `A message for you from the Matka dashboard. The owner of this session allowed such messages:\n\n${message}`,
        },
      });
  },
  controlReply: blockPrompt,
  normalize: createNormalizer("claude_code", {
    SessionStart: (payload) => {
      isClaude(payload);
      return startMeaning(payload);
    },
    UserPromptSubmit: (payload) => {
      isClaude(payload);
      // Fires before the command expands. A consumed command starts no turn,
      // and this text alone never proves that a person typed it.
      const command = /^\/matka(?:\s|$)/u.test(
        read(z.string(), payload["prompt"]),
      );
      return { event: command ? undefined : { type: "prompt.submitted" } };
    },
    UserPromptExpansion: (payload) => {
      isClaude(payload);
      // Only the personal skill installed by setup may control tracking.
      if (
        payload["expansion_type"] !== "slash_command" ||
        payload["command_name"] !== "matka" ||
        payload["command_source"] !== "userSettings"
      )
        return { event: undefined };
      const action = controlActionSchema.safeParse(payload["command_args"]);
      return { control: action.data };
    },
    PreToolUse: (payload) => ({ event: toolEvent("tool.started", payload) }),
    PostToolUse: (payload) => ({
      event: {
        ...toolEvent("tool.finished", payload),
        // Together with who made the call, this is the only proof of who
        // started whom.
        ...(["Agent", "Task"].includes(String(payload["tool_name"]))
          ? named("started", startedSchema.safeParse(payload).data)
          : {}),
      },
    }),
    PostToolUseFailure: (payload) => ({
      event: { ...toolEvent("tool.finished", payload), failed: true },
    }),
    PermissionRequest: (payload) => ({
      event: toolEvent("permission.requested", payload),
    }),
    SubagentStart: (payload) => ({
      event: subagentEvent("subagent.started", payload),
    }),
    SubagentStop: (payload) => ({
      event: {
        ...subagentEvent("subagent.finished", payload),
        // Claude Code's own, such as the one that answers /btw. It names no
        // kind, unless the session itself runs as an agent with a name.
        ...(payload["agent_type"] === "" ? { helper: true as const } : {}),
      },
    }),
    Stop: (payload) => {
      isClaude(payload);
      return { event: { type: "turn.completed" } };
    },
    StopFailure: () => ({ event: { type: "turn.failed" } }),
    Interrupt: () => ({ event: { type: "turn.interrupted" } }),
    SessionEnd: () => ({ event: { type: "session.ended" } }),
  }),
};
