import { remoteSupport } from "@matka/protocol";
import { z } from "zod";
import {
  blockPrompt,
  createNormalizer,
  hostedOnly,
  promptMeaning,
  renaming,
  shellLine,
  startMeaning,
  subagentEvent,
  toolEvent,
  waitsForPermission,
  type Adapter,
  type Meaning,
  type Payload,
} from "./adapter.ts";
import { answerLike } from "./models.ts";

const openedSchema = z
  .looseObject({
    result: z.looseObject({
      models: z.looseObject({
        availableModels: z.array(
          z.looseObject({ modelId: z.string(), name: z.string() }),
        ),
      }),
    }),
  })
  .transform(({ result }) =>
    result.models.availableModels.map(({ modelId, name }) => ({
      ...{ id: modelId, name },
    })),
  );

/**
 * A subagent reports under a session ID of its own, which nobody opened. Its
 * start and end are reported by the session that it works for.
 */
const ofMain =
  (toMeaning: (payload: Payload) => Meaning | undefined) =>
  (payload: Payload) =>
    payload.agent_id === payload.session_id ? undefined : toMeaning(payload);

/**
 * One that a subagent started is reported under a session ID that nobody
 * knows, so only those of the session itself can be told.
 */
const ofItsOwn =
  (toMeaning: (payload: Payload) => Meaning) => (payload: Payload) =>
    payload["parent_agent_id"] === payload.session_id
      ? toMeaning(payload)
      : undefined;

const renamed = renaming({ sessionId: "session_id" });
/** The only report that Copilot sends without the name of its hook. */
const namedStart = (payload: unknown) =>
  typeof payload === "object" &&
  payload !== null &&
  "agentName" in payload &&
  !("hook_event_name" in payload)
    ? { ...payload, hook_event_name: "SubagentStart" }
    : payload;

export const copilot: Adapter = {
  agent: "copilot",
  name: "Copilot CLI",
  launch: {
    ...{ word: "copilot", programs: [{ name: "copilot" }], firstWins: false },
    host: { args: (effort) => [...effort, "--acp"], resumes: "all" },
    directory: { folder: ".copilot", variable: "COPILOT_HOME" },
    resume: (sessionId) => ["--resume", sessionId],
    prompt: (text) => ["-i", ` ${text}`],
    modes: { plan: ["--plan"] },
    model: "--model",
    effort: {
      args: (level) => ["--reasoning-effort", level],
      levels: ["none", "minimal", "low", "medium", "high", "xhigh", "max"],
    },
    // Its help names all that exist, but refuses those outside of the plan. It
    // keeps no session that got no message.
    models: {
      ...{ source: "account", args: ["--acp"] },
      input: (cwd) => [
        {
          ...{ jsonrpc: "2.0", id: 1, method: "initialize" },
          params: { protocolVersion: 1, clientCapabilities: {} },
        },
        {
          ...{ jsonrpc: "2.0", id: 2, method: "session/new" },
          params: { cwd, mcpServers: [] },
        },
      ],
      read: answerLike(openedSchema),
    },
    shellMark: "COPILOT_AGENT_SESSION_ID",
    ...{ hooksInherit: true, endsReplaced: true, named: "first_prompt" },
    // /new leaves the session before it running, and /resume changes views.
    oneAtATime: false,
  },
  hookFile: {
    // Copilot reads every file there, so nothing of the person is touched.
    file: "hooks/matka.json",
    layout: { key: "hooks", events: "entries" },
    base: { version: 1 },
    // Copilot refuses every tool when a hook before it fails, which it would
    // if Matka or this Node were gone. So the shell always reports success.
    handler: (argv, timeoutSec) => ({
      ...{ type: "command", command: `${shellLine(argv)} || true`, timeoutSec },
    }),
  },
  nextStep:
    "Copilot CLI: restart it, then type $matka start in a session, or run matka-cli track.",
  command: "$matka",
  verifiedVersion: "1.0.112",
  capabilities: {
    ...{ toolFailure: false, turnFailure: false, hostedTools: false },
    remote: remoteSupport.copilot,
  },
  // Not PermissionRequest: it also runs for what Copilot allows by itself.
  hooks: [
    ...["SessionStart", "UserPromptSubmit", "PreToolUse", "PostToolUse"],
    ...["PostToolUseFailure", "Notification", "SubagentStart"],
    ...["SubagentStop", "Stop"],
  ]
    .map((event) => ({ event, timeoutSeconds: 5 }))
    .concat({ event: "SessionEnd", timeoutSeconds: 3 }),
  limitations: [
    "Copilot names a session to its hooks only with the first prompt.",
    "Sessions that you open with /new in a run of Matka are found, but not tracked by themselves.",
    "Which tools subagents use is not reported, nor what their own subagents do, nor that a command failed.",
    "A permission that you refuse with Esc is not reported, so the session seems to wait until its next prompt.",
    "Only sessions that Matka hosts can be answered from elsewhere. Start one with matka-cli run copilot --answers.",
  ],
  ...hostedOnly,
  controlReply: blockPrompt,
  normalize: createNormalizer(
    "copilot",
    {
      SessionStart: ofMain((payload) =>
        startMeaning(payload, { new: "startup" }),
      ),
      UserPromptSubmit: ofMain(promptMeaning),
      PreToolUse: ofMain((payload) => ({
        event: toolEvent("tool.started", payload),
      })),
      PostToolUse: ofMain((payload) => ({
        event: toolEvent("tool.finished", payload),
      })),
      PostToolUseFailure: ofMain((payload) => ({
        event: { ...toolEvent("tool.finished", payload), failed: true },
      })),
      Notification: ofMain((payload) =>
        payload["notification_type"] === "permission_prompt"
          ? waitsForPermission
          : undefined,
      ),
      SubagentStart: ofItsOwn((payload) => ({
        event: {
          ...subagentEvent("subagent.started", payload),
          parent: "root",
        },
      })),
      SubagentStop: ofItsOwn((payload) => ({
        event: subagentEvent("subagent.finished", payload),
      })),
      Stop: ofMain(() => ({ event: { type: "turn.completed" } })),
      SessionEnd: ofMain(() => ({ event: { type: "session.ended" } })),
    },
    { translate: (payload) => renamed(namedStart(payload)) },
  ),
};
