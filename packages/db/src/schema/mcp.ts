import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  foreignKey,
  index,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { pendingInputs } from "./approvals.ts";
import { devices } from "./devices.ts";
import { mcpClientKindEnum, sessionMessageStatusEnum } from "./enums.ts";
import { sessions } from "./sessions.ts";
import { users } from "./users.ts";

const time = (name: string) =>
  timestamp(name, { withTimezone: true, mode: "date" });

/** An agent that a person connected. Its OAuth client belongs to it alone. */
export const mcpConnections = pgTable(
  "mcp_connections",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    clientKind: mcpClientKindEnum("client_kind").notNull(),
    oauthClientId: text("oauth_client_id").notNull(),
    /** Clerk's ID of the same client, needed to delete it. */
    oauthApplicationId: text("oauth_application_id").notNull(),
    scopes: text("scopes").array().notNull(),
    /** Every machine of the owner, now and later. */
    allDevices: boolean("all_devices").notNull().default(false),
    createdAt: time("created_at").notNull().defaultNow(),
    expiresAt: time("expires_at").notNull(),
    lastUsedAt: time("last_used_at"),
    revokedAt: time("revoked_at"),
  },
  (table) => [
    unique("mcp_connections_oauth_client_unique").on(table.oauthClientId),
    unique("mcp_connections_id_user_unique").on(table.id, table.userId),
    index("mcp_connections_user_created_idx").on(table.userId, table.createdAt),
    check(
      "mcp_connections_name_nonblank",
      sql`length(trim(${table.name})) > 0 AND length(${table.name}) <= 80`,
    ),
    check(
      "mcp_connections_expires_after_created",
      sql`${table.expiresAt} > ${table.createdAt}`,
    ),
  ],
);

/** What a connection may see: one machine, or one run on it. */
export const mcpAssignments = pgTable(
  "mcp_assignments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    connectionId: uuid("connection_id").notNull(),
    userId: uuid("user_id").notNull(),
    deviceId: uuid("device_id").notNull(),
    /** Null for the whole machine. */
    sessionId: uuid("session_id").references(() => sessions.id, {
      onDelete: "restrict",
    }),
    /** For a machine: also runs that start after `created_at`. */
    futureRuns: boolean("future_runs").notNull().default(false),
    createdAt: time("created_at").notNull().defaultNow(),
    removedAt: time("removed_at"),
  },
  (table) => [
    // Both keys carry the owner, so accounts cannot mix.
    foreignKey({
      name: "mcp_assignments_connection_owner_fk",
      columns: [table.connectionId, table.userId],
      foreignColumns: [mcpConnections.id, mcpConnections.userId],
    }),
    foreignKey({
      name: "mcp_assignments_device_owner_fk",
      columns: [table.deviceId, table.userId],
      foreignColumns: [devices.id, devices.userId],
    }),
    uniqueIndex("mcp_assignments_active_device_idx")
      .on(table.connectionId, table.deviceId)
      .where(sql`${table.sessionId} IS NULL AND ${table.removedAt} IS NULL`),
    uniqueIndex("mcp_assignments_active_session_idx")
      .on(table.connectionId, table.sessionId)
      .where(
        sql`${table.sessionId} IS NOT NULL AND ${table.removedAt} IS NULL`,
      ),
    check(
      "mcp_assignments_future_runs_of_device",
      sql`NOT ${table.futureRuns} OR ${table.sessionId} IS NULL`,
    ),
  ],
);

/** A person lets one run receive messages. Never carried to another run. */
export const sessionMessageConsents = pgTable("session_message_consents", {
  sessionId: uuid("session_id")
    .primaryKey()
    .references(() => sessions.id, { onDelete: "restrict" }),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "restrict" }),
  enabledAt: time("enabled_at").notNull().defaultNow(),
  disabledAt: time("disabled_at"),
});

/** The mailbox of a run. `retrieved` says that it was read out, no more. */
export const sessionMessages = pgTable(
  "session_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    connectionId: uuid("connection_id").notNull(),
    userId: uuid("user_id").notNull(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "restrict" }),
    idempotencyKey: text("idempotency_key").notNull(),
    body: text("body").notNull(),
    /** Of the target and the body, to tell a repetition from a conflict. */
    bodyDigest: text("body_digest").notNull(),
    status: sessionMessageStatusEnum("status").notNull().default("queued"),
    createdAt: time("created_at").notNull().defaultNow(),
    expiresAt: time("expires_at").notNull(),
    retrievedAt: time("retrieved_at"),
    cancelledAt: time("cancelled_at"),
  },
  (table) => [
    foreignKey({
      name: "session_messages_connection_owner_fk",
      columns: [table.connectionId, table.userId],
      foreignColumns: [mcpConnections.id, mcpConnections.userId],
    }),
    unique("session_messages_idempotency_unique").on(
      table.connectionId,
      table.idempotencyKey,
    ),
    index("session_messages_session_status_idx").on(
      table.sessionId,
      table.status,
      table.createdAt,
    ),
    index("session_messages_status_expires_idx").on(
      table.status,
      table.expiresAt,
    ),
    check(
      "session_messages_body_bounded",
      sql`length(${table.body}) BETWEEN 1 AND 8000`,
    ),
    check(
      "session_messages_key_bounded",
      sql`length(${table.idempotencyKey}) BETWEEN 1 AND 100`,
    ),
    check(
      "session_messages_expires_after_created",
      sql`${table.expiresAt} > ${table.createdAt}`,
    ),
    check(
      "session_messages_retrieved_has_time",
      sql`(${table.status} = 'retrieved') = (${table.retrievedAt} IS NOT NULL)`,
    ),
    check(
      "session_messages_cancelled_has_time",
      sql`(${table.status} = 'cancelled') = (${table.cancelledAt} IS NOT NULL)`,
    ),
  ],
);

/** Append-only. Holds neither message text nor tokens. */
export const mcpAudit = pgTable(
  "mcp_audit",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    connectionId: uuid("connection_id").notNull(),
    userId: uuid("user_id").notNull(),
    action: text("action").notNull(),
    outcome: text("outcome").notNull(),
    sessionId: uuid("session_id").references(() => sessions.id, {
      onDelete: "restrict",
    }),
    pendingInputId: uuid("pending_input_id").references(
      () => pendingInputs.id,
      { onDelete: "restrict" },
    ),
    messageId: uuid("message_id").references(() => sessionMessages.id, {
      onDelete: "restrict",
    }),
    /** The HTTP request, for finding its log records. */
    requestId: uuid("request_id"),
    createdAt: time("created_at").notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "mcp_audit_connection_owner_fk",
      columns: [table.connectionId, table.userId],
      foreignColumns: [mcpConnections.id, mcpConnections.userId],
    }),
    index("mcp_audit_user_created_idx").on(table.userId, table.createdAt),
    uniqueIndex("mcp_audit_one_escalation_idx")
      .on(table.connectionId, table.pendingInputId)
      .where(
        sql`${table.action} = 'escalate' AND ${table.outcome} = 'recorded'`,
      ),
    check(
      "mcp_audit_words",
      sql`${table.action} ~ '^[a-z_]{1,32}$' AND ${table.outcome} ~ '^[a-z_]{1,32}$'`,
    ),
  ],
);
