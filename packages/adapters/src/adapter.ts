import {
  agentSessionIdSchema,
  controlActionSchema,
  observationSchema,
  startSourceSchema,
  subagentIdSchema,
  subagentKindSchema,
  type AgentKind,
  type HookName,
  type InterventionKind,
  type ControlAction,
  type LifecycleEvent,
  type LaunchMode,
  type Observation,
  type SessionAgent,
  type ShownState,
  type SubagentKind,
} from "@matka/protocol";
import { z } from "zod";
import type { DescribeOptions, Interaction } from "./intervention.ts";
import type { ModelList } from "./models.ts";

export type Ignored =
  | "unknown_event"
  | "event_mismatch"
  | "missing_session"
  | "unexpected_shape"
  /** Another agent ran this agent's hook. */
  | "foreign";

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
  /** As the agent calls it. */
  event: string;
  /** Limits the hook to one command name, where the agent supports it. */
  matcher?: string;
  timeoutSeconds: number;
};

/** One name under which the agent may be installed. */
export type Program = {
  name: string;
  /**
   * What the real path has to look like. Needed where the name says too
   * little, as `agent` does, so that no other software is started instead.
   */
  target?: RegExp;
};

/** How the agent is found, started and told apart on this computer. */
export type Launch = {
  /** What people type for it, as in `matka-cli run claude`. */
  word: string;
  /** Different names of the same agent, the preferred one first. */
  programs: readonly Program[];
  /**
   * Of several installations, takes what the shell would start. Otherwise
   * different versions have to be told apart by the person.
   */
  firstWins: boolean;
  /** Its settings directory, and the variable that moves it. */
  directory: {
    folder: string;
    variable?: string;
    /** The variable moves the home directory in which the folder is. */
    movesHome?: true;
  };
  /** Goes on with exactly this conversation. Never the latest, never a copy. */
  resume: (sessionId: string) => string[];
  /**
   * Starts it with a first message, as its own argument for that. The message
   * follows a space, so that it is never read as an option or a command.
   */
  prompt: (text: string) => string[];
  /**
   * It runs no hook for a message that it was started with, only for typed
   * ones. The first finished turn then shows that it got the message.
   */
  silentPrompt?: true;
  /**
   * For a new session that is started from elsewhere, where hooks have to name
   * the run. Only set where they would not, since one server runs them for all
   * terminals. A resumed session is known by its ID instead.
   */
  alone?: readonly string[];
  /** Only modes that ask as often as the default, or do less. */
  modes: Partial<Record<LaunchMode, readonly string[]>>;
  /** The option that names a model for a start. */
  model: string;
  /**
   * How a level of effort is asked for, and the levels that its option knows.
   * Absent where it has none, or where the level is part of the model's name.
   */
  effort?: { args: (level: string) => string[]; levels: readonly string[] };
  /** It keeps both for later sessions, and has no way not to. */
  savesModel?: true;
  models: ModelList;
  /**
   * Speaks the Agent Client Protocol when it is started like this. Then it
   * asks whoever started it, after its own rules, and waits for the answer.
   */
  host?: {
    args: (effort: readonly string[]) => string[];
    /**
     * Which conversations it can go on with like this. Some keep those of
     * their own interface apart.
     */
    resumes: "all" | "hosted";
    /** Tells a command only as the title of its question, which is complete. */
    titleIsCommand?: true;
    /** It has no way to ask a question when it is hosted, so it is given one. */
    needsAskTool?: true;
    /** What its questions leave out, for the person who answers. */
    untold?: string;
  };
  /**
   * Hooks have the environment of the terminal that started the agent. False
   * where one server runs them for all terminals, so that they prove nothing
   * about the terminal.
   */
  hooksInherit: boolean;
  /** A variable that the agent sets in the shells that its model uses. */
  shellMark: string;
  /** Says that a session ended when another one takes its place. */
  endsReplaced: boolean;
  /**
   * One process never has or shows a session that its hooks do not name. Where
   * this is not proved, what a terminal shows may belong to another session.
   */
  oneAtATime: boolean;
  /**
   * Says nothing when a conversation is resumed, so that its first prompt has
   * to prove it.
   */
  resumesSilently?: true;
  /** Never says that a session ended, so the end of its process has to tell. */
  endsSilently?: true;
  /**
   * Runs no hook when it asks whether a command may run. Its hook before the
   * tool with this name comes before the question, and the command starts as
   * a child of its program after the answer. So a command that was announced
   * and does not start is a question.
   */
  asksSilently?: { tool: string };
  /**
   * Its subagents report tools under conversation IDs of their own, without a
   * sign that nobody opened them. So only a start or a prompt makes a session.
   */
  unmarkedSubagents?: true;
  /**
   * Set only for hooks of the terminal program, where other programs of the
   * same maker run the same hooks.
   */
  hookMark?: string;
  /**
   * The moment at which its hooks first name the session. With the first
   * prompt, the start and the prompt are reported in any order.
   */
  named: "at_start" | "first_prompt";
};

