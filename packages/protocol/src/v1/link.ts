import { z } from "zod";
import { batchReplySchema, batchRequestSchema } from "./batch.ts";
import { decideInputSchema } from "./dashboard.ts";
import {
  continueRunRequestSchema,
  continueRunResponseSchema,
  endRunRequestSchema,
  endRunResponseSchema,
} from "./ingestion.ts";
import {
  interventionDecisionSchema,
  MAX_OPEN_INTERVENTIONS,
  MAX_OPEN_PROMPTS,
  registerRequestSchema,
  registerResponseSchema,
  remoteRequestSchema,
  remoteResponseSchema,
  reportRequestSchema,
  reportResponseSchema,
} from "./intervention.ts";
import {
  launchCommandSchema,
  launchOfferRequestSchema,
  launchOfferResponseSchema,
  launchReportResponseSchema,
  launchReportSchema,
} from "./launch.ts";
import { mcpScopeSchema } from "./mcp.ts";

/**
 * The one connection of a paired machine. It opens when the daemon starts and
 * stays open until the daemon stops or loses its access. Everything the daemon
 * exchanges with the server uses it. See docs/device-connection.md.
 */
export const LINK_VERSION = 2;
/** Offered as the WebSocket subprotocol. Older machines offer none. */
export const LINK_PROTOCOL = "matka.v2";
/** A batch of 256 KiB, escaped as text inside of JSON, and some space. */
export const MAX_LINK_BYTES = 768 * 1024;

export const heartbeat = {
  /** The server asks this often whether the machine is still there. */
  pingMs: 30_000,
  pongMs: 10_000,
  /** The machine gives up on a server that said nothing for this long. */
  silenceMs: 45_000,
} as const;

/** Which version of the CLI connects. Absent in versions before 0.2.0. */
export const VERSION_HEADER = "matka-cli-version";
export const cliVersionSchema = z
  .string()
  .max(32)
  .regex(/^\d+\.\d+\.\d+(?:-[\w.]+)?$/u);

const v = z.literal(LINK_VERSION);

/** What a machine asks for and waits for. Each is answered after its commit. */
export const linkCalls = {
  consent: { body: remoteRequestSchema, result: remoteResponseSchema },
  register: { body: registerRequestSchema, result: registerResponseSchema },
  /** What became of a command: received, applied, refused or unknown. */
  report: { body: reportRequestSchema, result: reportResponseSchema },
  end_run: { body: endRunRequestSchema, result: endRunResponseSchema },
  continue_run: {
    body: continueRunRequestSchema,
    result: continueRunResponseSchema,
  },
  /** What may be started here. Only for a server that said it wants to know. */
  offer: { body: launchOfferRequestSchema, result: launchOfferResponseSchema },
  /** What became of a request to start, resume or stop an agent. */
  launched: { body: launchReportSchema, result: launchReportResponseSchema },
} as const;
export type LinkCall = keyof typeof linkCalls;
export type LinkBody<T extends LinkCall> = z.infer<
  (typeof linkCalls)[T]["body"]
>;
export type LinkResult<T extends LinkCall> = z.infer<
  (typeof linkCalls)[T]["result"]
>;
const requestId = z.int().positive();
const call = <N extends string, B extends z.ZodType>(name: N, body: B) =>
  z.strictObject({
    v,
    type: z.literal("request"),
    /** Unique within this connection. */
    n: requestId,
    call: z.literal(name),
    body,
  });
export const linkRequestSchema = z.discriminatedUnion("call", [
  call("consent", linkCalls.consent.body),
  call("register", linkCalls.register.body),
  call("report", linkCalls.report.body),
  call("end_run", linkCalls.end_run.body),
  call("continue_run", linkCalls.continue_run.body),
  call("offer", linkCalls.offer.body),
  call("launched", linkCalls.launched.body),
]);
export type LinkRequest = z.infer<typeof linkRequestSchema>;

/** Sent once after `ready`. Commands that wait for this machine follow. */
export const linkSyncSchema = z.strictObject({
  v,
  type: z.literal("sync"),
  /** Questions that still wait here. The server says which are closed. */
  open: z.array(z.uuid()).max(MAX_OPEN_INTERVENTIONS + MAX_OPEN_PROMPTS),
});
export type LinkSync = z.infer<typeof linkSyncSchema>;
/** From the machine. Who it is comes from the connection, never from here. */
export const machineFrameSchema = z.union([
  z.discriminatedUnion("type", [linkSyncSchema, ...batchRequestSchema.options]),
  linkRequestSchema,
]);
export type MachineFrame = z.infer<typeof machineFrameSchema>;

