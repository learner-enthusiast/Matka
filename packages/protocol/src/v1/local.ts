import { z } from "zod";
import {
  cancelReasonSchema,
  interventionDecisionSchema,
  interventionKindSchema,
  interventionRequestSchema,
} from "./intervention.ts";

/**
 * Local protocol between the hook, the CLI and the daemon on one machine.
 * Nothing here is sent to a server. See ingestion.ts for what can be.
 */
export const LOCAL_PROTOCOL_VERSION = 1;
/** Largest frame a client may send, and the largest it must accept. */
export const MAX_REQUEST_BYTES = 64 * 1024;
export const MAX_RESPONSE_BYTES = 512 * 1024;
export const MAX_LISTED_SESSIONS = 200;
export const MAX_LISTED_EVENTS = 200;

const version = z.literal(LOCAL_PROTOCOL_VERSION);
const time = z.iso.datetime();

/**
 * The agents that this version sets up, starts and tracks. One is added only
 * together with its adapter, after the lab has proved it with the real agent.
 */
export const agentKindSchema = z.enum([
  ...["claude_code", "codex", "grok", "cursor", "copilot", "antigravity"],
  "gemini",
] as const);
export type AgentKind = z.infer<typeof agentKindSchema>;

/**
 * The agents whose sessions the server can hold and the dashboard can name.
 * Being in this list promises nothing. It lets a server be updated before the
 * machines are.
 */
export const sessionAgentSchema = z.enum([
  ...["claude_code", "codex", "grok", "cursor", "copilot", "antigravity"],
  "gemini",
] as const);
export type SessionAgent = z.infer<typeof sessionAgentSchema>;

/** The agent's own conversation ID. A resumed conversation keeps it. */
export const agentSessionIdSchema = z
  .string()
  .regex(/^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$/u);

/** The program of an agent that leaves out when it ends or when it asks. */
const agentProcessSchema = z.int().min(2);

/** PostgreSQL bigint range, as a decimal string so JSON cannot round it. */
const MAX_SEQUENCE = String(2n ** 63n - 1n);
export const sequenceSchema = z
  .string()
  .regex(/^[1-9]\d{0,18}$/u)
  .refine(
    // Same length, so comparing text compares the numbers. Refinements also
    // run on text that failed the pattern, where BigInt() would throw.
    (value) => value.length < MAX_SEQUENCE.length || value <= MAX_SEQUENCE,
  );

const word = (max: number) =>
  z.string().regex(new RegExp(`^[A-Za-z0-9_.-]{1,${String(max)}}$`, "u"));
/** The agent's own ID of a subagent. Only unique within its session. */
export const subagentIdSchema = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/u);
const subagent = {
  subagent: z.literal(true).optional(),
  /** Which one it was. */
  by: subagentIdSchema.optional(),
};
/** Kinds that agents bring along. The names of a person's own are private. */
export const subagentKindSchema = z.enum([
  ...["general-purpose", "Explore", "Plan", "default", "worker", "explorer"],
  ...["explore", "task", "code-review", "research", "custom"],
] as const);
export type SubagentKind = z.infer<typeof subagentKindSchema>;
export const subagentStarted = z.strictObject({
  type: z.literal("subagent.started"),
  id: subagentIdSchema.optional(),
  kind: subagentKindSchema.optional(),
  /** The agent said that the session itself started it. */
  parent: z.literal("root").optional(),
});
export const subagentFinished = z.strictObject({
  type: z.literal("subagent.finished"),
  id: subagentIdSchema.optional(),
  kind: subagentKindSchema.optional(),
  /** The agent's own helper, for example for a side question. */
  helper: z.literal(true).optional(),
});

export const startSourceSchema = z.enum([
  ...["startup", "resume", "clear", "compact", "fork"],
] as const);

/**
 * Every hook that setup installs, by one name for all agents. Not every agent
 * has all of them, and some call them differently.
 */