/** Where and how hooks are written into the agent's settings. */
export type HookFile = {
  /** In the settings directory. */
  file: string;
  /**
   * `groups` holds handlers in groups with a matcher, `entries` directly.
   * Either way they are listed by event, under this key.
   */
  layout: {
    key: string;
    events: "groups" | "entries";
    /** Events that have groups although the others have entries. */
    grouped?: readonly string[];
    /** What may stand beside the events. `enabled` turns all of them off. */
    beside?: readonly string[];
  };
  /** What a new file needs besides the hooks. */
  base?: Readonly<Record<string, unknown>>;
  handler: (
    argv: readonly string[],
    timeoutSeconds: number,
  ) => Record<string, unknown>;
};

/**
 * Some agents pass what they show to a command that may write the title of the
 * window or a line below the prompt. Matka's writes nothing, so nothing
 * changes on the screen. It only takes a place that the person does not use.
 */
export type StateCommand = {
  /** In the settings directory. */
  file: string;
  /** What Matka calls it, as if it was a hook. */
  event: string;
  /** Where it can stand, the preferred place first. */
  places: readonly { key: string; further?: Record<string, unknown> }[];
};

/** Makes the command discoverable. The hook does the work. */
export type Skill = {
  /** Personal skills live in the settings or in the home directory. */
  within: "settings" | "home";
  folder: string;
  /** Further lines of the front matter. */
  front: readonly string[];
  files: Readonly<Record<string, string>>;
};

