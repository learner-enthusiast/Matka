# Matka — Implement the 15 PostgreSQL schemas

Act as the senior TypeScript database engineer for Matka. Implement the database schema and initial migrations in the existing @matka/db workspace package. This is an implementation task. Write the code, generate migrations, execute applicable checks and leave a tested result. Stop after the schema layer.

## 1. Current context and scope

Matka is a cross-platform monitor and remote control for Claude Code and Codex CLI. A Clerk-authenticated person owns multiple registered devices. A device can track multiple independently activated agent runs. A daemon sends metadata and redacted transcripts by HTTP. It opens an outbound WebSocket only for live remote input requests, shares that socket across the device and closes it after the final waiter and cooldown. PostgreSQL persists accepted answers so they can be reconciled after reconnect. Notifications reach the user's registered phone installations through Expo Push, and dashboard clients receive live updates separately.

The agreed MVP consists of exactly these 15 tables:
1. users
2. devices
3. device_credentials
4. device_auth_requests
5. sessions
6. events
7. transcript_entries
8. tool_executions
9. pending_inputs
10. approval_audit
11. notifications
12. push_tokens
13. notification_preferences
14. notification_deliveries
15. user_preferences

Design all 15 now and create their migrations. Do not implement the corresponding routes, services, hooks or user interfaces yet.

Read AGENTS.md, Matka-Codex-Plan.md, Matka-Codex-CLI-Backend.md if present, and docs/build-progress.md. Follow the repository's Graphify workflow. Inspect current workspace, Git status, @matka/db package, connection function, TypeScript configuration, existing migrations and tests. Preserve compatible work and existing data. The database infrastructure is expected to have been implemented in the preceding task, even if the remote branch does not yet show it.

Use the installed compatible Drizzle and Drizzle Kit versions. Verify current documentation for schema APIs, foreign keys, indexes, checks, relation definitions, bigint, timestamps and migration configuration.
- https://orm.drizzle.team/docs/column-types/pg
- https://orm.drizzle.team/docs/indexes-constraints
- https://orm.drizzle.team/docs/migrations

Keep TypeScript strict and ESM compatible with the current workspace. Use pnpm, existing logger, build and lint conventions. No unsafe type assertions, no any, no import-time connection, no unnecessary dependencies. Never expose credentials in logs or add database dependencies to client applications.

## 2. Database conventions

- PostgreSQL 17, Drizzle pg-core and node-postgres.
- Physical names use snake_case. TypeScript property and export names follow the existing repository's camelCase conventions.
- Use PostgreSQL uuid primary keys. Backend-created IDs use database UUID defaults. Session run and event IDs are supplied by the device and reused across retries, so those two primary keys have no generated fallback.
- Use timestamptz for all instants, with consistent Date mapping. Use PostgreSQL now() for database-generated occurrence times. Device-reported occurrences are separate from server receipt timestamps. Record UTC instants and leave display timezone to the client.
- Use native pgEnum for small, stable lifecycle sets below. Use bounded text for evolving agent event types, agent tool names and provider-specific error codes. Keep named constraints and indexes predictable.
- Unless marked optional or nullable, a field is NOT NULL. Never use an empty string or a zero time as absence. Defaults below are deliberate. Do not invent timestamps for actions that have not happened.
- Use bigint with Drizzle bigint mode for event and transcript sequences. Check seq > 0. Document that future JSON wire contracts must encode bigint as decimal strings or validate a safe integer representation. Never silently coerce to an unsafe JS number.
- JSONB must have a meaningful TypeScript type for each domain. Use unknown/narrowing for flexible external payloads. Type annotations do not validate JSON at runtime. Document that redaction, byte limits and Zod validation will be enforced by future API boundaries before any writes. Never use arbitrary raw agent output as trusted instructions.
- Default FK behavior should protect audit/history with RESTRICT or NO ACTION. Use soft revocation for devices, credentials and push tokens. Do not blanket-cascade user or device deletion. Define an intentional transactional retention/deletion policy later. Child-only rows such as preferences may cascade on explicit user deletion.
- Index foreign keys used for joins and common queries. Do not duplicate indexes automatically created by primary keys or unique constraints. Use named composite foreign keys where a child's optional association must belong to the same run. Protect owner boundaries in future authenticated queries. Do not add PostgreSQL row-level security without implementing its verified per-request context.
- For updated_at, default to now() and explicitly update it in future mutations. If using a Drizzle runtime update helper, document that direct SQL does not invoke it. Do not add unrequested triggers.
- Prefer database CHECK constraints for row-local invariants, uniqueness, valid positive numbers and terminal-state timestamps. Time-dependent expiry and cross-row state transitions require transactional service logic. Never put now() in a partial index predicate.
- This is schema-only work. Avoid adding service interfaces or fake implementations just to anticipate later use.

