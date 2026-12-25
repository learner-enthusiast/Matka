import { z } from "zod";

export const agents = ["claude_code", "codex"] as const;
export type Agent = (typeof agents)[number];

const id = z.string().min(1).max(256);
const path = z.string().min(1).max(4096);
const flag = z.boolean().optional();

// Loose objects: agents add fields between versions, and the probe reports
// their names. Only identity and a few enumerated values are ever read.
const claude = {
  session_id: id,
  transcript_path: path.optional(),
  prompt_id: id.optional(),
  agent_id: id.optional(),
  // Codex-only. Its presence means the hook is registered for the wrong agent.
  turn_id: z.never().optional(),
};
const codex = {
  session_id: id,
  transcript_path: path.nullable(),
  agent_id: id.optional(),
  prompt_id: z.never().optional(),
};
const codexTurn = { ...codex, turn_id: id };

const startSource = z.enum(["startup", "resume", "clear", "compact", "fork"]);

const schemas = {
  claude_code: {
    SessionStart: z.looseObject({ ...claude, source: startSource }),
    UserPromptSubmit: z.looseObject({ ...claude, prompt: z.string() }),
    UserPromptExpansion: z.looseObject(claude),
    PreToolUse: z.looseObject({ ...claude, tool_name: z.string() }),
    PermissionRequest: z.looseObject({ ...claude, tool_name: z.string() }),
    PostToolUse: z.looseObject({ ...claude, tool_name: z.string() }),
    PostToolUseFailure: z.looseObject({ ...claude, is_interrupt: flag }),
    Notification: z.looseObject({
      ...claude,
      notification_type: z.string(),
    }),
    SubagentStart: z.looseObject({ ...claude, agent_id: id }),
    SubagentStop: z.looseObject({ ...claude, agent_id: id }),
    Stop: z.looseObject({ ...claude, stop_hook_active: z.boolean() }),
    StopFailure: z.looseObject(claude),
    Interrupt: z.looseObject({
      ...claude,
      source: z.enum(["user", "session", "system"]),
      reason: z.enum(["stop", "permission_denied", "rewind", "other"]),
    }),
    SessionEnd: z.looseObject({ ...claude, reason: z.string() }),
  },
  codex: {
    SessionStart: z.looseObject({ ...codex, source: startSource }),
    UserPromptSubmit: z.looseObject({ ...codexTurn, prompt: z.string() }),
    PreToolUse: z.looseObject({ ...codexTurn, tool_name: z.string() }),
    PermissionRequest: z.looseObject({ ...codexTurn, tool_name: z.string() }),
    PostToolUse: z.looseObject({ ...codexTurn, tool_name: z.string() }),
    SubagentStart: z.looseObject({ ...codexTurn, agent_id: id }),
    SubagentStop: z.looseObject({ ...codexTurn, agent_id: id }),
    Stop: z.looseObject({ ...codexTurn, stop_hook_active: z.boolean() }),
    Interrupt: z.looseObject(codexTurn),
    SessionEnd: z.looseObject({ ...codex, reason: z.string() }),
  },
} satisfies Record<Agent, Record<string, z.ZodType>>;

export const eventNames = (agent: Agent): string[] =>
  Object.keys(schemas[agent]);

export function schemaFor(agent: Agent, event: string): z.ZodType | undefined {
  const known: Record<string, z.ZodType> = schemas[agent];
  return Object.hasOwn(known, event) ? known[event] : undefined;
}

/** The only values copied from a payload. Anything else is reported by type. */
export const reportable: Record<string, readonly string[]> = {
  source: [...startSource.options, "user", "session", "system"],
  reason: [
    ...["stop", "permission_denied", "rewind", "other", "clear", "resume"],
    ...["logout", "prompt_input_exit"],
  ],
  via: ["terminal", "client"],
  notification_type: ["permission_prompt", "idle_prompt"],
  permission_mode: [
    ...["default", "plan", "acceptEdits", "auto", "dontAsk"],
    "bypassPermissions",
  ],
};
