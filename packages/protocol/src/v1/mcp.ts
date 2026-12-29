import { z } from "zod";
import { machineSchema, sessionSummarySchema } from "./dashboard.ts";

/**
 * Agents that a person connects over MCP, and the messages they leave for
 * sessions. See docs/mcp/README.md.
 */
export const AGENTS_PATH = "/agents";
/** Where Claude Code waits for a sign-in. Codex chooses a free port itself. */
export const MCP_CALLBACK_PORT = 8765;
export const MAX_CONNECTIONS = 20;
export const MAX_ASSIGNMENTS = 100;
export const MAX_SESSION_MESSAGE = 4_000;
/** Messages that wait in one session's mailbox. */
export const MAX_QUEUED_MESSAGES = 20;
/** In one answer, which must fit into what a machine reads at once. */
export const MAX_RECEIVED_MESSAGES = 5;

/** What each scope lets a connection do. The OAuth scopes have these names. */
export const mcpScopes = {
  "matka:connection:read": "See its own connection",
  "matka:devices:read": "See assigned machines",
  "matka:sessions:read": "See assigned sessions and their progress",
  "matka:events:read": "See the events of assigned sessions",
  "matka:logs:read": "Read what assigned sessions printed, if you keep it",
  "matka:inputs:read": "See what assigned sessions ask",
  "matka:agents:read": "See which agents it could start, and what became of it",
  "matka:messages:read": "Read messages in assigned sessions' mailboxes",
  "matka:messages:write": "Leave messages for sessions that accept them",
  "matka:inputs:reply": "Answer agents' questions with text",
  "matka:prompts:send": "Send messages to sessions that take them any time",
  "matka:commands:run": "Run an agent's own commands, such as /compact",
  "matka:agents:start": "Start and resume agents on machines that allow it",
  "matka:agents:stop": "Stop agents that it started itself",
  "matka:inputs:approve": "Approve permission requests",
  "matka:inputs:deny": "Deny permission requests",
  "matka:inputs:escalate": "Ask you to decide a request",
} as const;
export type McpScope = keyof typeof mcpScopes;
export const mcpScopeList = Object.keys(mcpScopes).filter(
  (key): key is McpScope => key in mcpScopes,
);
export const mcpScopeSchema = z.literal(mcpScopeList);
export const readScopes: readonly McpScope[] = [
  "matka:connection:read",
  "matka:devices:read",
  "matka:sessions:read",
  "matka:events:read",
  "matka:inputs:read",
];

const time = z.iso.datetime();
const cursor = z
  .string()
  .regex(/^[A-Za-z0-9_-]{1,200}$/u)
  .optional();
const limit = z.int().min(1).max(100).default(25);

export const mcpClientKindSchema = z.enum(["claude_code", "codex", "other"]);
export type McpClientKind = z.infer<typeof mcpClientKindSchema>;

const nameSchema = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[^\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]+$/u);
const scopesSchema = z
  .array(mcpScopeSchema)
  .min(1)
  .max(mcpScopeList.length)
  .refine((list) => new Set(list).size === list.length)
  // Every connection may find out what it is.
  .refine((list) => list.includes("matka:connection:read"));

/** Everything a connection may see. Replaces what was assigned before. */
export const mcpAccessSchema = z.strictObject({
  /** Every machine and session, now and later. */
  allDevices: z.boolean(),
  devices: z
    .array(z.strictObject({ deviceId: z.uuid(), futureRuns: z.boolean() }))
    .max(MAX_ASSIGNMENTS),
  sessionIds: z.array(z.uuid()).max(MAX_ASSIGNMENTS),
});
export type McpAccess = z.infer<typeof mcpAccessSchema>;

export const createConnectionInputSchema = z.strictObject({
  name: nameSchema,
  clientKind: mcpClientKindSchema,
  scopes: scopesSchema,
  access: mcpAccessSchema,
  expiresInDays: z.int().min(1).max(365).default(90),
});
export type CreateConnectionInput = z.infer<typeof createConnectionInputSchema>;
export const connectionInputSchema = z.strictObject({ connectionId: z.uuid() });
export const updateConnectionInputSchema = z.strictObject({
  connectionId: z.uuid(),
  scopes: scopesSchema,
  access: mcpAccessSchema,
});
export type UpdateConnectionInput = z.infer<typeof updateConnectionInputSchema>;

export const connectionViewSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  clientKind: mcpClientKindSchema,
  /** Public. It identifies the client and proves nothing. */
  oauthClientId: z.string(),
  scopes: z.array(mcpScopeSchema),
  state: z.enum(["active", "expired", "revoked"]),
  access: mcpAccessSchema,
  createdAt: time,
  expiresAt: time,
  lastUsedAt: time.nullable(),
  revokedAt: time.nullable(),
});
export type ConnectionView = z.infer<typeof connectionViewSchema>;
export const connectionListSchema = z.object({
  /** Null when this server offers no MCP. */
  resource: z.url().nullable(),
  items: z.array(connectionViewSchema),
});
export const revokeConnectionOutputSchema = z.object({
  status: z.literal("revoked"),
  /** Matka refuses the connection either way. */
  provider: z.enum(["removed", "unconfirmed"]),
});

