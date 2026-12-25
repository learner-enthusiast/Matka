CREATE TYPE "public"."agent" AS ENUM('claude_code', 'codex');--> statement-breakpoint
CREATE TYPE "public"."answer_channel" AS ENUM('web', 'mobile', 'desktop', 'terminal', 'rule', 'supervisor');--> statement-breakpoint
CREATE TYPE "public"."approval_audit_action" AS ENUM('requested', 'answered', 'delivery_attempted', 'received', 'handed_off', 'cancelled', 'expired', 'rejected', 'delivery_uncertain');--> statement-breakpoint
CREATE TYPE "public"."audit_actor_type" AS ENUM('human', 'rule', 'supervisor', 'device', 'system');--> statement-breakpoint
CREATE TYPE "public"."delivery_status" AS ENUM('pending', 'processing', 'sent', 'failed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."device_auth_status" AS ENUM('pending', 'approved', 'denied', 'expired', 'consumed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."input_kind" AS ENUM('permission', 'question', 'reply');--> statement-breakpoint
CREATE TYPE "public"."notification_channel" AS ENUM('push', 'desktop');--> statement-breakpoint
CREATE TYPE "public"."notification_severity" AS ENUM('info', 'warning', 'critical');--> statement-breakpoint
CREATE TYPE "public"."notification_type" AS ENUM('permission_requested', 'question_requested', 'turn_completed', 'session_error', 'device_disconnected');--> statement-breakpoint
CREATE TYPE "public"."pending_input_status" AS ENUM('waiting', 'answered', 'expired', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."push_platform" AS ENUM('ios', 'android');--> statement-breakpoint
CREATE TYPE "public"."push_provider" AS ENUM('expo');--> statement-breakpoint
CREATE TYPE "public"."responder_type" AS ENUM('human', 'rule', 'supervisor');--> statement-breakpoint
CREATE TYPE "public"."session_status" AS ENUM('working', 'waiting_for_input', 'idle', 'ended');--> statement-breakpoint
CREATE TYPE "public"."tool_execution_status" AS ENUM('running', 'succeeded', 'failed', 'cancelled', 'unknown');--> statement-breakpoint
CREATE TYPE "public"."transcript_entry_type" AS ENUM('text', 'message', 'tool_call', 'tool_result', 'error', 'other');--> statement-breakpoint
CREATE TYPE "public"."transcript_role" AS ENUM('user', 'assistant', 'tool', 'system');--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clerk_user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_clerk_user_id_unique" UNIQUE("clerk_user_id"),
	CONSTRAINT "users_clerk_user_id_nonblank" CHECK (length(trim("users"."clerk_user_id")) > 0)
);
--> statement-breakpoint
CREATE TABLE "device_credentials" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"device_id" uuid NOT NULL,
	"token_digest" text NOT NULL,
	"issued_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "device_credentials_token_digest_unique" UNIQUE("token_digest"),
	CONSTRAINT "device_credentials_expires_after_issued" CHECK ("device_credentials"."expires_at" > "device_credentials"."issued_at"),
	CONSTRAINT "device_credentials_revoked_after_issued" CHECK ("device_credentials"."revoked_at" IS NULL OR "device_credentials"."revoked_at" >= "device_credentials"."issued_at"),
	CONSTRAINT "device_credentials_digest_nonblank" CHECK (length(trim("device_credentials"."token_digest")) > 0)
);
--> statement-breakpoint
CREATE TABLE "devices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"machine_id" uuid NOT NULL,
	"name" text NOT NULL,
	"hostname" text,
	"os" text NOT NULL,
	"arch" text,
	"cli_version" text NOT NULL,
	"agent_versions" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"remote_answers_enabled" boolean DEFAULT false NOT NULL,
	"last_seen_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "devices_user_machine_unique" UNIQUE("user_id","machine_id"),
	CONSTRAINT "devices_id_user_unique" UNIQUE("id","user_id"),
	CONSTRAINT "devices_name_nonblank" CHECK (length(trim("devices"."name")) > 0),
	CONSTRAINT "devices_os_nonblank" CHECK (length(trim("devices"."os")) > 0 AND length("devices"."os") <= 32),
	CONSTRAINT "devices_cli_version_nonblank" CHECK (length(trim("devices"."cli_version")) > 0)
);
--> statement-breakpoint
CREATE TABLE "device_auth_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_code_digest" text NOT NULL,
	"device_code_digest" text NOT NULL,
	"machine_id" uuid NOT NULL,
	"machine_name" text NOT NULL,
	"os" text NOT NULL,
	"cli_version" text NOT NULL,
	"status" "device_auth_status" DEFAULT 'pending' NOT NULL,
	"approved_by_user_id" uuid,
	"device_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"last_polled_at" timestamp with time zone,
	"consumed_at" timestamp with time zone,
	CONSTRAINT "device_auth_requests_device_code_digest_unique" UNIQUE("device_code_digest"),
	CONSTRAINT "device_auth_requests_expires_after_created" CHECK ("device_auth_requests"."expires_at" > "device_auth_requests"."created_at"),
	CONSTRAINT "device_auth_requests_consumed_requires_fields" CHECK ("device_auth_requests"."status" <> 'consumed' OR ("device_auth_requests"."approved_by_user_id" IS NOT NULL AND "device_auth_requests"."device_id" IS NOT NULL AND "device_auth_requests"."consumed_at" IS NOT NULL)),
	CONSTRAINT "device_auth_requests_pending_has_no_approval" CHECK ("device_auth_requests"."status" <> 'pending' OR ("device_auth_requests"."approved_by_user_id" IS NULL AND "device_auth_requests"."device_id" IS NULL AND "device_auth_requests"."consumed_at" IS NULL)),
	CONSTRAINT "device_auth_requests_approved_requires_user" CHECK ("device_auth_requests"."status" <> 'approved' OR "device_auth_requests"."approved_by_user_id" IS NOT NULL),
	CONSTRAINT "device_auth_requests_digests_nonblank" CHECK (length(trim("device_auth_requests"."user_code_digest")) > 0 AND length(trim("device_auth_requests"."device_code_digest")) > 0)
);
--> statement-breakpoint
CREATE TABLE "events" (
	"id" uuid PRIMARY KEY NOT NULL,
	"session_id" uuid NOT NULL,
	"seq" bigint NOT NULL,
	"type" text NOT NULL,
	"schema_version" integer DEFAULT 1 NOT NULL,
	"payload" jsonb NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "events_session_seq_unique" UNIQUE("session_id","seq"),
	CONSTRAINT "events_session_id_unique" UNIQUE("session_id","id"),
	CONSTRAINT "events_seq_positive" CHECK ("events"."seq" > 0),
	CONSTRAINT "events_schema_version_positive" CHECK ("events"."schema_version" > 0),
	CONSTRAINT "events_type_nonblank" CHECK (length(trim("events"."type")) > 0 AND length("events"."type") <= 128)
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"device_id" uuid NOT NULL,
	"agent_session_id" text NOT NULL,
	"agent" "agent" NOT NULL,
	"project_path" text,
	"title" text,
	"model" text,
	"status" "session_status" NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"last_event_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone,
	"tracking_ended_at" timestamp with time zone,
	"end_reason" text,
	CONSTRAINT "sessions_agent_session_id_nonblank" CHECK (length(trim("sessions"."agent_session_id")) > 0)
);
--> statement-breakpoint
CREATE TABLE "tool_executions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"session_id" uuid NOT NULL,
	"agent_tool_call_id" text,
	"parent_execution_id" uuid,
	"tool_name" text NOT NULL,
	"input" jsonb,
	"output_entry_id" uuid,
	"status" "tool_execution_status" NOT NULL,
	"exit_code" integer,
	"started_at" timestamp with time zone NOT NULL,
	"completed_at" timestamp with time zone,
	"duration_ms" bigint,
	CONSTRAINT "tool_executions_session_id_unique" UNIQUE("session_id","id"),
	CONSTRAINT "tool_executions_tool_name_nonblank" CHECK (length(trim("tool_executions"."tool_name")) > 0),
	CONSTRAINT "tool_executions_no_self_parent" CHECK ("tool_executions"."parent_execution_id" IS NULL OR "tool_executions"."parent_execution_id" <> "tool_executions"."id"),
	CONSTRAINT "tool_executions_duration_nonnegative" CHECK ("tool_executions"."duration_ms" IS NULL OR "tool_executions"."duration_ms" >= 0)
);
--> statement-breakpoint
CREATE TABLE "transcript_entries" (
	"id" uuid PRIMARY KEY NOT NULL,
	"session_id" uuid NOT NULL,
	"seq" bigint NOT NULL,
	"role" "transcript_role" NOT NULL,
	"entry_type" "transcript_entry_type" NOT NULL,
	"content" jsonb NOT NULL,
	"source_entry_id" text,
	"turn_id" text,
	"parent_entry_id" uuid,
	"created_at" timestamp with time zone NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "transcript_entries_session_seq_unique" UNIQUE("session_id","seq"),
	CONSTRAINT "transcript_entries_session_id_unique" UNIQUE("session_id","id"),
	CONSTRAINT "transcript_entries_seq_positive" CHECK ("transcript_entries"."seq" > 0),
	CONSTRAINT "transcript_entries_no_self_parent" CHECK ("transcript_entries"."parent_entry_id" IS NULL OR "transcript_entries"."parent_entry_id" <> "transcript_entries"."id")
);
--> statement-breakpoint
CREATE TABLE "approval_audit" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pending_input_id" uuid NOT NULL,
	"actor_user_id" uuid,
	"actor_type" "audit_actor_type" NOT NULL,
	"action" "approval_audit_action" NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "approval_audit_human_requires_user" CHECK ("approval_audit"."actor_type" <> 'human' OR "approval_audit"."actor_user_id" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "pending_inputs" (
	"id" uuid PRIMARY KEY NOT NULL,
	"session_id" uuid NOT NULL,
	"tool_execution_id" uuid,
	"type" "input_kind" NOT NULL,
	"request" jsonb NOT NULL,
	"status" "pending_input_status" DEFAULT 'waiting' NOT NULL,
	"answer" jsonb,
	"answered_by_user_id" uuid,
	"responder_type" "responder_type",
	"answered_via" "answer_channel",
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"answered_at" timestamp with time zone,
	"delivery_attempts" integer DEFAULT 0 NOT NULL,
	"received_at" timestamp with time zone,
	"handed_off_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	CONSTRAINT "pending_inputs_session_id_unique" UNIQUE("session_id","id"),
	CONSTRAINT "pending_inputs_expires_after_created" CHECK ("pending_inputs"."expires_at" > "pending_inputs"."created_at"),
	CONSTRAINT "pending_inputs_delivery_attempts_nonnegative" CHECK ("pending_inputs"."delivery_attempts" >= 0),
	CONSTRAINT "pending_inputs_waiting_has_no_answer" CHECK ("pending_inputs"."status" <> 'waiting' OR ("pending_inputs"."answer" IS NULL AND "pending_inputs"."responder_type" IS NULL AND "pending_inputs"."answered_via" IS NULL AND "pending_inputs"."answered_at" IS NULL AND "pending_inputs"."received_at" IS NULL AND "pending_inputs"."handed_off_at" IS NULL)),
	CONSTRAINT "pending_inputs_answered_requires_fields" CHECK ("pending_inputs"."status" <> 'answered' OR ("pending_inputs"."answer" IS NOT NULL AND "pending_inputs"."responder_type" IS NOT NULL AND "pending_inputs"."answered_via" IS NOT NULL AND "pending_inputs"."answered_at" IS NOT NULL)),
	CONSTRAINT "pending_inputs_human_requires_user" CHECK ("pending_inputs"."responder_type" IS DISTINCT FROM 'human' OR "pending_inputs"."answered_by_user_id" IS NOT NULL),
	CONSTRAINT "pending_inputs_answered_at_order" CHECK ("pending_inputs"."answered_at" IS NULL OR ("pending_inputs"."answered_at" >= "pending_inputs"."created_at" AND "pending_inputs"."answered_at" < "pending_inputs"."expires_at")),
	CONSTRAINT "pending_inputs_received_requires_answer" CHECK ("pending_inputs"."received_at" IS NULL OR "pending_inputs"."status" = 'answered'),
	CONSTRAINT "pending_inputs_handoff_requires_received" CHECK ("pending_inputs"."handed_off_at" IS NULL OR "pending_inputs"."received_at" IS NOT NULL),
	CONSTRAINT "pending_inputs_cancelled_requires_timestamp" CHECK ("pending_inputs"."status" <> 'cancelled' OR "pending_inputs"."cancelled_at" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "notification_deliveries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"notification_id" uuid NOT NULL,
	"push_token_id" uuid,
	"channel" "notification_channel" NOT NULL,
	"status" "delivery_status" DEFAULT 'pending' NOT NULL,
	"provider_message_id" text,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_retry_at" timestamp with time zone,
	"lease_expires_at" timestamp with time zone,
	"error_code" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sent_at" timestamp with time zone,
	"failed_at" timestamp with time zone,
	CONSTRAINT "notification_deliveries_attempts_nonnegative" CHECK ("notification_deliveries"."attempts" >= 0),
	CONSTRAINT "notification_deliveries_push_requires_token" CHECK (("notification_deliveries"."channel" = 'push' AND "notification_deliveries"."push_token_id" IS NOT NULL) OR ("notification_deliveries"."channel" <> 'push' AND "notification_deliveries"."push_token_id" IS NULL)),
	CONSTRAINT "notification_deliveries_processing_requires_lease" CHECK ("notification_deliveries"."status" <> 'processing' OR "notification_deliveries"."lease_expires_at" IS NOT NULL),
	CONSTRAINT "notification_deliveries_sent_requires_timestamp" CHECK ("notification_deliveries"."status" <> 'sent' OR "notification_deliveries"."sent_at" IS NOT NULL),
	CONSTRAINT "notification_deliveries_failed_requires_timestamp" CHECK ("notification_deliveries"."status" <> 'failed' OR "notification_deliveries"."failed_at" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"session_id" uuid,
	"device_id" uuid,
	"pending_input_id" uuid,
	"event_id" uuid,
	"type" "notification_type" NOT NULL,
	"severity" "notification_severity" DEFAULT 'info' NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"dedup_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"read_at" timestamp with time zone,
	CONSTRAINT "notifications_user_dedup_unique" UNIQUE("user_id","dedup_key"),
	CONSTRAINT "notifications_related_requires_session" CHECK (("notifications"."pending_input_id" IS NULL AND "notifications"."event_id" IS NULL) OR "notifications"."session_id" IS NOT NULL),
	CONSTRAINT "notifications_permission_requires_pending" CHECK ("notifications"."type" NOT IN ('permission_requested', 'question_requested') OR "notifications"."pending_input_id" IS NOT NULL),
	CONSTRAINT "notifications_title_body_nonblank" CHECK (length(trim("notifications"."title")) > 0 AND length(trim("notifications"."body")) > 0),
	CONSTRAINT "notifications_dedup_nonblank" CHECK (length(trim("notifications"."dedup_key")) > 0)
);
--> statement-breakpoint
CREATE TABLE "push_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"installation_id" uuid NOT NULL,
	"token" text NOT NULL,
	"platform" "push_platform" NOT NULL,
	"provider" "push_provider" DEFAULT 'expo' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "push_tokens_provider_token_unique" UNIQUE("provider","token"),
	CONSTRAINT "push_tokens_token_nonblank" CHECK (length(trim("push_tokens"."token")) > 0)
);
--> statement-breakpoint
CREATE TABLE "notification_preferences" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"permission_requests" boolean DEFAULT true NOT NULL,
	"turn_completed" boolean DEFAULT true NOT NULL,
	"session_errors" boolean DEFAULT true NOT NULL,
	"device_disconnected" boolean DEFAULT true NOT NULL,
	"push_enabled" boolean DEFAULT false NOT NULL,
	"desktop_enabled" boolean DEFAULT false NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "notification_preferences_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "user_preferences" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"timezone" text DEFAULT 'UTC' NOT NULL,
	"log_retention_days" integer DEFAULT 30 NOT NULL,
	"transcript_collection_enabled" boolean DEFAULT false NOT NULL,
	"default_remote_control_enabled" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_preferences_user_id_unique" UNIQUE("user_id"),
	CONSTRAINT "user_preferences_retention_range" CHECK ("user_preferences"."log_retention_days" BETWEEN 1 AND 365),
	CONSTRAINT "user_preferences_timezone_nonblank" CHECK (length(trim("user_preferences"."timezone")) > 0)
);
--> statement-breakpoint
ALTER TABLE "device_credentials" ADD CONSTRAINT "device_credentials_device_id_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."devices"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "devices" ADD CONSTRAINT "devices_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "device_auth_requests" ADD CONSTRAINT "device_auth_requests_approved_by_user_id_users_id_fk" FOREIGN KEY ("approved_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "device_auth_requests" ADD CONSTRAINT "device_auth_requests_device_id_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."devices"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "device_auth_requests" ADD CONSTRAINT "device_auth_requests_device_owner_fk" FOREIGN KEY ("device_id","approved_by_user_id") REFERENCES "public"."devices"("id","user_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_device_id_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."devices"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tool_executions" ADD CONSTRAINT "tool_executions_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tool_executions" ADD CONSTRAINT "tool_executions_parent_fk" FOREIGN KEY ("session_id","parent_execution_id") REFERENCES "public"."tool_executions"("session_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tool_executions" ADD CONSTRAINT "tool_executions_output_entry_fk" FOREIGN KEY ("session_id","output_entry_id") REFERENCES "public"."transcript_entries"("session_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transcript_entries" ADD CONSTRAINT "transcript_entries_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transcript_entries" ADD CONSTRAINT "transcript_entries_parent_fk" FOREIGN KEY ("session_id","parent_entry_id") REFERENCES "public"."transcript_entries"("session_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "approval_audit" ADD CONSTRAINT "approval_audit_pending_input_id_pending_inputs_id_fk" FOREIGN KEY ("pending_input_id") REFERENCES "public"."pending_inputs"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "approval_audit" ADD CONSTRAINT "approval_audit_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pending_inputs" ADD CONSTRAINT "pending_inputs_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pending_inputs" ADD CONSTRAINT "pending_inputs_answered_by_user_id_users_id_fk" FOREIGN KEY ("answered_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pending_inputs" ADD CONSTRAINT "pending_inputs_tool_execution_fk" FOREIGN KEY ("session_id","tool_execution_id") REFERENCES "public"."tool_executions"("session_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_deliveries" ADD CONSTRAINT "notification_deliveries_notification_id_notifications_id_fk" FOREIGN KEY ("notification_id") REFERENCES "public"."notifications"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_deliveries" ADD CONSTRAINT "notification_deliveries_push_token_id_push_tokens_id_fk" FOREIGN KEY ("push_token_id") REFERENCES "public"."push_tokens"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_session_pending_fk" FOREIGN KEY ("session_id","pending_input_id") REFERENCES "public"."pending_inputs"("session_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_session_event_fk" FOREIGN KEY ("session_id","event_id") REFERENCES "public"."events"("session_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_device_owner_fk" FOREIGN KEY ("device_id","user_id") REFERENCES "public"."devices"("id","user_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_tokens" ADD CONSTRAINT "push_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_preferences" ADD CONSTRAINT "notification_preferences_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "device_credentials_device_revoked_idx" ON "device_credentials" USING btree ("device_id","revoked_at");--> statement-breakpoint
CREATE INDEX "devices_user_last_seen_idx" ON "devices" USING btree ("user_id","last_seen_at");--> statement-breakpoint
CREATE UNIQUE INDEX "device_auth_requests_active_user_code_idx" ON "device_auth_requests" USING btree ("user_code_digest") WHERE "device_auth_requests"."status" IN ('pending', 'approved');--> statement-breakpoint
CREATE INDEX "device_auth_requests_status_expires_idx" ON "device_auth_requests" USING btree ("status","expires_at");--> statement-breakpoint
CREATE INDEX "device_auth_requests_approved_by_user_idx" ON "device_auth_requests" USING btree ("approved_by_user_id");--> statement-breakpoint
CREATE INDEX "events_received_at_idx" ON "events" USING btree ("received_at");--> statement-breakpoint
CREATE INDEX "sessions_device_last_event_idx" ON "sessions" USING btree ("device_id","last_event_at");--> statement-breakpoint
CREATE INDEX "sessions_device_agent_native_idx" ON "sessions" USING btree ("device_id","agent","agent_session_id");--> statement-breakpoint
CREATE INDEX "sessions_device_status_idx" ON "sessions" USING btree ("device_id","status");--> statement-breakpoint
CREATE INDEX "tool_executions_session_started_idx" ON "tool_executions" USING btree ("session_id","started_at");--> statement-breakpoint
CREATE INDEX "tool_executions_session_agent_tool_idx" ON "tool_executions" USING btree ("session_id","agent_tool_call_id");--> statement-breakpoint
CREATE INDEX "tool_executions_session_parent_idx" ON "tool_executions" USING btree ("session_id","parent_execution_id");--> statement-breakpoint
CREATE INDEX "transcript_entries_session_turn_idx" ON "transcript_entries" USING btree ("session_id","turn_id");--> statement-breakpoint
CREATE INDEX "transcript_entries_session_parent_idx" ON "transcript_entries" USING btree ("session_id","parent_entry_id");--> statement-breakpoint
CREATE INDEX "approval_audit_pending_created_idx" ON "approval_audit" USING btree ("pending_input_id","created_at");--> statement-breakpoint
CREATE INDEX "approval_audit_actor_user_idx" ON "approval_audit" USING btree ("actor_user_id");--> statement-breakpoint
CREATE INDEX "pending_inputs_session_status_idx" ON "pending_inputs" USING btree ("session_id","status");--> statement-breakpoint
CREATE INDEX "pending_inputs_status_expires_idx" ON "pending_inputs" USING btree ("status","expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "pending_inputs_reconcile_idx" ON "pending_inputs" USING btree ("session_id","answered_at") WHERE "pending_inputs"."status" = 'answered' AND "pending_inputs"."handed_off_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "notification_deliveries_push_target_unique" ON "notification_deliveries" USING btree ("notification_id","push_token_id","channel") WHERE "notification_deliveries"."channel" = 'push' AND "notification_deliveries"."push_token_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "notification_deliveries_desktop_target_unique" ON "notification_deliveries" USING btree ("notification_id","channel") WHERE "notification_deliveries"."channel" = 'desktop';--> statement-breakpoint
CREATE INDEX "notification_deliveries_status_retry_idx" ON "notification_deliveries" USING btree ("status","next_retry_at");--> statement-breakpoint
CREATE INDEX "notification_deliveries_processing_lease_idx" ON "notification_deliveries" USING btree ("status","lease_expires_at");--> statement-breakpoint
CREATE INDEX "notification_deliveries_notification_idx" ON "notification_deliveries" USING btree ("notification_id");--> statement-breakpoint
CREATE INDEX "notification_deliveries_push_token_idx" ON "notification_deliveries" USING btree ("push_token_id");--> statement-breakpoint
CREATE INDEX "notifications_user_created_idx" ON "notifications" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "notifications_user_unread_idx" ON "notifications" USING btree ("user_id","read_at");--> statement-breakpoint
CREATE UNIQUE INDEX "push_tokens_active_install_idx" ON "push_tokens" USING btree ("user_id","installation_id","provider") WHERE "push_tokens"."revoked_at" IS NULL;--> statement-breakpoint
CREATE INDEX "push_tokens_user_revoked_idx" ON "push_tokens" USING btree ("user_id","revoked_at");