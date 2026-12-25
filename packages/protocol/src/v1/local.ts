import { z } from "zod";

/**
 * Local protocol between the hook, the CLI and the daemon on one machine.
 * Nothing here is sent to a server.
 */
export const LOCAL_PROTOCOL_VERSION = 1;
/** Largest frame a client may send, and the largest it must accept. */
export const MAX_REQUEST_BYTES = 16 * 1024;
export const MAX_RESPONSE_BYTES = 512 * 1024;
export const MAX_LISTED_SESSIONS = 200;
export const MAX_LISTED_EVENTS = 200;

const version = z.literal(LOCAL_PROTOCOL_VERSION);
const time = z.iso.datetime();

export const agentKindSchema = z.enum(["claude_code", "codex"]);
export type AgentKind = z.infer<typeof agentKindSchema>;

/** The agent's own conversation ID. A resumed conversation keeps it. */
export const agentSessionIdSchema = z
  .string()
  .regex(/^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$/u);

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
const subagent = { subagent: z.literal(true).optional() };

export const startSourceSchema = z.enum([
  ...["startup", "resume", "clear", "compact", "fork"],
] as const);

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
    ...subagent,
  }),
  z.strictObject({
    type: z.literal("permission.requested"),
    tool: word(64),
    ...subagent,
  }),
  z.strictObject({ type: z.literal("subagent.started") }),
  z.strictObject({ type: z.literal("subagent.finished") }),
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

const identity = {
  agent: agentKindSchema,
  sessionId: agentSessionIdSchema,
  project: z.string().min(1).max(40).optional(),
};
/** What a hook tells the daemon. `event` is absent for mere presence. */
export const observationSchema = z.strictObject({
  ...identity,
  occurredAt: time,
  /** The agent's ID for one tool call, only used to drop duplicates. */
  toolCallId: z.string().min(1).max(200).optional(),
  event: lifecycleEventSchema.optional(),
});
export type Observation = z.infer<typeof observationSchema>;

export const controlActionSchema = z.enum(["start", "stop", "status"]);
export type ControlAction = z.infer<typeof controlActionSchema>;

const envelope = { v: version, id: z.uuid() };
export const localRequestSchema = z.discriminatedUnion("type", [
  z.strictObject({
    ...envelope,
    type: z.literal("observe"),
    observation: observationSchema,
  }),
  /** An exact command that a hook received inside the session itself. */
  z.strictObject({
    ...envelope,
    type: z.literal("control"),
    action: controlActionSchema,
    observation: observationSchema,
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
  z.strictObject({ ...envelope, type: z.literal("status") }),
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
export const localResults = {
  observe: z.strictObject({}),
  control: change,
  sessions: z.strictObject({
    sessions: z.array(sessionViewSchema).max(MAX_LISTED_SESSIONS),
  }),
  track: change,
  untrack: change,
  status: z.strictObject({
    startedAt: time,
    sessions: z.int().nonnegative(),
    tracked: z.int().nonnegative(),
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
