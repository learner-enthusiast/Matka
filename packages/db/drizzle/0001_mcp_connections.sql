CREATE TYPE "public"."mcp_client_kind" AS ENUM('claude_code', 'codex', 'other');--> statement-breakpoint
CREATE TYPE "public"."session_message_status" AS ENUM('queued', 'retrieved', 'cancelled', 'expired');--> statement-breakpoint
CREATE TABLE "mcp_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"connection_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"device_id" uuid NOT NULL,
	"session_id" uuid,
	"future_runs" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"removed_at" timestamp with time zone,
	CONSTRAINT "mcp_assignments_future_runs_of_device" CHECK (NOT "mcp_assignments"."future_runs" OR "mcp_assignments"."session_id" IS NULL)
);
--> statement-breakpoint
CREATE TABLE "mcp_audit" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"connection_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"action" text NOT NULL,
	"outcome" text NOT NULL,
	"session_id" uuid,
	"pending_input_id" uuid,
	"message_id" uuid,
	"request_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mcp_audit_words" CHECK ("mcp_audit"."action" ~ '^[a-z_]{1,32}$' AND "mcp_audit"."outcome" ~ '^[a-z_]{1,32}$')
);
--> statement-breakpoint
CREATE TABLE "mcp_connections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"client_kind" "mcp_client_kind" NOT NULL,
	"oauth_client_id" text NOT NULL,
	"oauth_application_id" text NOT NULL,
	"scopes" text[] NOT NULL,
	"all_devices" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"last_used_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "mcp_connections_oauth_client_unique" UNIQUE("oauth_client_id"),
	CONSTRAINT "mcp_connections_id_user_unique" UNIQUE("id","user_id"),
	CONSTRAINT "mcp_connections_name_nonblank" CHECK (length(trim("mcp_connections"."name")) > 0 AND length("mcp_connections"."name") <= 80),
	CONSTRAINT "mcp_connections_expires_after_created" CHECK ("mcp_connections"."expires_at" > "mcp_connections"."created_at")
);
--> statement-breakpoint
CREATE TABLE "session_message_consents" (
	"session_id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"enabled_at" timestamp with time zone DEFAULT now() NOT NULL,
	"disabled_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "session_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"connection_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"session_id" uuid NOT NULL,
	"idempotency_key" text NOT NULL,
	"body" text NOT NULL,
	"body_digest" text NOT NULL,
	"status" "session_message_status" DEFAULT 'queued' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"retrieved_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	CONSTRAINT "session_messages_idempotency_unique" UNIQUE("connection_id","idempotency_key"),
	CONSTRAINT "session_messages_body_bounded" CHECK (length("session_messages"."body") BETWEEN 1 AND 8000),
	CONSTRAINT "session_messages_key_bounded" CHECK (length("session_messages"."idempotency_key") BETWEEN 1 AND 100),
	CONSTRAINT "session_messages_expires_after_created" CHECK ("session_messages"."expires_at" > "session_messages"."created_at"),
	CONSTRAINT "session_messages_retrieved_has_time" CHECK (("session_messages"."status" = 'retrieved') = ("session_messages"."retrieved_at" IS NOT NULL)),
	CONSTRAINT "session_messages_cancelled_has_time" CHECK (("session_messages"."status" = 'cancelled') = ("session_messages"."cancelled_at" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "mcp_assignments" ADD CONSTRAINT "mcp_assignments_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mcp_assignments" ADD CONSTRAINT "mcp_assignments_connection_owner_fk" FOREIGN KEY ("connection_id","user_id") REFERENCES "public"."mcp_connections"("id","user_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mcp_assignments" ADD CONSTRAINT "mcp_assignments_device_owner_fk" FOREIGN KEY ("device_id","user_id") REFERENCES "public"."devices"("id","user_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mcp_audit" ADD CONSTRAINT "mcp_audit_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mcp_audit" ADD CONSTRAINT "mcp_audit_pending_input_id_pending_inputs_id_fk" FOREIGN KEY ("pending_input_id") REFERENCES "public"."pending_inputs"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mcp_audit" ADD CONSTRAINT "mcp_audit_message_id_session_messages_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."session_messages"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mcp_audit" ADD CONSTRAINT "mcp_audit_connection_owner_fk" FOREIGN KEY ("connection_id","user_id") REFERENCES "public"."mcp_connections"("id","user_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mcp_connections" ADD CONSTRAINT "mcp_connections_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_message_consents" ADD CONSTRAINT "session_message_consents_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_message_consents" ADD CONSTRAINT "session_message_consents_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_messages" ADD CONSTRAINT "session_messages_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_messages" ADD CONSTRAINT "session_messages_connection_owner_fk" FOREIGN KEY ("connection_id","user_id") REFERENCES "public"."mcp_connections"("id","user_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "mcp_assignments_active_device_idx" ON "mcp_assignments" USING btree ("connection_id","device_id") WHERE "mcp_assignments"."session_id" IS NULL AND "mcp_assignments"."removed_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "mcp_assignments_active_session_idx" ON "mcp_assignments" USING btree ("connection_id","session_id") WHERE "mcp_assignments"."session_id" IS NOT NULL AND "mcp_assignments"."removed_at" IS NULL;--> statement-breakpoint
CREATE INDEX "mcp_audit_user_created_idx" ON "mcp_audit" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "mcp_audit_one_escalation_idx" ON "mcp_audit" USING btree ("connection_id","pending_input_id") WHERE "mcp_audit"."action" = 'escalate' AND "mcp_audit"."outcome" = 'recorded';--> statement-breakpoint
CREATE INDEX "mcp_connections_user_created_idx" ON "mcp_connections" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "session_messages_session_status_idx" ON "session_messages" USING btree ("session_id","status","created_at");--> statement-breakpoint
CREATE INDEX "session_messages_status_expires_idx" ON "session_messages" USING btree ("status","expires_at");