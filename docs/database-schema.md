# Matka database schema

PostgreSQL 17 stores Matka’s durable state in **20 application tables** defined with **Drizzle ORM** in `@matka/db`. Migrations live under `packages/db/drizzle/` and are applied with Drizzle Kit; migration history is recorded in `drizzle.__drizzle_migrations` (not in `public`).

This document describes the data model only. [Authentication and device pairing](device-authentication.md) use tables 01–04. Hooks, WebSockets, and notification dispatch are implemented in later tasks.

## Identity glossary

| Concept                 | Where it lives                                          | Notes                                                                                                                           |
| ----------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Clerk user ID           | `users.clerk_user_id`                                   | External stable ID from Clerk; never store passwords or Clerk sessions.                                                         |
| Internal user ID        | `users.id`                                              | UUID referenced by devices, notifications, preferences, and audit actors.                                                       |
| Machine ID              | `devices.machine_id`, `device_auth_requests.machine_id` | CLI installation identity before a device row exists.                                                                           |
| Device ID               | `devices.id`                                            | Registered machine bound to one user; sessions run on a device.                                                                 |
| Native agent session ID | `sessions.agent_session_id`                             | Agent conversation identifier (e.g. Codex thread); **not** globally unique—one conversation may have several tracked runs.      |
| Tracked run ID          | `sessions.id`                                           | Device-supplied UUID for one monitoring activation; primary key with **no** DB default.                                         |
| Event ID                | `events.id`                                             | Stable device-supplied UUID per event; unique per `(session_id, id)`.                                                           |
| Event sequence          | `events.seq`                                            | Monotonic `bigint` per session; wire formats must use decimal strings or safe integers—never silently coerce unsafe JS numbers. |
| Pending input ID        | `pending_inputs.id`                                     | Stable device-supplied approval/question identifier.                                                                            |

## Enums

| Enum                     | Values                                                                                                                            |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| `device_auth_status`     | `pending`, `approved`, `denied`, `expired`, `consumed`, `cancelled`                                                               |
| `agent`                  | `claude_code`, `codex`, `grok`, `cursor`, `copilot`, `antigravity`, `gemini`. The last five since `0002_more_agents.sql`          |
| `session_status`         | `working`, `waiting_for_input`, `idle`, `ended`                                                                                   |
| `transcript_role`        | `user`, `assistant`, `tool`, `system`                                                                                             |
| `transcript_entry_type`  | `text`, `message`, `tool_call`, `tool_result`, `error`, `other`                                                                   |
| `tool_execution_status`  | `running`, `succeeded`, `failed`, `cancelled`, `unknown`                                                                          |
| `input_kind`             | `permission`, `question`, `reply`                                                                                                 |
| `pending_input_status`   | `waiting`, `answered`, `expired`, `cancelled`                                                                                     |
| `responder_type`         | `human`, `rule`, `supervisor`                                                                                                     |
| `answer_channel`         | `web`, `mobile`, `desktop`, `terminal`, `rule`, `supervisor`                                                                      |
| `audit_actor_type`       | `human`, `rule`, `supervisor`, `device`, `system`                                                                                 |
| `approval_audit_action`  | `requested`, `answered`, `delivery_attempted`, `received`, `handed_off`, `cancelled`, `expired`, `rejected`, `delivery_uncertain` |
| `notification_type`      | `permission_requested`, `question_requested`, `turn_completed`, `session_error`, `device_disconnected`                            |
| `notification_severity`  | `info`, `warning`, `critical`                                                                                                     |
| `push_platform`          | `ios`, `android`                                                                                                                  |
| `push_provider`          | `expo`                                                                                                                            |
| `notification_channel`   | `push`, `desktop`                                                                                                                 |
| `delivery_status`        | `pending`, `processing`, `sent`, `failed`, `cancelled`                                                                            |
| `mcp_client_kind`        | `claude_code`, `codex`, `other`                                                                                                   |
| `session_message_status` | `queued`, `retrieved`, `cancelled`, `expired`                                                                                     |

## Tables (responsibilities)