// Messages

/** Text for an agent. Matka's own commands need the session's terminal. */
export const messageTextSchema = z
  .string()
  .max(MAX_SESSION_MESSAGE)
  .regex(/^(?:[\n\t]|[^\p{Cc}\p{Cs}])+$/u)
  // These reorder what a person sees.
  .regex(/^[^\u202A-\u202E\u2066-\u2069]+$/u)
  .refine((text) => text.trim() !== "")
  .refine((text) => !/^\s*[$/]matka\b/iu.test(text));
export const messageStatusSchema = z.enum([
  /** Stored. Nobody has read it. */
  "queued",
  /** Read out for the session. Says nothing about what the agent did. */
  "retrieved",
  "expired",
  "cancelled",
]);
export const messageViewSchema = z.object({
  id: z.uuid(),
  sessionId: z.uuid(),
  /** The connection's name. Not proof of which agent session wrote it. */
  from: z.object({ connectionId: z.uuid(), name: z.string() }),
  text: z.string(),
  status: messageStatusSchema,
  createdAt: time,
  expiresAt: time,
  retrievedAt: time.nullable(),
});
export type MessageView = z.infer<typeof messageViewSchema>;
export const messagePageSchema = z.object({
  items: z.array(messageViewSchema),
  nextCursor: z.string().nullable(),
});
export const messageListInputSchema = z.strictObject({
  sessionId: z.uuid(),
  cursor,
  limit,
});
export const sendMessageInputSchema = z.strictObject({
  sessionId: z.uuid(),
  text: messageTextSchema,
  /** Repeating a call with the same key never sends twice. */
  idempotencyKey: z.string().regex(/^[\w.:-]{1,100}$/u),
  ttlSeconds: z
    .int()
    .min(60)
    .max(7 * 86_400)
    .default(86_400),
});
export type SendMessageInput = z.output<typeof sendMessageInputSchema>;
export const sendMessageOutputSchema = z.object({
  status: z.enum(["stored", "repeated"]),
  message: messageViewSchema,
});

export const messageConsentInputSchema = z.strictObject({
  sessionId: z.uuid(),
  enabled: z.boolean(),
});
export const messageConsentSchema = z.object({
  sessionId: z.uuid(),
  enabled: z.boolean(),
});

export const receiveRequestSchema = z.strictObject({
  v: z.literal(1),
  runId: z.uuid(),
});
export type ReceiveRequest = z.infer<typeof receiveRequestSchema>;
export type ReceivedMessages = z.infer<typeof receivedMessagesSchema>;
export const receivedMessagesSchema = z.object({
  messages: z.array(messageViewSchema).max(MAX_RECEIVED_MESSAGES),
  /** Ask again to get the rest. */
  more: z.boolean(),
});

// Audit

export const mcpAuditEntrySchema = z.object({
  id: z.uuid(),
  at: time,
  connection: z.object({ id: z.uuid(), name: z.string() }),
  action: z.string(),
  outcome: z.string(),
  sessionId: z.uuid().nullable(),
  interventionId: z.uuid().nullable(),
  messageId: z.uuid().nullable(),
});
export type McpAuditEntry = z.infer<typeof mcpAuditEntrySchema>;
export const mcpAuditPageSchema = z.object({
  items: z.array(mcpAuditEntrySchema),
  nextCursor: z.string().nullable(),
});

// Read by MCP clients only

export const mcpDeviceSchema = machineSchema.extend({
  os: z.string(),
  lastSeenAt: time.nullable(),
  /** Its daemon has a connection now. Says nothing about its agents. */
  connected: z.boolean(),
});
export type McpDevice = z.infer<typeof mcpDeviceSchema>;
export const sessionProgressSchema = z.object({
  session: sessionSummarySchema,
  /** Counts of what the machine reported. Not a judgement of the work. */
  events: z.record(z.string(), z.int().nonnegative()),
  tools: z.array(
    z.object({
      category: z.string(),
      started: z.int().nonnegative(),
      finished: z.int().nonnegative(),
      /** Null when this agent does not report failures. */
      failed: z.int().nonnegative().nullable(),
    }),
  ),
  acceptsMessages: z.boolean(),
  /** What this agent can take from outside, when its owner allows it. */
  capabilities: z.object({
    permission: z.boolean(),
    question: z.boolean(),
    idleMessage: z.boolean(),
    /** While it works too. See `promptInputId` of the session. */
    prompt: z.boolean(),
  }),
  /** Matka stores no conversation text yet. */
  transcript: z.literal("not_available"),
});
export type SessionProgress = z.infer<typeof sessionProgressSchema>;
