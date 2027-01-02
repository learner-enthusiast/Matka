import { remoteSupport, type LifecycleEvent } from "@matka/protocol";
import { z } from "zod";
import {
  blockPrompt,
  createNormalizer,
  promptMeaning,
  read,
  shellLine,
  startMeaning,
  subagentEvent,
  toolEvent,
  type Adapter,
  type Payload,
} from "./adapter.ts";
import { createDescriber } from "./intervention.ts";
import { answerLike } from "./models.ts";

/** Turn events always carry `turn_id`, which Claude Code never sends. */
const inTurn = (toEvent: (payload: Payload) => LifecycleEvent) => {
  return (payload: Payload) => {
    read(z.string().min(1), payload["turn_id"]);
    return { event: toEvent(payload) };
  };
};

const modelsSchema = z
  .looseObject({
    id: z.literal(2),
    result: z.looseObject({
      data: z.array(
        z.looseObject({
          id: z.string(),
          displayName: z.string(),
          hidden: z.boolean().optional(),
          supportedReasoningEfforts: z
            .array(z.looseObject({ reasoningEffort: z.string() }))
            .default([]),
        }),
      ),
    }),
  })
  .transform(({ result }) =>
    result.data
      .filter(({ hidden }) => !hidden)
      .map(({ id, displayName, supportedReasoningEfforts }) => ({
        ...{ id, name: displayName },
        efforts: supportedReasoningEfforts.map((one) => one.reasoningEffort),
      })),
  );

export const codex: Adapter = {
  agent: "codex",
  name: "Codex",
  launch: {
    ...{ word: "codex", programs: [{ name: "codex" }], firstWins: true },
    directory: { folder: ".codex", variable: "CODEX_HOME" },
    resume: (sessionId) => ["resume", sessionId],
    alone: ["--no-daemon"],
    prompt: (text) => [` ${text}`],
    modes: {},
    model: "--model",
    effort: {
      // It has no option of its own for this. The value is TOML.
      args: (level) => ["-c", `model_reasoning_effort="${level}"`],
      levels: ["low", "medium", "high", "xhigh"],
    },
    models: {
      source: "account",
      // A server of its own for this question, without a thread.
      args: ["app-server"],
      input: () => [
        {
          ...{ id: 1, method: "initialize" },
          params: { clientInfo: { name: "matka", version: "1" } },
        },
        { method: "initialized" },
        { id: 2, method: "model/list", params: {} },
      ],
      read: answerLike(modelsSchema),
    },
    shellMark: "CODEX_THREAD_ID",
    // One local server runs the hooks of all terminals, with what the first
    // of them left there.
    ...{ hooksInherit: false, endsReplaced: false, named: "first_prompt" },
    oneAtATime: true,
  },
  hookFile: {
    file: "hooks.json",
    layout: { key: "hooks", events: "groups" },
    handler: (argv, timeout) => ({
      ...{ type: "command", command: shellLine(argv), timeout },
    }),
  },
  skill: {
    // Codex reads personal skills from the home directory only.
    ...{ within: "home", folder: ".agents/skills/matka", front: [] },
    files: {
      "agents/openai.yaml": "policy:\n  allow_implicit_invocation: false\n",
    },
  },
  nextStep:
    "Codex: open /hooks, review the Matka hooks and trust them. Then type $matka start in a session.",
  command: "$matka",
  verifiedVersion: "0.180.0",
  capabilities: {
    toolFailure: false,
    turnFailure: false,
    hostedTools: false,
    remote: remoteSupport.codex,
  },
  hooks: [
    ...(
      [
        ...["SessionStart", "UserPromptSubmit", "PreToolUse", "PostToolUse"],
        ...["SubagentStart", "SubagentStop", "Stop"],
      ] as const
    ).map((event) => ({ event, timeoutSeconds: 5 })),
    // Codex holds back its own prompt until this hook ends, so the wait is
    // short. Without remote answers it ends at once.
    { event: "PermissionRequest", timeoutSeconds: 130 },
    // Codex allows at most three seconds for these two.
    { event: "Interrupt", timeoutSeconds: 3 },
    { event: "SessionEnd", timeoutSeconds: 3 },
  ],
  limitations: [
    "Hooks run only after you review them with /hooks in Codex.",
    "Failed tools and failed turns are not reported, nor are hosted tools such as web search.",
    "Any program running as you can submit the exact $matka command.",
    "With remote answers on, Codex shows its own permission prompt only after two minutes without an answer.",
    "A session can be sent a message from the dashboard only while Codex runs it in its shared local server, which is the default. The same is true of its questions.",
    "Codex asks questions of its own only in plan mode.",
  ],
  waitMs: 120_000,
  describe: createDescriber({ questions: false }),
  // Codex takes them through its shared local server.
  passOn: () => undefined,
  controlReply: blockPrompt,
  normalize: createNormalizer("codex", {
    SessionStart: (payload) => startMeaning(payload),
    UserPromptSubmit: (payload) => {
      read(z.string().min(1), payload["turn_id"]);
      return promptMeaning(payload);
    },
    PreToolUse: inTurn((payload) => toolEvent("tool.started", payload)),
    PostToolUse: inTurn((payload) => toolEvent("tool.finished", payload)),
    PermissionRequest: inTurn((payload) =>
      toolEvent("permission.requested", payload),
    ),
    // It does not say which agent started another one.
    SubagentStart: inTurn((payload) =>
      subagentEvent("subagent.started", payload),
    ),
    SubagentStop: inTurn((payload) =>
      subagentEvent("subagent.finished", payload),
    ),
    Stop: inTurn(() => ({ type: "turn.completed" })),
    Interrupt: inTurn(() => ({ type: "turn.interrupted" })),
    SessionEnd: () => ({ event: { type: "session.ended" } }),
  }),
};
