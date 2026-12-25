import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import {
  deliveryStatusEnum,
  notificationChannelEnum,
  notificationSeverityEnum,
  notificationTypeEnum,
  pushPlatformEnum,
  pushProviderEnum,
} from "./enums.ts";
import { devices } from "./devices.ts";
import { events } from "./sessions.ts";
import { pendingInputs } from "./approvals.ts";
import { sessions } from "./sessions.ts";
import { users } from "./users.ts";

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    sessionId: uuid("session_id").references(() => sessions.id, {
      onDelete: "restrict",
    }),
    deviceId: uuid("device_id"),
    pendingInputId: uuid("pending_input_id"),
    eventId: uuid("event_id"),
    type: notificationTypeEnum("type").notNull(),
    severity: notificationSeverityEnum("severity").notNull().default("info"),
    title: text("title").notNull(),
    body: text("body").notNull(),
    dedupKey: text("dedup_key").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    readAt: timestamp("read_at", { withTimezone: true, mode: "date" }),
  },
  (table) => [
    unique("notifications_user_dedup_unique").on(table.userId, table.dedupKey),
    index("notifications_user_created_idx").on(table.userId, table.createdAt),
    index("notifications_user_unread_idx").on(table.userId, table.readAt),
    foreignKey({
      name: "notifications_session_pending_fk",
      columns: [table.sessionId, table.pendingInputId],
      foreignColumns: [pendingInputs.sessionId, pendingInputs.id],
    }),
    foreignKey({
      name: "notifications_session_event_fk",
      columns: [table.sessionId, table.eventId],
      foreignColumns: [events.sessionId, events.id],
    }),
    foreignKey({
      name: "notifications_device_owner_fk",
      columns: [table.deviceId, table.userId],
      foreignColumns: [devices.id, devices.userId],
    }),
    check(
      "notifications_related_requires_session",
      sql`(${table.pendingInputId} IS NULL AND ${table.eventId} IS NULL) OR ${table.sessionId} IS NOT NULL`,
    ),
    check(
      "notifications_permission_requires_pending",
      sql`${table.type} NOT IN ('permission_requested', 'question_requested') OR ${table.pendingInputId} IS NOT NULL`,
    ),
    check(
      "notifications_title_body_nonblank",
      sql`length(trim(${table.title})) > 0 AND length(trim(${table.body})) > 0`,
    ),
    check(
      "notifications_dedup_nonblank",
      sql`length(trim(${table.dedupKey})) > 0`,
    ),
  ],
);

export const pushTokens = pgTable(
  "push_tokens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    installationId: uuid("installation_id").notNull(),
    token: text("token").notNull(),
    platform: pushPlatformEnum("platform").notNull(),
    provider: pushProviderEnum("provider").notNull().default("expo"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true, mode: "date" }),
    revokedAt: timestamp("revoked_at", { withTimezone: true, mode: "date" }),
  },
  (table) => [
    unique("push_tokens_provider_token_unique").on(table.provider, table.token),
    uniqueIndex("push_tokens_active_install_idx")
      .on(table.userId, table.installationId, table.provider)
      .where(sql`${table.revokedAt} IS NULL`),
    index("push_tokens_user_revoked_idx").on(table.userId, table.revokedAt),
    check("push_tokens_token_nonblank", sql`length(trim(${table.token})) > 0`),
  ],
);

export const notificationDeliveries = pgTable(
  "notification_deliveries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    notificationId: uuid("notification_id")
      .notNull()
      .references(() => notifications.id, { onDelete: "restrict" }),
    pushTokenId: uuid("push_token_id").references(() => pushTokens.id, {
      onDelete: "restrict",
    }),
    channel: notificationChannelEnum("channel").notNull(),
    status: deliveryStatusEnum("status").notNull().default("pending"),
    providerMessageId: text("provider_message_id"),
    attempts: integer("attempts").notNull().default(0),
    nextRetryAt: timestamp("next_retry_at", {
      withTimezone: true,
      mode: "date",
    }),
    leaseExpiresAt: timestamp("lease_expires_at", {
      withTimezone: true,
      mode: "date",
    }),
    errorCode: text("error_code"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    sentAt: timestamp("sent_at", { withTimezone: true, mode: "date" }),
    failedAt: timestamp("failed_at", { withTimezone: true, mode: "date" }),
  },
  (table) => [
    uniqueIndex("notification_deliveries_push_target_unique")
      .on(table.notificationId, table.pushTokenId, table.channel)
      .where(
        sql`${table.channel} = 'push' AND ${table.pushTokenId} IS NOT NULL`,
      ),
    uniqueIndex("notification_deliveries_desktop_target_unique")
      .on(table.notificationId, table.channel)
      .where(sql`${table.channel} = 'desktop'`),
    index("notification_deliveries_status_retry_idx").on(
      table.status,
      table.nextRetryAt,
    ),
    index("notification_deliveries_processing_lease_idx").on(
      table.status,
      table.leaseExpiresAt,
    ),
    index("notification_deliveries_notification_idx").on(table.notificationId),
    index("notification_deliveries_push_token_idx").on(table.pushTokenId),
    check(
      "notification_deliveries_attempts_nonnegative",
      sql`${table.attempts} >= 0`,
    ),
    check(
      "notification_deliveries_push_requires_token",
      sql`(${table.channel} = 'push' AND ${table.pushTokenId} IS NOT NULL) OR (${table.channel} <> 'push' AND ${table.pushTokenId} IS NULL)`,
    ),
    check(
      "notification_deliveries_processing_requires_lease",
      sql`${table.status} <> 'processing' OR ${table.leaseExpiresAt} IS NOT NULL`,
    ),
    check(
      "notification_deliveries_sent_requires_timestamp",
      sql`${table.status} <> 'sent' OR ${table.sentAt} IS NOT NULL`,
    ),
    check(
      "notification_deliveries_failed_requires_timestamp",
      sql`${table.status} <> 'failed' OR ${table.failedAt} IS NOT NULL`,
    ),
  ],
);