### 01 `users`

Maps Clerk identities to internal UUIDs. Unique non-blank `clerk_user_id`.

### 02 `devices`

User-owned machines (`user_id`, `machine_id` unique per user). Soft revocation via `revoked_at`. Unique `(id, user_id)` supports compound owner foreign keys. `remote_answers_enabled` is device-level consent for remote answers (separate from notification prefs).

### 03 `device_credentials`

Hashed device tokens only (`token_digest` unique). Indexed by `(device_id, revoked_at)`. Checks enforce expiry and revocation ordering.

### 04 `device_auth_requests`

Device authorization flow state. Partial unique on `user_code_digest` when `status IN ('pending','approved')`. Compound FK `(device_id, approved_by_user_id) → devices(id, user_id)`. Status-specific CHECK constraints.

### 05 `sessions`

Tracked agent runs. Primary key `id` is device-supplied (no default). Indexed for device activity and native conversation correlation.

### 06 `events`

Per-run metadata stream. Unique `(session_id, seq)` and `(session_id, id)`. `payload` is typed JSONB; redaction and Zod validation belong at API boundaries.

### 07 `transcript_entries`

Redacted transcript rows. So far they hold only [terminal output](terminal-output.md): one row for each batch, with `source_entry_id` `terminal:<stream>:<last record>` and one `terminal.output` block. Compound self-FK for `parent_entry_id` within the same session.

### 08 `tool_executions`

Tool lifecycle per session. Compound FKs for parent execution and optional `output_entry_id` into `transcript_entries`.

### 09 `pending_inputs`

Permission/question/reply waiters. Compound FK to `tool_executions`. Partial unique index on `(session_id, answered_at)` where `status = 'answered' AND handed_off_at IS NULL` supports delivery reconciliation. Rich CHECK state machine (waiting vs answered vs cancelled); does **not** implement first-answer-wins—that is service logic.

### 10 `approval_audit`

Append-only audit trail for pending inputs. Human actors require `actor_user_id`.

### 11 `notifications`

Per-user inbox with `(user_id, dedup_key)` uniqueness. Compound FKs tie `pending_input_id` and `event_id` to the same `session_id`. Optional `device_id` with owner compound FK. Permission/question types require `pending_input_id`.

### 12 `push_tokens`

Expo push addresses per installation. Unique `(provider, token)`. Partial unique on active `(user_id, installation_id, provider)` when not revoked.

### 13 `notification_preferences`

One row per user (`user_id` unique). Channel toggles; defaults documented in schema.

### 14 `notification_deliveries`

Per-target delivery attempts with retry (`next_retry_at`) and worker lease (`lease_expires_at`). Partial uniques: push rows per `(notification_id, push_token_id, channel)`; desktop per `(notification_id, channel)`.

### 15 `user_preferences`

One row per user. `log_retention_days` constrained to 1–365 (initial default 30). `timezone` validated at API layer later (IANA names).

### 16 to 20: connected agents