export const hookNameSchema = z.enum([
  ...["SessionStart", "UserPromptSubmit", "UserPromptExpansion"],
  ...["PreToolUse", "PostToolUse", "PostToolUseFailure", "PermissionRequest"],
  ...["SubagentStart", "SubagentStop", "Stop", "StopFailure", "Interrupt"],
  ...["Notification", "SessionEnd"],
] as const);
export type HookName = z.infer<typeof hookNameSchema>;

/** Everything Matka knows about a moment. It has no place for content. */
export const lifecycleEventSchema = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("session.started"),
    source: startSourceSchema,
  }),
  z.strictObject({ type: z.literal("prompt.submitted") }),
  z.strictObject({
    type: z.literal("tool.started"),
    tool: word(64),
    ...subagent,
  }),
  z.strictObject({
    type: z.literal("tool.finished"),
    tool: word(64),
    failed: z.literal(true).optional(),
    /** The subagent that this call started. */
    started: subagentIdSchema.optional(),
    ...subagent,
  }),
  z.strictObject({
    type: z.literal("permission.requested"),
    tool: word(64),
    ...subagent,
  }),
  /** Allowed in the terminal, so the agent goes on. Few agents tell. */
  z.strictObject({ type: z.literal("permission.answered") }),
  subagentStarted,
  subagentFinished,
  z.strictObject({ type: z.literal("turn.completed") }),
  z.strictObject({ type: z.literal("turn.failed") }),
  z.strictObject({ type: z.literal("turn.interrupted") }),
  z.strictObject({ type: z.literal("session.ended") }),
]);
export type LifecycleEvent = z.infer<typeof lifecycleEventSchema>;

/** One retained event of one tracking run. */
export const sessionEventSchema = z.strictObject({
  v: version,
  id: z.uuid(),
  /** The Matka tracking run, not the agent's session. */
  runId: z.uuid(),
  seq: sequenceSchema,
  occurredAt: time,
  event: lifecycleEventSchema,
});
export type SessionEvent = z.infer<typeof sessionEventSchema>;

export const agentStatusSchema = z.enum([
  ...["unknown", "idle", "working", "waiting_for_input"],
  ...["interrupted", "failed", "ended"],
] as const);
export type AgentStatus = z.infer<typeof agentStatusSchema>;

export const sessionViewSchema = z.strictObject({
  agent: agentKindSchema,
  sessionId: agentSessionIdSchema,
  profile: z.string().optional(),
  /** One stretch of the conversation being open. Resuming starts another. */
  instanceId: z.uuid(),
  project: z.string().min(1).max(40).optional(),
  status: agentStatusSchema,
  /** Nothing was heard for a while. This does not mean that it ended. */
  stale: z.boolean(),
  firstSeenAt: time,
  lastSeenAt: time,
  tracking: z
    .strictObject({
      runId: z.uuid(),
      active: z.boolean(),
      startedAt: time,
      events: z.int().nonnegative(),
    })
    .nullable(),
  /** Set when this tracking run is also sent to the server. */
  sharing: z
    .strictObject({
      runId: z.uuid(),
      /** `closing` delivers what is queued. `blocked` needs a new start. */
      state: z.enum(["active", "closing", "blocked"]),
      queued: z.int().nonnegative(),
    })
    .optional(),
  /** Set when its questions can also be answered from the dashboard. */
  remote: z.literal(true).optional(),
  /** Set when it can also be sent messages that it did not ask for. */
  prompts: z.literal(true).optional(),
  /** Set when some of its own commands can be run from there, too. */
  commands: z.literal(true).optional(),
  /** Set when Matka started the agent and its own hook proved which run. */
  managed: z
    .strictObject({
      runId: z.uuid(),
      /** Counts the sessions that this run has had, one after another. */
      generation: z.int().positive(),
    })
    .optional(),
});
export type SessionView = z.infer<typeof sessionViewSchema>;

/**
 * Names one session exactly. `id` is the full agent session ID or the
 * eight-character suffix that lists show. Anything ambiguous is refused.
 */