## 3. Exact schema specification

The physical field names below are the target. Document any unavoidable compatibility deviation with a reason.

### 01 users

| Column | Type | Rules |
|---|---|---|
| id | uuid | PK, default random UUID |
| clerk_user_id | text | unique, nonblank |
| created_at | timestamptz | default now |
| updated_at | timestamptz | default now |

Clerk is the identity provider. Store the stable Clerk ID mapping only. No password, OTP, OAuth secret or Clerk session table. Other tables reference internal user UUIDs.

### 02 devices

| Column | Type | Rules |
|---|---|---|
| id | uuid | PK, default random UUID |
| user_id | uuid | FK users.id |
| machine_id | uuid | stable random installation ID from CLI |
| name | text | nonblank bounded display name |
| hostname | text | nullable, optional sanitized metadata |
| os | text | bounded, e.g. linux, darwin, win32 |
| arch | text | nullable, bounded |
| cli_version | text | bounded |
| agent_versions | jsonb | default {}, typed optional agent-version map |
| remote_answers_enabled | boolean | default false |
| last_seen_at | timestamptz | nullable |
| created_at | timestamptz | default now |
| updated_at | timestamptz | default now |
| revoked_at | timestamptz | nullable |

Unique (user_id, machine_id). Add unique (id, user_id) if needed as the target of a compound owner FK. Index (user_id, last_seen_at). Device status is derived from revocation and last activity. An idle device without a WebSocket must not be marked offline solely because its socket is closed.

### 03 device_credentials

| Column | Type | Rules |
|---|---|---|
| id | uuid | PK, default random UUID |
| device_id | uuid | FK devices.id |
| token_digest | text | unique, high-entropy token verifier only |
| issued_at | timestamptz | default now |
| expires_at | timestamptz | required, later than issued_at |
| revoked_at | timestamptz | nullable |

Index (device_id, revoked_at). Check revoked_at >= issued_at when present. Do not store a plaintext device token or a Clerk secret. Keep credential history separate from device identity. Future lookup must verify both credential and device revocation plus expiration. Token rotation and redemption are transactional operations later.

### 04 device_auth_requests

Status enum: pending, approved, denied, expired, consumed, cancelled.

| Column | Type | Rules |
|---|---|---|
| id | uuid | PK, default random UUID |
| user_code_digest | text | keyed verifier of short human-entered code |
| device_code_digest | text | unique, verifier of random secret device code |
| machine_id | uuid | stable local installation ID |
| machine_name | text | bounded display name |
| os | text | bounded |
| cli_version | text | bounded |
| status | device_auth_status enum | default pending |
| approved_by_user_id | uuid | nullable, FK users.id |
| device_id | uuid | nullable, FK devices.id |
| created_at | timestamptz | default now |
| expires_at | timestamptz | required, after created_at |
| last_polled_at | timestamptz | nullable |
| consumed_at | timestamptz | nullable |

Partial unique user_code_digest for status pending or approved, to avoid ambiguous active codes. Index (status, expires_at) and approved_by_user_id. An expired active row is transitioned before its human code can be reused. The backend must never use current-time expressions inside an index condition.