export type Adapter = {
  agent: AgentKind;
  name: string;
  launch: Launch;
  hookFile: HookFile;
  stateCommand?: StateCommand;
  /** Absent where the command needs none, or where one would get in its way. */
  skill?: Skill;
  /** What the person has to do after setup. */
  nextStep: string;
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

/** What an event means: a moment, mere presence, a state or a command. */
export type Meaning =
  | { state: ShownState }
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

/**
 * How the agents write the names of MCP tools: mcp__server__tool,
 * mcp_server_tool, server__tool and MCP:tool. Copilot's server-tool looks like
 * no name of a tool at all.
 */
const mcpName = /^(?:mcp_|MCP:)|__/u;
/** Further signs of such a tool. */
const mcpFields = ["mcp_context", "mcp_server_name"];
/** MCP tool names can name private servers, so only the kind is kept. */
export function toolEvent<
  T extends "tool.started" | "tool.finished" | "permission.requested",
>(type: T, payload: Payload) {
  const name = read(text, payload["tool_name"]);
  const known = /^[A-Za-z][A-Za-z0-9_]{0,63}$/u.test(name);
  const isMcp =
    mcpName.test(name) ||
    mcpFields.some((field) => Object.hasOwn(payload, field));
  const tool = isMcp ? "mcp" : known ? name : "other";
  return {
    type,
    tool,
    ...(payload.agent_id ? { subagent: true as const } : {}),
    ...named("by", payload.agent_id),
  };
}

/** Something else than an ID says nothing about which one it was. */
export function named(
  key: "by" | "id" | "started",
  id: unknown,
): { by?: string; id?: string; started?: string } {
  const { data } = subagentIdSchema.safeParse(id);
  return data ? { [key]: data } : {};
}
/** The names of kinds that a person made can say what they work on. */
function kindOf(type: unknown): { kind?: SubagentKind } {
  if (typeof type !== "string" || !type) return {};
  return { kind: subagentKindSchema.safeParse(type).data ?? "custom" };
}
export const subagentEvent = <
  T extends "subagent.started" | "subagent.finished",
>(
  type: T,
  payload: Payload,
) => ({
  type,
  ...named("id", payload.agent_id),
  ...kindOf(payload["agent_type"]),
});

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

/**
 * Some agents also run the hooks they find in Claude Code's settings. What
 * they send then names their own session, which must not become Claude's.
 * Copilot even sends the same fields, so only its environment tells.
 */
const foreignFields: Partial<Record<SessionAgent, string>> = {
  cursor: "cursor_version",
};
/** Set for hooks only, not in the shells in which other agents may start. */
const foreignVariables: Partial<Record<SessionAgent, string>> = {
  grok: "GROK_HOOK_EVENT",
  copilot: "COPILOT_HOOK_DEPTH",
};
const hasMarkOfOther = (
  marks: Partial<Record<SessionAgent, string>>,
  agent: AgentKind,
  value: object,
) =>
  Object.entries(marks).some(
    ([owner, mark]) => owner !== agent && Object.hasOwn(value, mark),
  );
/** Whether anything else than this very program runs the current hook. */
export const isRunByOther = (
  { agent, launch: { hookMark } }: Pick<Adapter, "agent" | "launch">,
  env: object,
) =>
  hasMarkOfOther(foreignVariables, agent, env) ||
  (hookMark !== undefined && !Object.hasOwn(env, hookMark));

/**
 * For agents that name the common fields differently. Undefined if a payload
 * has a field under both names with different values, since nobody can say
 * then which session it means.
 */
export const renaming =
  (names: Readonly<Record<string, string>>) =>
  (payload: unknown): unknown => {
    const parsed = z.record(z.string(), z.unknown()).safeParse(payload);
    if (!parsed.success) return undefined;
    const result = { ...parsed.data };
    for (const [theirs, ours] of Object.entries(names)) {
      if (!Object.hasOwn(result, theirs)) continue;
      const value = result[theirs];
      if (Object.hasOwn(result, ours) && result[ours] !== value)
        return undefined;
      result[ours] = value;
    }
    return result;
  };

type Dialect = {
  translate?: (payload: unknown) => unknown;
  /** Matka's name of a hook, where the agent has another one or none. */
  hooks?: Readonly<Record<string, HookName | undefined>>;
};
export function createNormalizer(
  agent: AgentKind,
  meanings: Meanings,
  { translate = (payload) => payload, hooks = {} }: Dialect = {},
): Adapter["normalize"] {
  return (event, original, now = new Date()) => {
    const ignore = (reason: Ignored): Outcome => ({ kind: "ignored", reason });
    const meaning = Object.hasOwn(meanings, event) && meanings[event];
    if (!meaning) return ignore("unknown_event");
    if (
      typeof original === "object" &&
      original !== null &&
      hasMarkOfOther(foreignFields, agent, original)
    )
      return ignore("foreign");
    const payload = translate(original);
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
        hook: Object.hasOwn(hooks, event) ? hooks[event] : event,
        ...("event" in result && result.event ? { event: result.event } : {}),
        ...("state" in result ? { state: result.state } : {}),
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

const quote = (text: string) => `'${text.replaceAll("'", String.raw`'\''`)}'`;
/** For agents that pass the command to a shell. */
export const shellLine = (argv: readonly string[]) => argv.map(quote).join(" ");

/**
 * The entire prompt has to be the command. Anything around it, such as a
 * quotation or pasted text, makes it an ordinary prompt.
 */
export function promptMeaning(payload: Payload): Meaning {
  const prompt = read(z.string(), payload["prompt"]);
  const word = /^\$matka (\S+)\s*$/u.exec(prompt)?.[1];
  const action = controlActionSchema.safeParse(word);
  return action.success
    ? { control: action.data }
    : { event: { type: "prompt.submitted" } };
}
/** The agents have their own words for what is the same to Matka. */
export const startMeaning = (
  payload: Payload,
  words: Readonly<Record<string, string>> = {},
): Meaning => {
  const word = read(text, payload["source"]);
  const source = Object.hasOwn(words, word) ? words[word] : word;
  return {
    event: { type: "session.started", source: read(startSourceSchema, source) },
  };
};
/**
 * A question that the person sees right now. The notification does not name
 * the tool, and its message may quote what the tool would do.
 */
export const waitsForPermission: Meaning = {
  event: { type: "permission.requested", tool: "other" },
};
/**
 * No hook of these can answer exactly what is on the screen. Where Matka hosts
 * them it asks itself, for as long as the server keeps a question.
 */
export const hostedOnly = {
  waitMs: 3_600_000,
  describe: () => undefined,
  passOn: () => undefined,
} satisfies Partial<Adapter>;

/** The agents show the reason and skip the model. Verified in the lab. */
export const blockPrompt = (message: string) =>
  JSON.stringify({ decision: "block", reason: message });