export const sessionSelectorSchema = z.strictObject({
  agent: agentKindSchema.optional(),
  id: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$/u),
  /** Set when choosing from a list, so a session resumed since is refused. */
  instanceId: z.uuid().optional(),
});
export type SessionSelector = z.infer<typeof sessionSelectorSchema>;

/**
 * Set when the agent does not use its usual settings directory. The same
 * conversation ID in two directories means two conversations.
 */
const profile = z
  .string()
  .regex(/^[a-f0-9]{16}$/u)
  .optional();
const identity = {
  ...{ agent: agentKindSchema, profile },
  sessionId: agentSessionIdSchema,
  project: z.string().min(1).max(40).optional(),
};
/**
 * What an agent shows right now, from one that reports this instead of the
 * moment at which it changes. `asking` is a question to the person.
 */
export const shownStateSchema = z.enum(["asking", "working", "idle"]);
export type ShownState = z.infer<typeof shownStateSchema>;
/** What a hook tells the daemon. `event` is absent for mere presence. */
export const observationSchema = z.strictObject({
  ...identity,
  occurredAt: time,
  /** Which hook reported it. */
  hook: hookNameSchema.optional(),
  /** The agent's ID for one tool call, only used to drop duplicates. */
  toolCallId: z.string().min(1).max(200).optional(),
  /** Pairs a permission request with its tool. Neither shows the input. */
  toolKey: z
    .string()
    .regex(/^[a-f0-9]{32}$/u)
    .optional(),
  event: lifecycleEventSchema.optional(),
  state: shownStateSchema.optional(),
  /** The run that Matka started this agent in. A claim that is checked. */
  managedRun: z.uuid().optional(),
});
export type Observation = z.infer<typeof observationSchema>;

export const daemonModeSchema = z.enum([
  /** Ends with the terminal that started it. */
  "foreground",
  /** Runs in Matka's own tmux, whatever happens to terminals. */
  "detached",
]);
export type DaemonMode = z.infer<typeof daemonModeSchema>;

export const MAX_ACTIVITY = 200;
/**
 * What happened on this machine, for the terminal interface. Sessions that
 * nobody tracks show no more than `sessions` does.
 */
export const activitySchema = z.strictObject({
  n: z.int().positive(),
  at: time,
  agent: agentKindSchema,
  sessionId: agentSessionIdSchema,
  status: agentStatusSchema,
  what: z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("discovered") }),
    z.strictObject({ kind: z.literal("status") }),
    z.strictObject({ kind: z.literal("tracked") }),
    z.strictObject({ kind: z.literal("untracked") }),
    /** Only of tracked sessions. */
    z.strictObject({
      kind: z.literal("event"),
      type: z.string().max(40),
      hook: hookNameSchema.optional(),
      seq: z.int().positive(),
    }),
    /** Questions, answers and messages through the server. Never their text. */
    z.strictObject({
      kind: z.literal("remote"),
      request: interventionKindSchema,
      step: z.enum(["asked", "received", "passed", "uncertain", "closed"]),
      reason: cancelReasonSchema.optional(),
    }),
  ]),
});
export type Activity = z.infer<typeof activitySchema>;

export const controlActionSchema = z.enum(["start", "stop", "status"]);
export type ControlAction = z.infer<typeof controlActionSchema>;

/** The account and server that the person saw when they agreed to share. */
export const destinationSchema = z.strictObject({
  server: z.url().max(512),
  deviceId: z.uuid(),
});
export type Destination = z.infer<typeof destinationSchema>;