A consumed request requires approved_by_user_id, device_id and consumed_at. A pending request has no approved owner, device or consumption timestamp. Approved requires approved_by_user_id. Permit device_id to be created during redemption. Where both owner and device are present, enforce device ownership with compound FK (device_id, approved_by_user_id) -> devices(id, user_id). Add local CHECKs for sensible times and consumption presence. An approved request that later expires may retain audit metadata.

Do not implement the pairing flow yet. Document rate limiting, keyed short-code hashing, explicit Clerk-authenticated machine approval and atomic single-use redemption as future requirements. Low-entropy human codes require keyed hashing and attempt limits, not plain SHA-256 alone.

### 05 sessions

Agent enum: claude_code, codex.
Session status enum: working, waiting_for_input, idle, ended.

| Column | Type | Rules |
|---|---|---|
| id | uuid | PK, device-supplied tracking run ID |
| device_id | uuid | FK devices.id |
| agent_session_id | text | native conversation ID, bounded nonblank |
| agent | agent enum | required |
| project_path | text | nullable, only approved/redacted path |
| title | text | nullable, bounded/redacted |
| model | text | nullable, agent-reported metadata |
| status | session_status enum | required, initial value supplied by event |
| started_at | timestamptz | required, tracking activation time |
| last_event_at | timestamptz | required |
| ended_at | timestamptz | nullable, observed lifecycle end |
| tracking_ended_at | timestamptz | nullable, opt-out or run retirement |
| end_reason | text | nullable, bounded reason |

Index (device_id, last_event_at), (device_id, agent, agent_session_id) and (device_id, status). Do not make native agent_session_id globally unique. One conversation may have multiple distinct tracking runs. A second concurrent conversation in the same folder is independent. A completed turn is idle, not ended. An explicit tracking opt-out may end tracking without claiming the underlying process stopped. Document status projections that handle both facts. Avoid constraints comparing device clocks with server receipt timestamps.

### 06 events

| Column | Type | Rules |
|---|---|---|
| id | uuid | PK, stable device-supplied event ID |
| session_id | uuid | FK sessions.id |
| seq | bigint | required, > 0 |
| type | text | bounded event name, e.g. session.started |
| schema_version | integer | > 0, default 1 |
| payload | jsonb | required, typed external envelope payload |
| occurred_at | timestamptz | required, original occurrence |
| received_at | timestamptz | default now, server receipt |

Unique (session_id, seq). Add unique (session_id, id) as a compound reference target for notifications. Index received_at if needed for eventual retention. The sequence unique constraint already supports ordered session reads. Replaying identical event ID and payload is idempotent in the future ingestion service. Conflicting ID reuse or sequence reuse must be rejected transactionally. Do not write raw prompts, command output or secrets to this metadata stream.

### 07 transcript_entries

Role enum: user, assistant, tool, system.
Entry type enum: text, message, tool_call, tool_result, error, other.

| Column | Type | Rules |
|---|---|---|
| id | uuid | PK, stable ID supplied by transcript uploader |
| session_id | uuid | FK sessions.id |
| seq | bigint | > 0 |
| role | transcript_role enum | required |
| entry_type | transcript_entry_type enum | required |
| content | jsonb | typed redacted structured content |
| source_entry_id | text | nullable, native identifier when stable |
| turn_id | text | nullable |
| parent_entry_id | uuid | nullable, self-reference within session |
| created_at | timestamptz | observed original entry time |
| received_at | timestamptz | default now |

Unique (session_id, seq), unique (session_id, id) for compound FK targets. Self-reference (session_id, parent_entry_id) -> transcript_entries(session_id, id). Reject direct self-parenting. Index parent lookup and (session_id, turn_id). If source identifier is guaranteed unique per run, document and add a partial unique index. Otherwise use stable generated IDs and sequence positions for deduplication. Do not assume every transcript format has stable IDs.

### 08 tool_executions

