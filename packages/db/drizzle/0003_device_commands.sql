CREATE TABLE "device_commands" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"device_id" uuid NOT NULL,
	"connection_id" uuid,
	"kind" text NOT NULL,
	"agent" "agent" NOT NULL,
	"idempotency_key" uuid NOT NULL,
	"request_digest" text NOT NULL,
	"request" jsonb,
	"project" text,
	"target_id" uuid,
	"state" text DEFAULT 'requested' NOT NULL,
	"reason" text,
	"prompt_state" text DEFAULT 'none' NOT NULL,
	"session_id" uuid,
	"delivery_attempts" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"received_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	CONSTRAINT "device_commands_idempotency_unique" UNIQUE("user_id","device_id","idempotency_key"),
	CONSTRAINT "device_commands_words" CHECK ("device_commands"."kind" IN ('start', 'resume', 'stop')
        AND "device_commands"."state" IN ('requested', 'received', 'starting', 'unconfirmed', 'running', 'stopped', 'refused', 'failed', 'expired', 'cancelled', 'uncertain')
        AND "device_commands"."prompt_state" IN ('none', 'waiting', 'applied', 'unknown')
        AND ("device_commands"."reason" IS NULL OR "device_commands"."reason" ~ '^[a-z_]{1,32}$')),
	CONSTRAINT "device_commands_expires_after_created" CHECK ("device_commands"."expires_at" > "device_commands"."created_at"),
	CONSTRAINT "device_commands_delivery_attempts_nonnegative" CHECK ("device_commands"."delivery_attempts" >= 0),
	CONSTRAINT "device_commands_request_until_received" CHECK (("device_commands"."state" = 'requested') = ("device_commands"."request" IS NOT NULL)),
	CONSTRAINT "device_commands_finished_has_time" CHECK (("device_commands"."state" IN ('requested', 'received', 'starting', 'unconfirmed')) = ("device_commands"."finished_at" IS NULL)),
	CONSTRAINT "device_commands_stop_has_target" CHECK (("device_commands"."kind" = 'stop') = ("device_commands"."target_id" IS NOT NULL)),
	CONSTRAINT "device_commands_running_has_session" CHECK ("device_commands"."state" <> 'running' OR "device_commands"."session_id" IS NOT NULL)
);
--> statement-breakpoint
ALTER TABLE "device_commands" ADD CONSTRAINT "device_commands_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "device_commands" ADD CONSTRAINT "device_commands_device_owner_fk" FOREIGN KEY ("device_id","user_id") REFERENCES "public"."devices"("id","user_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "device_commands" ADD CONSTRAINT "device_commands_connection_owner_fk" FOREIGN KEY ("connection_id","user_id") REFERENCES "public"."mcp_connections"("id","user_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "device_commands" ADD CONSTRAINT "device_commands_target_fk" FOREIGN KEY ("target_id") REFERENCES "public"."device_commands"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "device_commands_user_created_idx" ON "device_commands" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "device_commands_device_state_idx" ON "device_commands" USING btree ("device_id","state");--> statement-breakpoint
CREATE INDEX "device_commands_state_expires_idx" ON "device_commands" USING btree ("state","expires_at");--> statement-breakpoint
CREATE INDEX "device_commands_session_idx" ON "device_commands" USING btree ("session_id");