const envelope = { v: version, id: z.uuid() };
export const localRequestSchema = z.discriminatedUnion("type", [
  z.strictObject({
    ...envelope,
    type: z.literal("observe"),
    observation: observationSchema,
    /** This hook can pass a message on to the agent. */
    accepts: z.literal(true).optional(),
    /** Matka hosts this agent, so it can be answered from elsewhere. */
    hosted: z.literal(true).optional(),
    process: agentProcessSchema.optional(),
  }),
  /** Waits a while for a message to an idle session that Matka hosts. */
  z.strictObject({
    ...envelope,
    type: z.literal("next"),
    ...{ agent: agentKindSchema, sessionId: agentSessionIdSchema, profile },
  }),
  /** An exact command that a hook received inside the session itself. */
  z.strictObject({
    ...envelope,
    type: z.literal("control"),
    action: controlActionSchema,
    observation: observationSchema,
    process: agentProcessSchema.optional(),
  }),
  z.strictObject({ ...envelope, type: z.literal("sessions") }),
  z.strictObject({
    ...envelope,
    type: z.literal("track"),
    selector: sessionSelectorSchema,
  }),
  z.strictObject({
    ...envelope,
    type: z.literal("untrack"),
    selector: sessionSelectorSchema,
  }),
  z.strictObject({
    ...envelope,
    type: z.literal("share"),
    selector: sessionSelectorSchema,
    destination: destinationSchema,
    /** Goes on with this run of the server, which the person chose. */
    run: z.uuid().optional(),
  }),
  z.strictObject({
    ...envelope,
    type: z.literal("unshare"),
    selector: sessionSelectorSchema,
  }),
  /** Lets the paired account answer this session's questions. */
  z.strictObject({
    ...envelope,
    type: z.literal("remote"),
    selector: sessionSelectorSchema,
    destination: destinationSchema,
    /** Also takes messages that the session did not ask for. */
    prompts: z.literal(true).optional(),
    /** Also runs some of its own commands. Needs `prompts`. */
    commands: z.literal(true).optional(),
  }),
  z.strictObject({
    ...envelope,
    type: z.literal("unremote"),
    selector: sessionSelectorSchema,
  }),
  /** A hook reports a question and learns whether to wait for an answer. */
  z.strictObject({
    ...envelope,
    type: z.literal("ask"),
    observation: observationSchema,
    request: interventionRequestSchema,
    /** The same question as before, which is not reported twice. */
    again: z.literal(true).optional(),
  }),
  /** Held open until there is an answer or a reason to stop waiting. */
  z.strictObject({
    ...envelope,
    type: z.literal("await"),
    interventionId: z.uuid(),
  }),
  /** The hook wrote the answer to the agent. */
  z.strictObject({
    ...envelope,
    type: z.literal("handed"),
    interventionId: z.uuid(),
  }),
  /** Stops all sharing and deletes everything not yet sent. */
  z.strictObject({ ...envelope, type: z.literal("withdraw") }),
  /** What may be started from elsewhere has changed. Reads it again. */
  z.strictObject({ ...envelope, type: z.literal("launching") }),
  /** This machine was just paired, so the daemon can connect. */
  z.strictObject({ ...envelope, type: z.literal("paired") }),
  z.strictObject({ ...envelope, type: z.literal("status") }),
  /**
   * An agent is about to resume this conversation in the caller's terminal.
   * It is tracked once its own hook has said so. Repeated while it runs, and
   * refused while somebody else does the same.
   */
  z.strictObject({
    ...envelope,
    type: z.literal("expect"),
    ...{ agent: agentKindSchema, sessionId: agentSessionIdSchema, profile },
    claim: z.uuid(),
    /** To `ask` changes nothing. */
    step: z.enum(["ask", "wait", "over"]),
  }),
  /** Terminal output was stored that somebody agreed to send. */
  z.strictObject({ ...envelope, type: z.literal("logged") }),
  /** Also sends the terminal output of a shared session, from now on. */
  z.strictObject({
    ...envelope,
    type: z.literal("upload"),
    /** A run that Matka manages. */
    run: z.uuid(),
    destination: destinationSchema,
  }),
  /** Deletes what was not sent yet. What the server has stays there. */
  z.strictObject({
    ...envelope,
    type: z.literal("unupload"),
    run: z.uuid(),
  }),
  z.strictObject({
    ...envelope,
    type: z.literal("activity"),
    /** The last entry that the caller has. */
    after: z.int().nonnegative(),
  }),
  /** Refused while sessions are tracked, unless `force` is set. */
  z.strictObject({
    ...envelope,
    type: z.literal("stop"),
    /** Another daemon takes over at once. */
    handover: z.boolean(),
    force: z.boolean(),
  }),
  z.strictObject({
    ...envelope,
    type: z.literal("events"),
    selector: sessionSelectorSchema,
    limit: z.int().min(1).max(MAX_LISTED_EVENTS),
  }),
]);
export type LocalRequest = z.infer<typeof localRequestSchema>;
export type LocalRequestType = LocalRequest["type"];

