import { sql } from "drizzle-orm";
import {
  bigint,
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
import {
  toolExecutionStatusEnum,
  transcriptEntryTypeEnum,
  transcriptRoleEnum,
} from "./enums.ts";
import type { TranscriptContent } from "./types.ts";
import { sessions } from "./sessions.ts";

export const transcriptEntries = pgTable(
  "transcript_entries",
  {
    id: uuid("id").primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "restrict" }),
    seq: bigint("seq", { mode: "bigint" }).notNull(),
    role: transcriptRoleEnum("role").notNull(),
    entryType: transcriptEntryTypeEnum("entry_type").notNull(),
    content: jsonb("content").$type<TranscriptContent>().notNull(),
    sourceEntryId: text("source_entry_id"),
    turnId: text("turn_id"),
    parentEntryId: uuid("parent_entry_id"),
    createdAt: timestamp("created_at", {
      withTimezone: true,
      mode: "date",
    }).notNull(),
    receivedAt: timestamp("received_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("transcript_entries_session_seq_unique").on(
      table.sessionId,
      table.seq,
    ),
    unique("transcript_entries_session_id_unique").on(
      table.sessionId,
      table.id,
    ),
    index("transcript_entries_session_turn_idx").on(
      table.sessionId,
      table.turnId,
    ),
    index("transcript_entries_session_parent_idx").on(
      table.sessionId,
      table.parentEntryId,
    ),
    foreignKey({
      name: "transcript_entries_parent_fk",
      columns: [table.sessionId, table.parentEntryId],
      foreignColumns: [table.sessionId, table.id],
    }),
    check("transcript_entries_seq_positive", sql`${table.seq} > 0`),
    check(
      "transcript_entries_no_self_parent",
      sql`${table.parentEntryId} IS NULL OR ${table.parentEntryId} <> ${table.id}`,
    ),
  ],
);

export const toolExecutions = pgTable(
  "tool_executions",
  {
    id: uuid("id").primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "restrict" }),
    agentToolCallId: text("agent_tool_call_id"),
    parentExecutionId: uuid("parent_execution_id"),
    toolName: text("tool_name").notNull(),
    input: jsonb("input").$type<Record<string, unknown>>(),
    outputEntryId: uuid("output_entry_id"),
    status: toolExecutionStatusEnum("status").notNull(),
    exitCode: integer("exit_code"),
    startedAt: timestamp("started_at", {
      withTimezone: true,
      mode: "date",
    }).notNull(),
    completedAt: timestamp("completed_at", {
      withTimezone: true,
      mode: "date",
    }),
    durationMs: bigint("duration_ms", { mode: "bigint" }),
  },
  (table) => [
    unique("tool_executions_session_id_unique").on(table.sessionId, table.id),
    index("tool_executions_session_started_idx").on(
      table.sessionId,
      table.startedAt,
    ),
    index("tool_executions_session_agent_tool_idx").on(
      table.sessionId,
      table.agentToolCallId,
    ),
    index("tool_executions_session_parent_idx").on(
      table.sessionId,
      table.parentExecutionId,
    ),
    foreignKey({
      name: "tool_executions_parent_fk",
      columns: [table.sessionId, table.parentExecutionId],
      foreignColumns: [table.sessionId, table.id],
    }),
    foreignKey({
      name: "tool_executions_output_entry_fk",
      columns: [table.sessionId, table.outputEntryId],
      foreignColumns: [transcriptEntries.sessionId, transcriptEntries.id],
    }),
    check(
      "tool_executions_tool_name_nonblank",
      sql`length(trim(${table.toolName})) > 0`,
    ),
    check(
      "tool_executions_no_self_parent",
      sql`${table.parentExecutionId} IS NULL OR ${table.parentExecutionId} <> ${table.id}`,
    ),
    check(
      "tool_executions_duration_nonnegative",
      sql`${table.durationMs} IS NULL OR ${table.durationMs} >= 0`,
    ),
  ],
);