/** Never a key press, a path or a shell command. */
export const commandPayloadSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("answer"),
    decision: interventionDecisionSchema,
  }),
]);
export type CommandPayload = z.infer<typeof commandPayloadSchema>;
/** Something a person or their agent decided, committed before it is sent. */
export const commandSchema = z.object({
  /** Stays the same in every attempt, so it is applied once at most. */
  commandId: z.uuid(),
  /** Of this attempt. */
  deliveryId: z.uuid(),
  deviceId: z.uuid(),
  /** The shared run. It stays the same when the session is resumed. */
  runId: z.uuid(),
  issuedAt: z.iso.datetime(),
  expiresAt: z.iso.datetime(),
  payload: commandPayloadSchema,
});
export type Command = z.infer<typeof commandSchema>;

export const linkErrorSchema = z.enum([
  ...["invalid", "rate_limited", "unavailable"],
] as const);
export const linkFrameSchema = z.union([
  z.discriminatedUnion("type", [
    z.object({
      v,
      type: z.literal("ready"),
      /** Of this connection. Frames of any older one count for nothing. */
      generation: z.uuid(),
      deviceId: z.uuid(),
      /** An older server would close the connection at an `offer`. */
      launches: z.literal(true).optional(),
      /** An older server would refuse a place that also takes commands. */
      commands: z.literal(true).optional(),
      /** An older server would refuse to know which subagent it was. */
      subagents: z.literal(true).optional(),
    }),
    z.object({
      v,
      type: z.literal("command"),
      generation: z.uuid(),
      command: commandSchema,
    }),
    /** Only for a machine that offered it. */
    z.object({
      v,
      type: z.literal("launch"),
      generation: z.uuid(),
      command: launchCommandSchema,
    }),
    /** Nobody can answer this question any more. */
    z.object({
      v,
      type: z.literal("closed"),
      id: z.uuid(),
      status: z.enum(["expired", "cancelled", "unknown"]),
    }),
    z.object({
      v,
      type: z.literal("result"),
      n: requestId,
      /** Checked again by the caller, who knows what it asked for. */
      result: z.unknown(),
    }),
    z.object({
      v,
      type: z.literal("error"),
      n: requestId,
      error: linkErrorSchema,
      retryAfterMs: z.int().min(0).max(3_600_000).optional(),
    }),
  ]),
  batchReplySchema,
]);
export type LinkFrame = z.infer<typeof linkFrameSchema>;
export type LinkClosed = Extract<LinkFrame, { type: "closed" }>;

/** For either side of the queue. IDs only, because PostgreSQL has the rest. */
export const COMMAND_OUTBOX_CHANNEL = "matka_commands";
export const COMMAND_DISPATCH_CHANNEL = "matka_dispatch";
export const commandNoticeSchema = z.strictObject({
  deviceId: z.uuid(),
  commandId: z.uuid(),
  /** Absent for answers to questions. */
  kind: z.literal("launch").optional(),
});
export type CommandNotice = z.infer<typeof commandNoticeSchema>;
export const readCommandNotice = (
  payload: string,
): CommandNotice | undefined => {
  try {
    return commandNoticeSchema.safeParse(JSON.parse(payload)).data;
  } catch {
    return undefined;
  }
};

/** Who asked, as the server verified it. Checked again when it is stored. */
const actorSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("human"), userId: z.uuid() }),
  z.strictObject({
    kind: z.literal("connection"),
    connectionId: z.uuid(),
    userId: z.uuid(),
    name: z.string().max(200),
    scopes: z.array(mcpScopeSchema),
    expiresAt: z.iso.datetime(),
  }),
]);
/** Waits in Redis until a worker commits it. Until then nothing is promised. */
export const commandSubmissionSchema = z.strictObject({
  v: z.literal(1),
  /** Chosen by whoever asks. Repeating it changes nothing. */
  id: z.uuid(),
  actor: actorSchema,
  request: z.discriminatedUnion("type", [
    z.strictObject({ type: z.literal("answer"), input: decideInputSchema }),
  ]),
});
export type CommandSubmission = z.infer<typeof commandSubmissionSchema>;
export const commandRefusalSchema = z.enum([
  ...["invalid", "not_found", "not_allowed", "conflict", "closed"],
] as const);
export type CommandRefusal = z.infer<typeof commandRefusalSchema>;
