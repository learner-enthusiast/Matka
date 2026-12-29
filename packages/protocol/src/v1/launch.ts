import { z } from "zod";
import { machineSchema } from "./dashboard.ts";
import { agentSessionIdSchema, sessionAgentSchema } from "./local.ts";
import { messageTextSchema } from "./mcp.ts";

/**
 * Starting, resuming and stopping agents on a machine from elsewhere. A request
 * is data: it has no place for a path, an argument, a variable or a program.
 * See docs/remote-launch.md.
 */
export const LAUNCH_VERSION = 1;
/** A machine that is not there by then never hears of it. */
export const LAUNCH_TTL_SECONDS = 60;
export const MAX_LAUNCH_PROJECTS = 50;
/** Agents that run on one machine because of such requests. */
export const MAX_LAUNCHED = 8;
/** Earlier conversations that a machine lists for each of its agents. */
export const MAX_KEPT = 20;
/** Requests of one machine whose end is not known yet. */
export const MAX_OPEN_LAUNCHES = 5;
/** It becomes an argument of the agent, and those are limited in bytes. */
const MAX_PROMPT_BYTES = 8_000;

const v = z.literal(LAUNCH_VERSION);
const time = z.iso.datetime();

/**
 * The first message. Agents read a leading sign as a command of their own, for
 * a shell or for another computer, so such text is refused, not changed.
 */
export const launchPromptSchema = messageTextSchema
  .refine((text) => !/^\s*[/!&]/u.test(text))
  .refine((text) => new TextEncoder().encode(text).length <= MAX_PROMPT_BYTES);

/** Never one that asks less often than the agent's own default. */
export const launchModeSchema = z.enum(["plan"]);
export type LaunchMode = z.infer<typeof launchModeSchema>;

/**
 * The agent's own name of a model. It begins with a letter or digit, so it can
 * never be read as an option. Cursor and Claude Code take settings in brackets.
 * Whether the model exists is known only to the agent.
 */
export const launchModelSchema = z
  .string()
  .regex(/^[a-z\d][\w.:/@-]{0,99}(?:\[[\w.,=-]{1,80}\])?$/iu);

/**
 * How hard the model thinks, in the agent's own word for it, such as `high`.
 * The levels differ between agents and models, so they are not listed here.
 */
export const launchEffortSchema = z.string().regex(/^[a-z]{2,16}$/u);
const levels = z.array(launchEffortSchema).max(12);

export const MAX_MODELS = 100;
export const launchModelsSchema = z.strictObject({
  /**
   * `account`: what the agent offers with the sign-in that it has there, so
   * what its plan includes. `version`: what the program knows, of which a plan
   * may include less.
   */
  source: z.enum(["account", "version"]),
  items: z
    .array(
      z.strictObject({
        id: launchModelSchema,
        name: z.string().min(1).max(80),
        /** Those that this model takes. Absent when the agent does not say. */
        efforts: levels.optional(),
        /** This agent offers the model only together with a level. */
        needsEffort: z.literal(true).optional(),
      }),
    )
    .min(1)
    .max(MAX_MODELS),
});
export type LaunchModels = z.infer<typeof launchModelsSchema>;

export const launchAgentSchema = z.strictObject({
  agent: sessionAgentSchema,
  /**
   * Stands for the program, its version and its settings directory without
   * naming them. A request for another one is refused.
   */
  runtime: z.string().regex(/^[a-f0-9]{16}$/u),
  version: z.string().max(40).nullable(),
  state: z.enum([
    "ready",
    /** Not found on the machine. */
    "missing",
    /** Several versions, of which the owner has to choose one. */
    "ambiguous",
    /** Older than what was tested. */
    "unsupported",
    /** Matka's hooks are not installed, so no session could be recognized. */
    "not_set_up",
  ]),
  /** It names its session only with a message, so the request needs one. */
  needsPrompt: z.strictObject({ start: z.boolean(), resume: z.boolean() }),
  modes: z.array(launchModeSchema).max(4),
  /** Null while the agent has not told, or cannot. A name can still be given. */
  models: launchModelsSchema.nullable(),
  /** Those that it takes with any model, as far as is known. */
  efforts: levels,
  /** What is chosen also becomes the usual choice of that person there. */
  savesModel: z.boolean(),
});
export type LaunchAgent = z.infer<typeof launchAgentSchema>;

/**
 * A conversation that an agent keeps on the machine, in an allowed folder. It
 * says nothing of what was talked about, not even its title.
 */
export const keptConversationSchema = z.strictObject({
  agent: sessionAgentSchema,
  agentSessionId: agentSessionIdSchema,
  projectId: z.uuid(),
  /** When the agent last wrote to it. */
  at: time,
});
export type KeptConversation = z.infer<typeof keptConversationSchema>;

/** Null is what the agent is set to there, which Matka does not read. */
export const launchSettingsSchema = z.strictObject({
  model: launchModelSchema.nullable(),
  effort: launchEffortSchema.nullable(),
});
export type LaunchSettings = z.infer<typeof launchSettingsSchema>;

