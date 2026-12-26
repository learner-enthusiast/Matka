import {
  agentSessionIdSchema,
  observationSchema,
  type AgentKind,
  type HookName,
  type InterventionKind,
  type ControlAction,
  type LifecycleEvent,
  type Observation,
} from "@matka/protocol";
import { z } from "zod";
import type { DescribeOptions, Interaction } from "./intervention.ts";

export type Ignored =
  "unknown_event" | "event_mismatch" | "missing_session" | "unexpected_shape";

export type Outcome =
  | { kind: "observation"; observation: Observation }
  /** `action` is undefined when the command had no valid argument. */
  | {
      kind: "control";
      action: ControlAction | undefined;
      observation: Observation;
    }
  | { kind: "ignored"; reason: Ignored };

/**
 * What the agent can tell or do, from the lab and its documentation. A false
 * value means that Matka knows nothing about it, not that it is fine.
 */
export type Capabilities = {
  /** Failed tools are reported apart from successful ones. */
  toolFailure: boolean;
  /** A turn that ends in a model error is reported. */
  turnFailure: boolean;
  /** Every tool runs hooks, including those hosted by the provider. */
  hostedTools: boolean;
  /** Which questions can be answered from the dashboard. */
  remote: Readonly<Record<InterventionKind, boolean>>;
};

/** One hook to register in the agent's settings. */
export type HookRegistration = {
  event: HookName;
  /** Limits the hook to one command name, where the agent supports it. */
  matcher?: string;
  timeoutSeconds: number;
};

export type Adapter = {
  agent: AgentKind;
  name: string;
  /** The command people type inside a session, without its argument. */
  command: string;
  /** The version the lab verified. See docs/agent-capabilities.md. */
  verifiedVersion: string;
  hooks: readonly HookRegistration[];
  capabilities: Capabilities;
  /** Verified gaps, in words a person can act on. */
  limitations: readonly string[];
  normalize: (event: string, payload: unknown, now?: Date) => Outcome;
  /** How long a hook may wait for an answer from elsewhere. */
  waitMs: number;
  /** What a person elsewhere could answer. Undefined for everything else. */
  describe: (
    event: string,
    payload: unknown,
    options?: DescribeOptions,
  ) => Interaction | undefined;
  /**
   * How this hook passes a message on to the agent, which goes on working.
   * Undefined where the agent takes none through hooks.
   */
  passOn: (
    event: string,
    payload: unknown,
  ) => ((message: string) => string) | undefined;
  /** Tells the user the result of a command and keeps it from the model. */
  controlReply: (message: string) => string;
};

const text = z.string().min(1);
const common = z.looseObject({
  hook_event_name: z.string(),
  session_id: agentSessionIdSchema,
  cwd: z.string().optional(),
  agent_id: text.optional(),
  tool_use_id: text.max(200).optional(),
});
export type Payload = z.infer<typeof common>;

/** What an event means: a moment, mere presence, or a control command. */
export type Meaning =
  | { event: LifecycleEvent | undefined }
  | { control: ControlAction | undefined };
export type Meanings = Record<
  string,
  (payload: Payload) => Meaning | undefined
>;

/** Reads one field, or fails the whole payload. */
export function read<T>(schema: z.ZodType<T>, value: unknown): T {
  return schema.parse(value);
}

/** MCP tool names can name private servers, so only the kind is kept. */
export function toolEvent<
  T extends "tool.started" | "tool.finished" | "permission.requested",
>(type: T, payload: Payload) {
  const name = read(text, payload["tool_name"]);
  const known = /^[A-Za-z][A-Za-z0-9_]{0,63}$/u.test(name);
  const tool = name.startsWith("mcp__") ? "mcp" : known ? name : "other";
  return {
    type,
    tool,
    ...(payload.agent_id ? { subagent: true as const } : {}),
  };
}

/** The last folder name only. The daemon drops it unless asked to keep it. */
function projectLabel(cwd: string | undefined) {
  const label = (cwd ?? "")
    .split(/[\\/]/u)
    .filter(Boolean)
    .at(-1)
    ?.replace(/[^\p{L}\p{N}._ -]/gu, "")
    .trim()
    .slice(0, 40);
  return label ? { project: label } : {};
}

export function createNormalizer(
  agent: AgentKind,
  meanings: Meanings,
): Adapter["normalize"] {
  return (event, payload, now = new Date()) => {
    const ignore = (reason: Ignored): Outcome => ({ kind: "ignored", reason });
    const meaning = Object.hasOwn(meanings, event) && meanings[event];
    if (!meaning) return ignore("unknown_event");
    const base = z
      .looseObject({ hook_event_name: z.unknown(), session_id: z.unknown() })
      .safeParse(payload);
    if (!base.success) return ignore("unexpected_shape");
    if (base.data.hook_event_name !== event) return ignore("event_mismatch");
    if (!agentSessionIdSchema.safeParse(base.data.session_id).success)
      return ignore("missing_session");
    try {
      const parsed = common.parse(payload);
      const result = meaning(parsed);
      if (!result) return ignore("unknown_event");
      const observation = observationSchema.parse({
        agent,
        sessionId: parsed.session_id,
        ...projectLabel(parsed.cwd),
        occurredAt: now.toISOString(),
        hook: event,
        ...("event" in result && result.event ? { event: result.event } : {}),
        ...(parsed.tool_use_id ? { toolCallId: parsed.tool_use_id } : {}),
      });
      return "control" in result
        ? { kind: "control", action: result.control, observation }
        : { kind: "observation", observation };
    } catch {
      // Validation errors can quote the payload, so they go no further.
      return ignore("unexpected_shape");
    }
  };
}

/** Both agents show the reason and skip the model. Verified in the lab. */
export const blockPrompt = (message: string) =>
  JSON.stringify({ decision: "block", reason: message });
