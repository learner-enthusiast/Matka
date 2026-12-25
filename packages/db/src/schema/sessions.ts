import { sql } from "drizzle-orm";
import {
  bigint,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { agentEnum, sessionStatusEnum } from "./enums.ts";
import type { EventPayload } from "./types.ts";
import { devices } from "./devices.ts";

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey(),
    deviceId: uuid("device_id")
      .notNull()
      .references(() => devices.id, { onDelete: "restrict" }),
    agentSessionId: text("agent_session_id").notNull(),
    agent: agentEnum("agent").notNull(),
    projectPath: text("project_path"),
    title: text("title"),
    model: text("model"),
    status: sessionStatusEnum("status").notNull(),
    startedAt: timestamp("started_at", {
      withTimezone: true,
      mode: "date",
    }).notNull(),
    lastEventAt: timestamp("last_event_at", {
      withTimezone: true,
      mode: "date",
    }).notNull(),
    endedAt: timestamp("ended_at", { withTimezone: true, mode: "date" }),
    trackingEndedAt: timestamp("tracking_ended_at", {
      withTimezone: true,
      mode: "date",
    }),
    endReason: text("end_reason"),
  },
  (table) => [
    index("sessions_device_last_event_idx").on(
      table.deviceId,
      table.lastEventAt,
    ),
    index("sessions_device_agent_native_idx").on(
      table.deviceId,
      table.agent,
      table.agentSessionId,
    ),
    index("sessions_device_status_idx").on(table.deviceId, table.status),
    check(
      "sessions_agent_session_id_nonblank",
      sql`length(trim(${table.agentSessionId})) > 0`,
    ),
  ],
);

export const events = pgTable(
  "events",
  {
    id: uuid("id").primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "restrict" }),
    seq: bigint("seq", { mode: "bigint" }).notNull(),
    type: text("type").notNull(),
    schemaVersion: integer("schema_version").notNull().default(1),
    payload: jsonb("payload").$type<EventPayload>().notNull(),
    occurredAt: timestamp("occurred_at", {
      withTimezone: true,
      mode: "date",
    }).notNull(),
    receivedAt: timestamp("received_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("events_session_seq_unique").on(table.sessionId, table.seq),
    unique("events_session_id_unique").on(table.sessionId, table.id),
    index("events_received_at_idx").on(table.receivedAt),
    check("events_seq_positive", sql`${table.seq} > 0`),
    check("events_schema_version_positive", sql`${table.schemaVersion} > 0`),
    check(
      "events_type_nonblank",
      sql`length(trim(${table.type})) > 0 AND length(${table.type}) <= 128`,
    ),
  ],
);
