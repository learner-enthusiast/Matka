import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import type { AgentVersions } from "./types.ts";
import { users } from "./users.ts";

export const devices = pgTable(
  "devices",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    machineId: uuid("machine_id").notNull(),
    name: text("name").notNull(),
    hostname: text("hostname"),
    os: text("os").notNull(),
    arch: text("arch"),
    cliVersion: text("cli_version").notNull(),
    agentVersions: jsonb("agent_versions")
      .$type<AgentVersions>()
      .notNull()
      .default({}),
    remoteAnswersEnabled: boolean("remote_answers_enabled")
      .notNull()
      .default(false),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    revokedAt: timestamp("revoked_at", { withTimezone: true, mode: "date" }),
  },
  (table) => [
    unique("devices_user_machine_unique").on(table.userId, table.machineId),
    unique("devices_id_user_unique").on(table.id, table.userId),
    index("devices_user_last_seen_idx").on(table.userId, table.lastSeenAt),
    check("devices_name_nonblank", sql`length(trim(${table.name})) > 0`),
    check(
      "devices_os_nonblank",
      sql`length(trim(${table.os})) > 0 AND length(${table.os}) <= 32`,
    ),
    check(
      "devices_cli_version_nonblank",
      sql`length(trim(${table.cliVersion})) > 0`,
    ),
  ],
);

export const deviceCredentials = pgTable(
  "device_credentials",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    deviceId: uuid("device_id")
      .notNull()
      .references(() => devices.id, { onDelete: "restrict" }),
    tokenDigest: text("token_digest").notNull(),
    issuedAt: timestamp("issued_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp("expires_at", {
      withTimezone: true,
      mode: "date",
    }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true, mode: "date" }),
  },
  (table) => [
    unique("device_credentials_token_digest_unique").on(table.tokenDigest),
    index("device_credentials_device_revoked_idx").on(
      table.deviceId,
      table.revokedAt,
    ),
    check(
      "device_credentials_expires_after_issued",
      sql`${table.expiresAt} > ${table.issuedAt}`,
    ),
    check(
      "device_credentials_revoked_after_issued",
      sql`${table.revokedAt} IS NULL OR ${table.revokedAt} >= ${table.issuedAt}`,
    ),
    check(
      "device_credentials_digest_nonblank",
      sql`length(trim(${table.tokenDigest})) > 0`,
    ),
  ],
);