/** What the owner of a machine lets their account start there. */
export const launchOfferSchema = z.strictObject({
  /** Another one after every change of what is allowed. */
  policy: z.uuid(),
  agents: z.array(launchAgentSchema).max(16),
  /** The path stays on the machine. */
  projects: z
    .array(z.strictObject({ id: z.uuid(), name: z.string().min(1).max(80) }))
    .max(MAX_LAUNCH_PROJECTS),
  /** Questions of these sessions can be answered from elsewhere. */
  answers: z.boolean(),
  /**
   * The newest first. Null when the owner did not agree to list them, and
   * always for connected agents.
   */
  conversations: z
    .array(keptConversationSchema)
    .max(MAX_KEPT * 16)
    .nullable(),
  limit: z.int().min(1).max(MAX_LAUNCHED),
  /** The requests whose agents run right now. */
  running: z.array(z.uuid()).max(MAX_LAUNCHED * 2),
  /** What was chosen for them. Those without a choice are left out. */
  using: z
    .array(launchSettingsSchema.extend({ launchId: z.uuid() }))
    .max(MAX_LAUNCHED * 2),
});
export type LaunchOffer = z.infer<typeof launchOfferSchema>;
export const launchOfferRequestSchema = z.strictObject({
  v,
  /** Null when nothing may be started. */
  offer: launchOfferSchema.nullable(),
});
export type LaunchOfferRequest = z.infer<typeof launchOfferRequestSchema>;
export const launchOfferResponseSchema = z.object({
  status: z.literal("updated"),
});

export const launchReasonSchema = z.enum([
  /** The owner does not allow it, or not any more. */
  "not_allowed",
  "policy_changed",
  "folder_changed",
  "agent_unavailable",
  "agent_changed",
  "not_supported",
  "too_many",
  "expired",
  /** The agent has no such conversation there. */
  "not_found",
  /** The conversation belongs to a folder that is not allowed. */
  "other_folder",
  "already_open",
  /** That run ended, or the session went on in another one. */
  "stale",
  "start_failed",
  /** The agent ended before it named its session. */
  "ended_early",
  "stop_failed",
  "daemon_stopped",
  "access_revoked",
]);
export type LaunchReason = z.infer<typeof launchReasonSchema>;

/** What is known about the first message. */
export const launchPromptStateSchema = z.enum([
  "none",
  "waiting",
  /** The agent's own hook reported a prompt. */
  "applied",
  /** The agent runs, but nothing shows that it got the message. */
  "unknown",
]);
export type LaunchPromptState = z.infer<typeof launchPromptStateSchema>;

// Between the server and the machine

const choices = {
  policy: z.uuid(),
  agent: sessionAgentSchema,
  runtime: launchAgentSchema.shape.runtime,
  mode: launchModeSchema.optional(),
  model: launchModelSchema.optional(),
  effort: launchEffortSchema.optional(),
  prompt: launchPromptSchema.optional(),
};
export const launchCommandSchema = z.object({
  /** Stays the same in every attempt, so it is applied once at most. */
  commandId: z.uuid(),
  deliveryId: z.uuid(),
  deviceId: z.uuid(),
  /** From its arrival, because the clocks of two computers differ. */
  validForMs: z
    .int()
    .positive()
    .max(LAUNCH_TTL_SECONDS * 1_000),
  request: z.discriminatedUnion("type", [
    z.object({ type: z.literal("start"), projectId: z.uuid(), ...choices }),
    z.object({
      type: z.literal("resume"),
      agentSessionId: agentSessionIdSchema,
      /** The run of the dashboard that was chosen, so it goes on in that. */
      runId: z.uuid().optional(),
      /** The request whose agent has this open and is stopped first. */
      replaces: z.uuid().optional(),
      ...choices,
    }),
    z.object({ type: z.literal("stop"), launchId: z.uuid() }),
  ]),
});
export type LaunchCommand = z.infer<typeof launchCommandSchema>;

const report = <T extends string>(outcome: T) => ({
  ...{ v, id: z.uuid() },
  outcome: z.literal(outcome),
});
/** Repeating a report changes nothing. */
export const launchReportSchema = z.discriminatedUnion("outcome", [
  z.strictObject(report("received")),
  z.strictObject(report("starting")),
  z.strictObject(report("unconfirmed")),
  z.strictObject({
    ...report("running"),
    /** The shared run of the session that the agent's own hook named. */
    runId: z.uuid(),
    prompt: launchPromptStateSchema,
  }),
  z.strictObject(report("stopped")),
  z.strictObject({ ...report("refused"), reason: launchReasonSchema }),
  z.strictObject({ ...report("failed"), reason: launchReasonSchema }),
  z.strictObject(report("uncertain")),
]);
export type LaunchReport = z.infer<typeof launchReportSchema>;
export const launchReportResponseSchema = z.object({
  /**
   * A machine acts on a request only after `received` was `recorded`. `closed`
   * means that it was withdrawn or expired before. `unknown_run`: the first
   * events of the session are still on their way.
   */
  status: z.enum(["recorded", "closed", "unknown", "unknown_run"]),
});
export type LaunchReportResponse = z.infer<typeof launchReportResponseSchema>;

