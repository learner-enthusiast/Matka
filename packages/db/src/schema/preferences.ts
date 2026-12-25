import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./users.ts";

export const notificationPreferences = pgTable("notification_preferences", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),
  permissionRequests: boolean("permission_requests").notNull().default(true),
  turnCompleted: boolean("turn_completed").notNull().default(true),
  sessionErrors: boolean("session_errors").notNull().default(true),
  deviceDisconnected: boolean("device_disconnected").notNull().default(true),
  pushEnabled: boolean("push_enabled").notNull().default(false),
  desktopEnabled: boolean("desktop_enabled").notNull().default(false),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
    .notNull()
    .defaultNow(),
});

export const userPreferences = pgTable(
  "user_preferences",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: "cascade" }),
    timezone: text("timezone").notNull().default("UTC"),
    logRetentionDays: integer("log_retention_days").notNull().default(30),
    transcriptCollectionEnabled: boolean("transcript_collection_enabled")
      .notNull()
      .default(false),
    defaultRemoteControlEnabled: boolean("default_remote_control_enabled")
      .notNull()
      .default(false),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "user_preferences_retention_range",
      sql`${table.logRetentionDays} BETWEEN 1 AND 365`,
    ),
    check(
      "user_preferences_timezone_nonblank",
      sql`length(trim(${table.timezone})) > 0`,
    ),
  ],
);