Status enum: running, succeeded, failed, cancelled, unknown.

| Column | Type | Rules |
|---|---|---|
| id | uuid | PK, stable execution correlation ID |
| session_id | uuid | FK sessions.id |
| agent_tool_call_id | text | nullable, native correlation when present |
| parent_execution_id | uuid | nullable, parent tool within session |
| tool_name | text | bounded |
| input | jsonb | nullable, redacted bounded arguments |
| output_entry_id | uuid | nullable, reference to transcript entry |
| status | tool_execution_status enum | required |
| exit_code | integer | nullable, only when reported |
| started_at | timestamptz | required |
| completed_at | timestamptz | nullable |
| duration_ms | bigint | nullable, nonnegative |

Unique (session_id, id). Index (session_id, started_at), (session_id, agent_tool_call_id) and parent lookup as applicable. Compound FK (session_id, parent_execution_id) -> tool_executions(session_id, id). Compound FK (session_id, output_entry_id) -> transcript_entries(session_id, id). Reject direct self-parenting. Keep output references optional because output collection may be disabled or arrive separately. Never duplicate entire tool output in both tables. Unknown status and nullable exit_code preserve facts for agents without a shell exit code.

### 09 pending_inputs

Input kind enum: permission, question, reply.
Status enum: waiting, answered, expired, cancelled.
Responder type enum: human, rule, supervisor.
Answer channel enum: web, mobile, desktop, terminal, rule, supervisor.

| Column | Type | Rules |
|---|---|---|
| id | uuid | PK, stable request ID supplied by device |
| session_id | uuid | FK sessions.id |
| tool_execution_id | uuid | nullable |
| type | input_kind enum | required |
| request | jsonb | exact redacted operation, options and bounded context |
| status | pending_input_status enum | default waiting |
| answer | jsonb | nullable, structured decision or reply |
| answered_by_user_id | uuid | nullable FK users.id |
| responder_type | responder_type enum | nullable until answered |
| answered_via | answer_channel enum | nullable until answered |
| created_at | timestamptz | default now |
| expires_at | timestamptz | after created_at |
| answered_at | timestamptz | nullable |
| delivery_attempts | integer | default 0, nonnegative |
| received_at | timestamptz | nullable, daemon receipt acknowledgement |
| handed_off_at | timestamptz | nullable, successful handoff to waiting hook |
| cancelled_at | timestamptz | nullable |

Unique (session_id, id) as compound reference target. Compound FK (session_id, tool_execution_id) -> tool_executions(session_id, id). Index (session_id, status) and (status, expires_at). Add an index supporting unanswered delivery reconciliation, such as session_id and answered_at with predicate status = answered AND handed_off_at IS NULL. Use a static predicate only.

Checks:
- Waiting has no decision, responder, answer timestamp, receipt or handoff.
- Answered requires a non-null answer, responder type, answer channel and answered_at. Human responder requires answered_by_user_id.
- answered_at cannot precede created_at and must be before expires_at.
- received_at requires an accepted answer. handed_off_at requires receipt. Both follow answer time if recorded using server timestamps.
- cancelled status requires cancelled_at. A cancelled or expired request may retain an already committed answer as historical evidence if cancellation/expiry happened before handoff. Do not overwrite the accepted answer or lose audit evidence. Never treat such requests as deliverable.

Use server-generated audit timestamps for received and handoff acknowledgements or document timestamp origin explicitly. Do not infer that a successful hook handoff proves a command ran. In future services use atomic first-answer-wins conditional updates, commit prior to sending, stable delivery IDs, an exact live waiter, expiry and revocation checks. Unknown-after-crash evidence may be inferred from existing receipt/handoff state and recorded in audit. No new WebSocket state table. Do not implement the service or socket now.

### 10 approval_audit

Actor type enum: human, rule, supervisor, device, system.
Action enum: requested, answered, delivery_attempted, received, handed_off, cancelled, expired, rejected, delivery_uncertain.