const change = z.strictObject({
  session: sessionViewSchema,
  /** False when the session already was in the requested state. */
  changed: z.boolean(),
});
export const syncStatusSchema = z.strictObject({
  /**
   * `off`: nothing is shared. `ready`: the last request worked, or none was
   * needed yet. `retrying`: the server could not be used. `paused`: this
   * machine must be paired again, or its files cannot be used.
   */
  state: z.enum(["off", "ready", "retrying", "paused"]),
  problem: z
    .enum([
      ...["unreachable", "rate_limited", "unavailable", "unexpected"],
      ...["unauthorized", "credentials", "storage"],
    ] as const)
    .nullable(),
  server: z.string().max(512).nullable(),
  shared: z.int().nonnegative(),
  blocked: z.int().nonnegative(),
  queued: z.int().nonnegative(),
  oldestAt: time.nullable(),
  lastAcknowledgedAt: time.nullable(),
  retryAt: time.nullable(),
});
export type SyncStatus = z.infer<typeof syncStatusSchema>;
/** The daemon's one connection to the server. */
export const linkStatusSchema = z.strictObject({
  /**
   * `unpaired`: there is no account. `refused`: the server does not accept
   * this machine any more. `outdated`: the server is too old for this version.
   */
  state: z.enum([
    ...["unpaired", "connecting", "syncing", "connected", "waiting"],
    ...["refused", "outdated", "stopped"],
  ] as const),
  server: z.string().max(512).nullable(),
  connectedAt: time.nullable(),
  /** When the server was last heard of. */
  heardAt: time.nullable(),
  /** When the last command arrived. */
  commandAt: time.nullable(),
  retryAt: time.nullable(),
  /** When this machine's access ends, unless it is renewed before. */
  accessUntil: time.nullable(),
  /** Connections that broke since the daemon started. */
  reconnects: z.int().nonnegative(),
  /** Why there is no connection, or why the last one ended. */
  reason: z
    .enum([
      ...["unreachable", "tls", "timeout", "rate_limited", "unavailable"],
      ...["closed", "silent", "replaced", "invalid", "unauthorized"],
      ...["credentials", "expired"],
    ] as const)
    .nullable(),
  /** Messages that wait to be written. */
  sending: z.int().nonnegative(),
});
export type LinkStatus = z.infer<typeof linkStatusSchema>;
export const remoteStatusSchema = z.strictObject({
  sessions: z.int().nonnegative(),
  /** Questions that wait for an answer from the dashboard. */
  waiting: z.int().nonnegative(),
  connection: z.enum(["closed", "connecting", "open", "refused"]),
});
export const logStatusSchema = z.strictObject({
  /**
   * `absent`: this version cannot send terminal output. `delayed`: the server
   * did not confirm several times. Everything stays stored meanwhile.
   */
  state: z.enum(["absent", "offline", "ready", "delayed", "storage"]),
  streams: z.int().nonnegative(),
  /** Refused by the server for good. */
  blocked: z.int().nonnegative(),
  records: z.int().nonnegative(),
  bytes: z.int().nonnegative(),
  /** Bytes that found no space and are marked as missing. */
  lost: z.int().nonnegative(),
  persistedAt: time.nullable(),
});
export type LogStatus = z.infer<typeof logStatusSchema>;
export type RemoteStatus = z.infer<typeof remoteStatusSchema>;