Added by migration `0001` for [MCP](mcp/README.md), without changing anything above. Columns and rules are in the [decision](mcp/adr-001-connections-and-schema.md#tables).

- `mcp_connections`: one agent that a person connected, with its scopes, end and revocation. The OAuth client ID is unique and public. No token is stored.
- `mcp_assignments`: the machines and runs it may reach. Compound keys keep accounts apart.
- `session_message_consents`: whether a run takes messages. No row means no.
- `session_messages`: the mailbox of a run. `retrieved` means fetched, not read or done.
- `mcp_audit`: append-only record of changes and refusals, without text or tokens.

### 21 `device_commands`

Added by migration `0003` for [starting agents from elsewhere](remote-launch.md), without changing anything above. One row for each request to start, resume or stop an agent on a machine, and what became of it.

- `idempotency_key` is unique for an owner and a machine. `request_digest` tells a repetition from a conflict.
- `request` can hold the first message. It becomes null once the machine has the request or never will.
- `session_id` is the run that the agent's own hook named. `connection_id` is set when a connected agent asked.
- States are text with a check, not an enum, so the table can be dropped by itself: `DROP TABLE device_commands;` and the line of `0003` in `drizzle.__drizzle_migrations`.

## ER diagram

```mermaid
erDiagram
  users ||--o{ devices : owns
  users ||--o| notification_preferences : has
  users ||--o| user_preferences : has
  users ||--o{ push_tokens : registers
  users ||--o{ notifications : receives
  devices ||--o{ device_credentials : credentials
  devices ||--o{ sessions : runs
  devices ||--o{ device_auth_requests : redeems
  sessions ||--o{ events : emits
  sessions ||--o{ transcript_entries : transcript
  sessions ||--o{ tool_executions : tools
  sessions ||--o{ pending_inputs : inputs
  tool_executions ||--o| pending_inputs : triggers
  pending_inputs ||--o{ approval_audit : audit
  notifications ||--o{ notification_deliveries : delivers
  push_tokens ||--o{ notification_deliveries : target
  users ||--o{ device_auth_requests : approves
  transcript_entries ||--o{ transcript_entries : parent
  tool_executions ||--o{ tool_executions : parent
  transcript_entries ||--o| tool_executions : output
  sessions ||--o{ notifications : context
  pending_inputs ||--o{ notifications : permission
  events ||--o{ notifications : context
  users ||--o{ mcp_connections : connects
  mcp_connections ||--o{ mcp_assignments : reaches
  devices ||--o{ mcp_assignments : target
  sessions ||--o{ mcp_assignments : target
  sessions ||--o| session_message_consents : allows
  sessions ||--o{ session_messages : mailbox
  mcp_connections ||--o{ session_messages : sends
  devices ||--o{ device_commands : receives
  mcp_connections ||--o{ device_commands : requests
  sessions ||--o{ device_commands : results
  mcp_connections ||--o{ mcp_audit : record
```

## Database vs service rules

**Enforced in PostgreSQL today:** uniqueness, foreign keys, compound session-scoped references, non-blank text checks, positive sequences, pending-input terminal-state checks, notification dedup keys, delivery channel/token pairing, soft-revocation history remaining referentially valid.

**Still required in application services:** owner-scoped authorization on every query, cross-table recipient ownership, payload redaction and size limits, keyed hashing for human/device codes, rate limits, atomic first-answer-wins updates, notification eligibility, reconnect reconciliation, push token account rotation, and time-based expiry transitions (partial uniques use static predicates—no `now()` in indexes).

## Connection and migrations

From the repository root (requires root `.env` with `DATABASE_URL`):

| Command            | Purpose                                                           |
| ------------------ | ----------------------------------------------------------------- |
| `pnpm db:up`       | Start local Postgres 17 (profile `local`, port `127.0.0.1:5432`). |
| `pnpm db:generate` | Regenerate SQL from Drizzle schema (`packages/db`).               |
| `pnpm db:migrate`  | Apply pending migrations to the database in `DATABASE_URL`.       |
| `pnpm db:studio`   | Open Drizzle Studio (manual).                                     |

Programmatic apply (tests, operators): `runMigrations(connectionString)` from `@matka/db`.

**Migrations are forward-only.** Reverting application code does not roll back applied SQL. Enum additions need planned migrations.

**Integration tests** create a disposable database (`matka_test_<uuid>`) via `MATKA_TEST_DATABASE_URL` or `DATABASE_URL` admin access—they never drop the main `matka` database. Set `MATKA_TEST_DATABASE_URL` when port `5432` is occupied by a non-Matka instance.

**Retention:** `user_preferences.log_retention_days` is the proposed default (30 days, 1–365). Physical deletion policies are future work.

## TypeScript usage

```ts
import { connectDatabase, schema } from "@matka/db";

const { db, close } = await connectDatabase({
  connectionString: process.env.DATABASE_URL!,
});
// db is typed with relations; import schema.users, schema.sessions, etc.
await close();
```

Importing `@matka/db` does not open a connection. Select/insert types are inferred from Drizzle table definitions under `packages/db/src/schema/`.