| Column | Type | Rules |
|---|---|---|
| id | uuid | PK, default random UUID |
| pending_input_id | uuid | FK pending_inputs.id |
| actor_user_id | uuid | nullable FK users.id |
| actor_type | audit_actor_type enum | required |
| action | approval_audit_action enum | required |
| metadata | jsonb | default {}, bounded redacted details |
| created_at | timestamptz | default now |

Index (pending_input_id, created_at), actor_user_id. Human actor requires actor_user_id. Keep audit append-only by service convention. No update/delete endpoints. Do not add database triggers or permissions infrastructure in this task. Audit entries may describe retries and failure without copying full operation text or raw secrets.

### 11 notifications

Type enum: permission_requested, question_requested, turn_completed, session_error, device_disconnected.
Severity enum: info, warning, critical.

| Column | Type | Rules |
|---|---|---|
| id | uuid | PK, default random UUID |
| user_id | uuid | FK users.id, notification recipient |
| session_id | uuid | nullable FK sessions.id |
| pending_input_id | uuid | nullable |
| event_id | uuid | nullable |
| type | notification_type enum | required |
| severity | notification_severity enum | default info |
| title | text | bounded, minimal notification title |
| body | text | bounded, redacted minimal message |
| dedup_key | text | bounded, stable logical notification key |
| created_at | timestamptz | default now |
| read_at | timestamptz | nullable |

Unique (user_id, dedup_key). Compound FK (session_id, pending_input_id) -> pending_inputs(session_id, id). Compound FK (session_id, event_id) -> events(session_id, id). If either related ID is present, require session_id. Permission/question notification requires pending_input_id. Index (user_id, created_at) and unread notification queries, plus related IDs where useful. Device-disconnected notifications may use optional session context. If retaining device-specific deep-link capability, add nullable device_id with composite FK (device_id, user_id) -> devices(id, user_id), documenting this extension. Ensure notification recipient owns the source session by a join through devices in the future transactional service. Avoid redundant independently editable user ownership in sessions/events. One logical notification may be delivered to multiple phone installations.

### 12 push_tokens

Platform enum: ios, android.
Provider enum: expo.

| Column | Type | Rules |
|---|---|---|
| id | uuid | PK, default random UUID |
| user_id | uuid | FK users.id |
| installation_id | uuid | app-generated install identity |
| token | text | required, sensitive push address |
| platform | push_platform enum | required |
| provider | push_provider enum | default expo |
| created_at | timestamptz | default now |
| last_seen_at | timestamptz | nullable |
| revoked_at | timestamptz | nullable |

Unique (provider, token). Partial unique (user_id, installation_id, provider) when revoked_at IS NULL, permitting historical token rotation. Index (user_id, revoked_at). Keep the token usable for push delivery and exclude from logs and normal API responses. A token can be reassigned to a new account only through an explicitly authenticated registration/rotation workflow that revokes stale ownership. Never route notifications using a token from another user. Preserve historical delivery references during revocation. These account-transition protections require future service logic.

### 13 notification_preferences

| Column | Type | Rules |
|---|---|---|
| id | uuid | PK, default random UUID |
| user_id | uuid | unique FK users.id |
| permission_requests | boolean | default true |
| turn_completed | boolean | default true |
| session_errors | boolean | default true |
| device_disconnected | boolean | default true |
| push_enabled | boolean | default false until permission/registration |
| desktop_enabled | boolean | default false |
| updated_at | timestamptz | default now |

One row per user. Missing row uses documented defaults. Device remote-answer consent remains separate. Notification consent does not authorize tools.

### 14 notification_deliveries

Channel enum: push, desktop.
Status enum: pending, processing, sent, failed, cancelled.

