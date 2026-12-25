import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import {
  answerChannelEnum,
  approvalAuditActionEnum,
  auditActorTypeEnum,
  inputKindEnum,
  pendingInputStatusEnum,
  responderTypeEnum,
} from "./enums.ts";
import type {
  AuditMetadata,
  PendingInputAnswer,
  PendingInputRequest,
} from "./types.ts";
import { sessions } from "./sessions.ts";
import { toolExecutions } from "./transcripts.ts";
import { users } from "./users.ts";

export const pendingInputs = pgTable(
  "pending_inputs",
  {
    id: uuid("id").primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "restrict" }),
    toolExecutionId: uuid("tool_execution_id"),
    type: inputKindEnum("type").notNull(),
    request: jsonb("request").$type<PendingInputRequest>().notNull(),
    status: pendingInputStatusEnum("status").notNull().default("waiting"),
    answer: jsonb("answer").$type<PendingInputAnswer>(),
    answeredByUserId: uuid("answered_by_user_id").references(() => users.id, {
      onDelete: "restrict",
    }),
    responderType: responderTypeEnum("responder_type"),
    answeredVia: answerChannelEnum("answered_via"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp("expires_at", {
      withTimezone: true,
      mode: "date",
    }).notNull(),
    answeredAt: timestamp("answered_at", { withTimezone: true, mode: "date" }),
    deliveryAttempts: integer("delivery_attempts").notNull().default(0),
    receivedAt: timestamp("received_at", { withTimezone: true, mode: "date" }),
    handedOffAt: timestamp("handed_off_at", {
      withTimezone: true,
      mode: "date",
    }),
    cancelledAt: timestamp("cancelled_at", {
      withTimezone: true,
      mode: "date",
    }),
  },
  (table) => [
    unique("pending_inputs_session_id_unique").on(table.sessionId, table.id),
    index("pending_inputs_session_status_idx").on(
      table.sessionId,
      table.status,
    ),
    index("pending_inputs_status_expires_idx").on(
      table.status,
      table.expiresAt,
    ),
    uniqueIndex("pending_inputs_reconcile_idx")
      .on(table.sessionId, table.answeredAt)
      .where(
        sql`${table.status} = 'answered' AND ${table.handedOffAt} IS NULL`,
      ),
    foreignKey({
      name: "pending_inputs_tool_execution_fk",
      columns: [table.sessionId, table.toolExecutionId],
      foreignColumns: [toolExecutions.sessionId, toolExecutions.id],
    }),
    check(
      "pending_inputs_expires_after_created",
      sql`${table.expiresAt} > ${table.createdAt}`,
    ),
    check(
      "pending_inputs_delivery_attempts_nonnegative",
      sql`${table.deliveryAttempts} >= 0`,
    ),
    check(
      "pending_inputs_waiting_has_no_answer",
      sql`${table.status} <> 'waiting' OR (${table.answer} IS NULL AND ${table.responderType} IS NULL AND ${table.answeredVia} IS NULL AND ${table.answeredAt} IS NULL AND ${table.receivedAt} IS NULL AND ${table.handedOffAt} IS NULL)`,
    ),
    check(
      "pending_inputs_answered_requires_fields",
      sql`${table.status} <> 'answered' OR (${table.answer} IS NOT NULL AND ${table.responderType} IS NOT NULL AND ${table.answeredVia} IS NOT NULL AND ${table.answeredAt} IS NOT NULL)`,
    ),
    check(
      "pending_inputs_human_requires_user",
      sql`${table.responderType} IS DISTINCT FROM 'human' OR ${table.answeredByUserId} IS NOT NULL`,
    ),
    check(
      "pending_inputs_answered_at_order",
      sql`${table.answeredAt} IS NULL OR (${table.answeredAt} >= ${table.createdAt} AND ${table.answeredAt} < ${table.expiresAt})`,
    ),
    check(
      "pending_inputs_received_requires_answer",
      sql`${table.receivedAt} IS NULL OR ${table.status} = 'answered'`,
    ),
    check(
      "pending_inputs_handoff_requires_received",
      sql`${table.handedOffAt} IS NULL OR ${table.receivedAt} IS NOT NULL`,
    ),
    check(
      "pending_inputs_cancelled_requires_timestamp",
      sql`${table.status} <> 'cancelled' OR ${table.cancelledAt} IS NOT NULL`,
    ),
  ],
);

export const approvalAudit = pgTable(
  "approval_audit",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    pendingInputId: uuid("pending_input_id")
      .notNull()
      .references(() => pendingInputs.id, { onDelete: "restrict" }),
    actorUserId: uuid("actor_user_id").references(() => users.id, {
      onDelete: "restrict",
    }),
    actorType: auditActorTypeEnum("actor_type").notNull(),
    action: approvalAuditActionEnum("action").notNull(),
    metadata: jsonb("metadata").$type<AuditMetadata>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("approval_audit_pending_created_idx").on(
      table.pendingInputId,
      table.createdAt,
    ),
    index("approval_audit_actor_user_idx").on(table.actorUserId),
    check(
      "approval_audit_human_requires_user",
      sql`${table.actorType} <> 'human' OR ${table.actorUserId} IS NOT NULL`,
    ),
  ],
);