// For people and the agents they connected

export const launchKindSchema = z.enum(["start", "resume", "stop"]);
export type LaunchKind = z.infer<typeof launchKindSchema>;
export const launchStateSchema = z.enum([
  ...["requested", "received", "starting", "unconfirmed", "running"],
  ...["stopped", "refused", "failed", "expired", "cancelled", "uncertain"],
] as const);
export type LaunchState = z.infer<typeof launchStateSchema>;

const wanted = {
  policy: z.uuid(),
  runtime: launchAgentSchema.shape.runtime,
  mode: launchModeSchema.optional(),
  /** Without them the agent takes what it is set to there. */
  model: launchModelSchema.optional(),
  effort: launchEffortSchema.optional(),
  prompt: launchPromptSchema.optional(),
};
export const launchInputSchema = z.strictObject({
  deviceId: z.uuid(),
  /** Chosen by whoever asks. Repeating a request with it changes nothing. */
  idempotencyKey: z.uuid(),
  request: z.discriminatedUnion("type", [
    z.strictObject({
      type: z.literal("start"),
      agent: sessionAgentSchema,
      projectId: z.uuid(),
      ...wanted,
    }),
    /** Goes on with a session of the dashboard. */
    z.strictObject({
      type: z.literal("resume"),
      sessionId: z.uuid(),
      /**
       * For one that is still open, as for `/model`: the request that
       * started its agent, which the machine stops first.
       */
      replaces: z.uuid().optional(),
      ...wanted,
    }),
    /** Goes on with a conversation that Matka may never have seen. */
    z.strictObject({
      type: z.literal("resume_native"),
      agent: sessionAgentSchema,
      agentSessionId: agentSessionIdSchema,
      ...wanted,
    }),
    /** Names the request that started what runs now. */
    z.strictObject({ type: z.literal("stop"), launchId: z.uuid() }),
  ]),
});
export type LaunchInput = z.infer<typeof launchInputSchema>;

/** The same for an agent that a person connected, in flat fields. */
const byAgent = { idempotencyKey: z.uuid(), ...wanted };
export const startAgentInputSchema = z.strictObject({
  deviceId: z.uuid(),
  agent: sessionAgentSchema,
  projectId: z.uuid(),
  ...byAgent,
});
export type StartAgentInput = z.infer<typeof startAgentInputSchema>;
export const resumeSessionInputSchema = z.strictObject({
  sessionId: z.uuid(),
  ...byAgent,
});
export type ResumeSessionInput = z.infer<typeof resumeSessionInputSchema>;
export const stopAgentInputSchema = z.strictObject({
  launchId: z.uuid(),
  idempotencyKey: z.uuid(),
});
export type StopAgentInput = z.infer<typeof stopAgentInputSchema>;

export const launchViewSchema = z.object({
  id: z.uuid(),
  kind: launchKindSchema,
  state: launchStateSchema,
  reason: launchReasonSchema.nullable(),
  /** A connected agent asked for it, not the person. */
  byConnection: z.boolean(),
  machine: machineSchema,
  machineConnected: z.boolean(),
  agent: sessionAgentSchema,
  /** The name of the folder when it was asked for. */
  project: z.string().nullable(),
  /** The one to resume or stop, or that the agent's own hook has named. */
  sessionId: z.uuid().nullable(),
  prompt: launchPromptStateSchema,
  createdAt: time,
  expiresAt: time,
  finishedAt: time.nullable(),
});
export type LaunchView = z.infer<typeof launchViewSchema>;
export const launchOutputSchema = z.object({
  status: z.enum(["recorded", "repeated"]),
  launch: launchViewSchema,
});
export type LaunchOutput = z.infer<typeof launchOutputSchema>;
export const launchIdInputSchema = z.strictObject({ id: z.uuid() });
export const launchListInputSchema = z.strictObject({
  cursor: z
    .string()
    .regex(/^[A-Za-z0-9_-]{1,200}$/u)
    .optional(),
  limit: z.int().min(1).max(100).default(25),
  deviceId: z.uuid().optional(),
});
export const launchPageSchema = z.object({
  items: z.array(launchViewSchema),
  nextCursor: z.string().nullable(),
});
/** Connected machines whose owner allows it. */
export const launchTargetsSchema = z.object({
  items: z.array(
    z.object({ machine: machineSchema, offer: launchOfferSchema }),
  ),
});
export type LaunchTarget = z.infer<typeof launchTargetsSchema>["items"][number];
/** What can be done with one session right now. */
export const launchControlsSchema = z.object({
  /** The request to name in order to stop it. */
  stop: z.uuid().nullable(),
  /** Null when its machine or its agent cannot resume it now. */
  resume: launchAgentSchema.extend({ policy: z.uuid() }).nullable(),
  /**
   * The same for one that is open, whose agent would be stopped and started
   * again. Always null for connected agents.
   */
  change: launchAgentSchema
    .extend({ policy: z.uuid(), using: launchSettingsSchema })
    .nullable(),
});
export type LaunchControls = z.infer<typeof launchControlsSchema>;