| Column | Type | Rules |
|---|---|---|
| id | uuid | PK, default random UUID |
| notification_id | uuid | FK notifications.id |
| push_token_id | uuid | nullable FK push_tokens.id, required for push |
| channel | notification_channel enum | required |
| status | delivery_status enum | default pending |
| provider_message_id | text | nullable |
| attempts | integer | default 0, nonnegative |
| next_retry_at | timestamptz | nullable, schedule future retry |
| lease_expires_at | timestamptz | nullable, worker claim timeout |
| error_code | text | nullable, sanitized bounded code |
| created_at | timestamptz | default now |
| sent_at | timestamptz | nullable |
| failed_at | timestamptz | nullable |

Check channel = push requires push_token_id; non-push must not link a push token. Processing requires a lease timestamp. Sent requires sent_at. Failed requires failed_at. Use partial unique (notification_id, push_token_id, channel) for push targets and a separate partial unique (notification_id, channel) for targetless delivery. Index pending/retry work (status, next_retry_at), processing leases, notification_id and push_token_id if needed. A browser SSE update reads the logical notification and does not require a delivery row. Do not represent provider acceptance as confirmed device receipt. The future dispatcher creates delivery rows in the same transaction as the notification, claims bounded work with a lease, retries safely and checks token ownership before sending. No general outbox table yet.

### 15 user_preferences

| Column | Type | Rules |
|---|---|---|
| id | uuid | PK, default random UUID |
| user_id | uuid | unique FK users.id |
| timezone | text | default UTC |
| log_retention_days | integer | default 30, allowed 1–365 |
| transcript_collection_enabled | boolean | default false |
| default_remote_control_enabled | boolean | default false |
| created_at | timestamptz | default now |
| updated_at | timestamptz | default now |

The retention range/default is a proposed initial setting, to be documented and revisited. Validate IANA timezone names at the API boundary later. The default preference does not override explicit device/run consent. No light-mode preference because Matka is dark-only.

## 4. Package structure

Keep the existing @matka/db connection code and build conventions. Use small coherent modules, for example:

packages/db/
  src/
    connection.ts
    index.ts
    schema/
      enums.ts
      users.ts
      devices.ts
      device-auth.ts
      sessions.ts
      transcripts.ts
      approvals.ts
      notifications.ts
      preferences.ts
      relations.ts
      index.ts
  drizzle/
    generated SQL migration files and metadata
  drizzle.config.ts
  test/
    schema.test.ts
    migrations.integration.test.ts

Reuse or adapt existing filenames. Keep dependency direction clear. Avoid table imports through the barrel from inside schema modules, which may create cycles. Use native column types and Drizzle's supported foreignKey API for compound/self references. Keep relation declarations separate from table definitions. Expose schema and relation types through deliberate package exports. Use the installed version's documented relation API. SQL foreign keys enforce relationships, while Drizzle relation declarations support the query API.

Update drizzle(pool, { schema }) or the equivalent documented initialization to include the resulting schema while preserving the tested connection retry, cleanup and typed return behavior. Infer select/insert types from the schema. Do not hand-maintain parallel row interfaces. Importing schemas or the package must never connect to Postgres.

## 5. Migrations and environment handling

- Add or extend drizzle.config.ts using the existing PostgreSQL dialect, correct schema entrypoint, migration directory and validated DATABASE_URL. Load the root .env consistently from the package working directory. Keep real credentials out of config source. Fail clearly if a migration cannot obtain required configuration.
- Expose root pnpm db:generate, db:migrate and db:studio scripts that delegate to @matka/db. Respect existing package naming and scripts. Do not start Studio automatically.
- Generate reviewed SQL through Drizzle Kit. If a constraint requires hand-written SQL, use a clearly tracked migration and make the schema agree where supported. Check in migration SQL and required journal/snapshot metadata. Never edit an already-applied migration. If any schema exists, generate an incremental non-destructive migration after inspecting it.
- Do not use drizzle-kit push, reset the database, drop volumes or run destructive changes against the developer's database. Use a dedicated disposable test database to prove migrations. Never point destructive test setup at the normal DATABASE_URL.
- Keep server startup, health behavior and CI functional. This task does not auto-run migrations on application import or startup. Migration execution is an explicit operator/development command.
- Document enum evolution, migration order and the forward-only recovery strategy. Reverting code alone does not automatically revert database migrations.
- Do not create rules, supervisors, analytics, generic outbox or other tables.

