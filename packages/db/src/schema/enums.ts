import { pgEnum } from "drizzle-orm/pg-core";

export const deviceAuthStatusEnum = pgEnum("device_auth_status", [
  "pending",
  "approved",
  "denied",
  "expired",
  "consumed",
  "cancelled",
]);

/** Keep it equal to `sessionAgentSchema`. Values can only be added. */
export const agentEnum = pgEnum("agent", [
  "claude_code",
  "codex",
  "grok",
  "cursor",
  "copilot",
  "antigravity",
  "gemini",
]);

export const sessionStatusEnum = pgEnum("session_status", [
  "working",
  "waiting_for_input",
  "idle",
  "ended",
]);

export const transcriptRoleEnum = pgEnum("transcript_role", [
  "user",
  "assistant",
  "tool",
  "system",
]);

export const transcriptEntryTypeEnum = pgEnum("transcript_entry_type", [
  "text",
  "message",
  "tool_call",
  "tool_result",
  "error",
  "other",
]);

export const toolExecutionStatusEnum = pgEnum("tool_execution_status", [
  "running",
  "succeeded",
  "failed",
  "cancelled",
  "unknown",
]);

export const inputKindEnum = pgEnum("input_kind", [
  "permission",
  "question",
  "reply",
]);

export const pendingInputStatusEnum = pgEnum("pending_input_status", [
  "waiting",
  "answered",
  "expired",
  "cancelled",
]);

export const responderTypeEnum = pgEnum("responder_type", [
  "human",
  "rule",
  "supervisor",
]);

export const answerChannelEnum = pgEnum("answer_channel", [
  "web",
  "mobile",
  "desktop",
  "terminal",
  "rule",
  "supervisor",
]);

export const auditActorTypeEnum = pgEnum("audit_actor_type", [
  "human",
  "rule",
  "supervisor",
  "device",
  "system",
]);

export const approvalAuditActionEnum = pgEnum("approval_audit_action", [
  "requested",
  "answered",
  "delivery_attempted",
  "received",
  "handed_off",
  "cancelled",
  "expired",
  "rejected",
  "delivery_uncertain",
]);

export const notificationTypeEnum = pgEnum("notification_type", [
  "permission_requested",
  "question_requested",
  "turn_completed",
  "session_error",
  "device_disconnected",
]);

export const notificationSeverityEnum = pgEnum("notification_severity", [
  "info",
  "warning",
  "critical",
]);

export const pushPlatformEnum = pgEnum("push_platform", ["ios", "android"]);

export const pushProviderEnum = pgEnum("push_provider", ["expo"]);

export const notificationChannelEnum = pgEnum("notification_channel", [
  "push",
  "desktop",
]);

export const deliveryStatusEnum = pgEnum("delivery_status", [
  "pending",
  "processing",
  "sent",
  "failed",
  "cancelled",
]);

export const mcpClientKindEnum = pgEnum("mcp_client_kind", [
  "claude_code",
  "codex",
  "other",
]);

export const sessionMessageStatusEnum = pgEnum("session_message_status", [
  "queued",
  "retrieved",
  "cancelled",
  "expired",
]);
