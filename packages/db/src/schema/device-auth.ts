import { sql } from "drizzle-orm";
import {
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
import { deviceAuthStatusEnum } from "./enums.ts";
import { devices } from "./devices.ts";
import { users } from "./users.ts";

export const deviceAuthRequests = pgTable(
  "device_auth_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userCodeDigest: text("user_code_digest").notNull(),
    deviceCodeDigest: text("device_code_digest").notNull(),
    machineId: uuid("machine_id").notNull(),
    machineName: text("machine_name").notNull(),
    os: text("os").notNull(),
    cliVersion: text("cli_version").notNull(),
    status: deviceAuthStatusEnum("status").notNull().default("pending"),
    approvedByUserId: uuid("approved_by_user_id").references(() => users.id, {
      onDelete: "restrict",
    }),
    deviceId: uuid("device_id").references(() => devices.id, {
      onDelete: "restrict",
    }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp("expires_at", {
      withTimezone: true,
      mode: "date",
    }).notNull(),
    lastPolledAt: timestamp("last_polled_at", {
      withTimezone: true,
      mode: "date",
    }),
    consumedAt: timestamp("consumed_at", { withTimezone: true, mode: "date" }),
  },
  (table) => [
    unique("device_auth_requests_device_code_digest_unique").on(
      table.deviceCodeDigest,
    ),
    uniqueIndex("device_auth_requests_active_user_code_idx")
      .on(table.userCodeDigest)
      .where(sql`${table.status} IN ('pending', 'approved')`),
    index("device_auth_requests_status_expires_idx").on(
      table.status,
      table.expiresAt,
    ),
    index("device_auth_requests_approved_by_user_idx").on(
      table.approvedByUserId,
    ),
    foreignKey({
      name: "device_auth_requests_device_owner_fk",
      columns: [table.deviceId, table.approvedByUserId],
      foreignColumns: [devices.id, devices.userId],
    }),
    check(
      "device_auth_requests_expires_after_created",
      sql`${table.expiresAt} > ${table.createdAt}`,
    ),
    check(
      "device_auth_requests_consumed_requires_fields",
      sql`${table.status} <> 'consumed' OR (${table.approvedByUserId} IS NOT NULL AND ${table.deviceId} IS NOT NULL AND ${table.consumedAt} IS NOT NULL)`,
    ),
    check(
      "device_auth_requests_pending_has_no_approval",
      sql`${table.status} <> 'pending' OR (${table.approvedByUserId} IS NULL AND ${table.deviceId} IS NULL AND ${table.consumedAt} IS NULL)`,
    ),
    check(
      "device_auth_requests_approved_requires_user",
      sql`${table.status} <> 'approved' OR ${table.approvedByUserId} IS NOT NULL`,
    ),
    check(
      "device_auth_requests_digests_nonblank",
      sql`length(trim(${table.userCodeDigest})) > 0 AND length(trim(${table.deviceCodeDigest})) > 0`,
    ),
  ],
);