## 6. Acceptance tests

Use the existing Vitest environment. Keep pure schema/package tests separate from real PostgreSQL integration tests. If Docker or real Postgres is unavailable, run every independent check and report the exact blocker. Never replace a real migration test with an in-memory mock and claim equivalence.

Tests using a disposable PostgreSQL 17 database:
1. Migrate from an empty database. Confirm all 15 application tables, enum values, intended defaults, constraints and indexes. Distinguish migration metadata tables.
2. Rerun migrations. Confirm no duplicate data or schema changes.
3. Generate again without schema changes. Confirm no unexpected migration diff.
4. Reject a duplicate Clerk user and duplicate machine for the same user. Allow different owners with separate registrations.
5. Reject invalid credential digest duplication, expiry ordering, invalid authorization state and consumed requests missing approval/device/timestamp. Reject a compound device/owner mismatch. Verify active human-code collisions are prevented and terminal codes are handled as designed.
6. Store two independent tracked sessions in the same folder or with the same native conversation ID under separate run IDs. Reject invalid event FK, nonpositive sequence, duplicate event ID and duplicate (session_id, seq).
7. Reject a transcript parent or tool output reference belonging to another session. Reject a pending input linked to another run's tool, and a notification linked to another run's event/request. Verify valid compound references.
8. Reject invalid pending-input states, missing answer facts, acceptance after expiry, negative delivery attempts and handoff without receipt. Verify valid saved-answer-before-delivery, received, and handoff states. Verify a cancelled/expired input cannot be considered deliverable even if an earlier answer remains on record. Do not claim the schema alone implements first-answer-wins.
9. Verify notification deduplication, separate deliveries for multiple phone tokens, invalid channel/token pairs, lease requirements, retry metadata and one preferences row per user. Verify soft-revoked device and token history remains referentially valid.
10. Verify bigint values round-trip without precision loss, jsonb typed sample payloads and timezone-aware timestamps. Ensure no live credentials are used.
11. Test import of @matka/db schema without env credentials or opening a connection. Exercise the existing connection API with the schema included and confirm startup/shutdown behavior has not regressed.

Add test fixtures or documentation that distinguish enforced DB invariants from future service-level invariants: owner-scoped authorization, cross-table recipient ownership, input validation, redaction, consent, retention, dedup conflict comparison, atomic first-answer-wins, notification eligibility, reconnect reconciliation and push token/account rotation. Foreign keys alone do not prove authorization.

## 7. Documentation and final verification

Create docs/database-schema.md with:
- Full 15-table data model and each table's responsibility.
- Enum values, PKs, FKs, unique constraints, critical indexes, nullability and defaults.
- A compact Mermaid or Eraser ERD using the actual schema.
- An explanation of Clerk user ID vs internal user ID, machine ID vs device ID, native agent session ID vs tracked run ID, event sequence and pending input ID.
- Connection/migration commands, local environment assumptions and retention recommendations.
- Clear distinction between database-enforced constraints and service rules still to implement.

Update docs/build-progress.md. Record any deliberate differences from the previously agreed design, checks executed and actual results. Do not renumber the original roadmap.

Run frozen install, formatting, lint, typecheck, test, build and pnpm check. Run integration migrations against a disposable database if available. Validate the development commands, review generated SQL and inspect the diff for secrets, accidental destructive DDL, duplicate indexes or unrelated edits. Update graphify according to AGENTS.md.

Finish with a table of all 15 implemented tables, migration paths, commands to run locally, tests and actual results, and unresolved issues. Do not commit, push or deploy.

Stop after schema and migration implementation. Clerk middleware, device pairing endpoints, CLI authentication, monitoring, remote approvals and notification delivery implementation belong to subsequent tasks.
