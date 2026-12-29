import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { devices } from "./devices.ts";
import { agentEnum } from "./enums.ts";
import { mcpConnections } from "./mcp.ts";
import { sessions } from "./sessions.ts";
import type { DeviceCommandRequest } from "./types.ts";

const time = (name: string) =>
  timestamp(name, { withTimezone: true, mode: "date" });

/**
 * Requests to start, resume or stop an agent on a machine, and what became of
 * them. Words are text with checks, so this table can be dropped on its own.
 */
export const deviceCommands = pgTable(
  "device_commands",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull(),
    deviceId: uuid("device_id").notNull(),
    /** Set when a connected agent asked, not the person. */
    connectionId: uuid("connection_id"),
    kind: text("kind").$type<"start" | "resume" | "stop">().notNull(),
    agent: agentEnum("agent").notNull(),
    idempotencyKey: uuid("idempotency_key").notNull(),
    /** Of everything asked for, to tell a repetition from a conflict. */
    requestDigest: text("request_digest").notNull(),
    /** Null once the machine has it or never will. It can hold a message. */
    request: jsonb("request").$type<DeviceCommandRequest>(),
    /** The name of the folder at that time. */
    project: text("project"),
    /** For a stop: the request whose agent is to be stopped. */
    targetId: uuid("target_id"),
    state: text("state").notNull().default("requested"),
    reason: text("reason"),
    promptState: text("prompt_state").notNull().default("none"),
    /** The run of the session that the agent's own hook named. */
    sessionId: uuid("session_id").references(() => sessions.id, {
      onDelete: "restrict",
    }),
    deliveryAttempts: integer("delivery_attempts").notNull().default(0),
    createdAt: time("created_at").notNull().defaultNow(),
    expiresAt: time("expires_at").notNull(),
    receivedAt: time("received_at"),
    updatedAt: time("updated_at").notNull().defaultNow(),
    finishedAt: time("finished_at"),
  },
  (table) => [
    // Both keys carry the owner, so accounts cannot mix.
    foreignKey({
      name: "device_commands_device_owner_fk",
      columns: [table.deviceId, table.userId],
      foreignColumns: [devices.id, devices.userId],
    }),
    foreignKey({
      name: "device_commands_connection_owner_fk",
      columns: [table.connectionId, table.userId],
      foreignColumns: [mcpConnections.id, mcpConnections.userId],
    }),
    foreignKey({
      name: "device_commands_target_fk",
      columns: [table.targetId],
      foreignColumns: [table.id],
    }),
    unique("device_commands_idempotency_unique").on(
      table.userId,
      table.deviceId,
      table.idempotencyKey,
    ),
    index("device_commands_user_created_idx").on(table.userId, table.createdAt),
    index("device_commands_device_state_idx").on(table.deviceId, table.state),
    index("device_commands_state_expires_idx").on(table.state, table.expiresAt),
    index("device_commands_session_idx").on(table.sessionId),
    check(
      "device_commands_words",
      sql`${table.kind} IN ('start', 'resume', 'stop')
        AND ${table.state} IN ('requested', 'received', 'starting', 'unconfirmed', 'running', 'stopped', 'refused', 'failed', 'expired', 'cancelled', 'uncertain')
        AND ${table.promptState} IN ('none', 'waiting', 'applied', 'unknown')
        AND (${table.reason} IS NULL OR ${table.reason} ~ '^[a-z_]{1,32}$')`,
    ),
    check(
      "device_commands_expires_after_created",
      sql`${table.expiresAt} > ${table.createdAt}`,
    ),
    check(
      "device_commands_delivery_attempts_nonnegative",
      sql`${table.deliveryAttempts} >= 0`,
    ),
    check(
      "device_commands_request_until_received",
      sql`(${table.state} = 'requested') = (${table.request} IS NOT NULL)`,
    ),
    check(
      "device_commands_finished_has_time",
      sql`(${table.state} IN ('requested', 'received', 'starting', 'unconfirmed')) = (${table.finishedAt} IS NULL)`,
    ),
    check(
      "device_commands_stop_has_target",
      sql`(${table.kind} = 'stop') = (${table.targetId} IS NOT NULL)`,
    ),
    check(
      "device_commands_running_has_session",
      sql`${table.state} <> 'running' OR ${table.sessionId} IS NOT NULL`,
    ),
  ],
);