export const launchingSchema = z.strictObject({
  /**
   * `off`: nothing may be started. `waiting`: the server does not know yet, or
   * is too old for it. `storage`: Matka's own record cannot be used.
   */
  state: z.enum(["off", "waiting", "offered", "storage"]),
  /** Agents that run because of a request from elsewhere. */
  running: z.int().nonnegative(),
});
export type Launching = z.infer<typeof launchingSchema>;

export const localResults = {
  observe: z.strictObject({
    /** For the agent, from someone its owner allowed to send it. */
    prompt: z.strictObject({ id: z.uuid(), text: z.string() }).optional(),
  }),
  next: z.strictObject({
    prompt: z.strictObject({ id: z.uuid(), text: z.string() }).optional(),
  }),
  control: change,
  sessions: z.strictObject({
    sessions: z.array(sessionViewSchema).max(MAX_LISTED_SESSIONS),
  }),
  track: change,
  untrack: change,
  share: change.extend({
    /** Several runs of this conversation exist, so nothing was changed yet. */
    choose: z
      .array(z.object({ runId: z.uuid(), startedAt: time, lastEventAt: time }))
      .optional(),
  }),
  unshare: change,
  remote: change,
  unremote: change,
  ask: z.strictObject({
    /** Null when nobody may answer from elsewhere. */
    interventionId: z.uuid().nullable(),
    waitMs: z.int().nonnegative(),
  }),
  await: z.strictObject({ decision: interventionDecisionSchema.nullable() }),
  handed: z.strictObject({}),
  logged: z.strictObject({}),
  upload: z.strictObject({ changed: z.boolean() }),
  unupload: z.strictObject({ changed: z.boolean() }),
  withdraw: z.strictObject({ runs: z.int().nonnegative() }),
  launching: launchingSchema,
  paired: z.strictObject({}),
  expect: z.strictObject({ tracked: z.boolean() }),
  status: z.strictObject({
    startedAt: time,
    mode: daemonModeSchema,
    sessions: z.int().nonnegative(),
    tracked: z.int().nonnegative(),
    sync: syncStatusSchema,
    remote: remoteStatusSchema,
    logs: logStatusSchema,
    link: linkStatusSchema,
  }),
  activity: z.strictObject({
    entries: z.array(activitySchema).max(MAX_ACTIVITY),
  }),
  stop: z.strictObject({
    mode: daemonModeSchema,
    projectNames: z.boolean(),
  }),
  events: z.strictObject({
    session: sessionViewSchema,
    events: z.array(sessionEventSchema).max(MAX_LISTED_EVENTS),
  }),
} satisfies Record<LocalRequestType, z.ZodType>;
export type LocalResult<T extends LocalRequestType> = z.infer<
  (typeof localResults)[T]
>;

export const localErrorCodeSchema = z.enum([
  ...["unsupported_version", "invalid_request", "too_large", "internal"],
  ...["not_found", "ambiguous", "not_live", "not_tracked", "limit_reached"],
  ...["not_paired", "destination_changed", "storage_failed"],
  ...[
    "not_shared",
    "unreachable",
    "in_use",
    "not_kept",
    "unavailable",
    "not_hosted",
  ],
  "still_sending",
] as const);
export type LocalErrorCode = z.infer<typeof localErrorCodeSchema>;

export const localResponseSchema = z.discriminatedUnion("ok", [
  z.strictObject({ ...envelope, ok: z.literal(true), result: z.unknown() }),
  z.strictObject({
    v: version,
    /** Null when the request was too broken to carry an ID. */
    id: z.uuid().nullable(),
    ok: z.literal(false),
    error: z.strictObject({ code: localErrorCodeSchema }),
  }),
]);
export type LocalResponse = z.infer<typeof localResponseSchema>;
