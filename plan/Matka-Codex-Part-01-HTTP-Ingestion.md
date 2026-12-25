# Matka — Part 01: authenticated HTTP ingestion and durable session logs

## Mission
Connect the verified local agent hooks and daemon to the existing backend. Deliver real, consented session lifecycle events reliably to PostgreSQL. This is the prerequisite for remote intervention and dashboard work. Do not start mobile development.

## 0. Establish the baseline
- Read AGENTS.md, docs/build-progress.md, docs/agent-capabilities.md, existing task documents, package manifests, migrations, schema, auth middleware, CLI registry and daemon code. The local checkout is authoritative. Record git status and preserve uncommitted user work.
- Confirm Tasks 05–16 genuinely exist and pass. Do not replace the existing Clerk/device pairing, DB package, Drizzle schema, daemon, hook installers or Ink CLI. If a dependency is missing, report the gap and implement only the prerequisite consistent with the established plan.
- Verify installed Claude Code and Codex versions against official hooks docs. Inventory every hook event, payload schema, lifecycle behavior, ability to block/resume, timeout and supported output. Never assume the two agents have identical semantics. Unsupported events are explicit capability flags, not fake implementations.
- All application/protocol code in strict TypeScript. Follow existing package manager and repository conventions. Retain Hono/tRPC if present, the existing model/router/controller/middleware/service layout, centralized errors and asyncHandler wrapping controllers. Use Winston for structured app logs and Morgan for HTTP access logs as already integrated. Avoid framework rewrites. Keep the DB schema and migrations intact; if a genuine invariant cannot be represented, stop and propose the smallest migration for approval.

## 1. Shared event contract and identity
- Use the existing shared protocol package, versioned Zod discriminated unions and inferred TS types. Reject unknown keys, invalid version/type, malformed UUID, invalid date, overflowing bigint, unexpected nested fields and oversized input.
- Distinguish authenticated Clerk user, paired device, native agent session ID, Matka tracking-run ID, event ID, sequence, and intervention request ID. A new tracking run cannot impersonate another run. Never identify a session using project path, PID, hostname or displayed title alone.
- One device may have many concurrent Claude/Codex sessions, including multiple sessions in one directory. Test native session resumption and PID reuse. Include adapter type and run generation in routing checks.
- Use positive bounded sequence as canonical decimal text on wire, bigint in PostgreSQL. Stable UUIDs, UTC timestamps, retry-safe serialization. Define lifecycle transitions consistent with observed hooks: working / waiting for input / idle / ended and separate tracking-ended state. Do not infer native session ending from a disconnect.
- Log only deliberately allowed, sanitized hook metadata by default. Record hook type, session/run, timing, status, safe tool category, result or error category, and event provenance. Keep native prompt text, tool arguments/results, source files, secrets, paths and transcripts private unless an explicit later content-sharing policy authorizes them. Never upload unredacted hook input. Clearly label what is not captured. Do not claim complete conversation history from hooks that cannot provide it.

## 2. Per-session consent
- Maintain local tracking disabled by default. Explicit local CLI action or verified per-session agent setup enables local monitoring only for that run.
- Do not treat agent-generated text or arbitrary submitted prompts as proof of user consent. Provide an explicit Matka CLI cloud-sharing action (e.g. sync enable <run-id> or an explicit opt-in to track). Clearly show destination, machine, session and data categories before sharing. Never enable every session on login/setup.
- Cloud consent and remote intervention permission are independent; remote intervention stays disabled until Part 02 and deliberate opt-in. No historical backfill on opt-in unless explicitly requested. If enabling mid-run, initialize a fresh cloud run with sequence 1 and a current snapshot. Preserve local identity mapping.
- Untrack, revoke consent or logout cancels unsent delivery and isolates/purges local queue according to stated policy. Cancel in-flight requests where possible; already committed events cannot be recalled by local cancellation. Mark an already-known cloud run as tracking-ended via an idempotent metadata-only operation where supported by existing schema, without backfilling discarded gaps. If offline, show last observed state and make uncertainty clear.
- Account/origin/device change must never leak queued data to another account. Pause on credential expiry or revocation. Never store raw device tokens in the event queue.

## 3. Local durable outbox
- Reuse existing daemon persistence or add a local SQLite outbox with restrictive filesystem permissions and isolated account/server/device namespace. This is not a central DB schema change.
- Atomically allocate sequence and persist each consent-approved event before it is eligible for upload. One uploader per daemon, reused across all sessions. Bound queue bytes, size, retention, concurrency and retries. Report backpressure and permanent failures. Do not silently drop records and create sequence holes.
- Persist stable IDs, normalized payload, retry state and acknowledgement status. On crash, power failure, network loss or lost response, replay only records still authorized to share. Define conservative consent continuity after restart; pause if uncertain.
- Use authenticated outbound HTTP, explicit base URL, bounded request timeout, exponential backoff with full jitter and Retry-After where applicable. Never follow a redirect with a device credential to an untrusted origin. Wake uploader on new data, not an always-open socket.
- Suggested starting limits: max 100 events / 256 KiB per batch, bounded per-device throughput. Document measured limits, not promises.
- CLI status/doctor display online state, queue depth, oldest age, last acknowledgement, blocked runs, consent and auth failures without exposing tokens or sensitive inputs.

## 4. Backend ingestion
- Implement typed POST /v1/events or equivalent existing versioned route. Explicitly apply device authentication to the ingestion route. Human Clerk tokens are not device credentials. Device and owner identity come only from verified auth, never request body.
- Validate before writing. Reuse DB models/transaction executor and existing sessions/events tables. In a transaction verify current device credential and owner, serialize competing writes for a run, require first seq=1 and contiguous subsequent seqs. Use database constraints and appropriate consistent locking order for creation, retries and revocation. Commit the event and derived session projection atomically.
- Same event ID + same run/seq + same canonical content is an idempotent duplicate. Same ID with changed content, cross-run ID, or same run/seq with conflicting event is a conflict. Reject cross-device/session ownership; never overwrite. Gaps are retryable, permanent conflicts block dependent events rather than skipping them. Enforce lifecycle invariants and distinguish native ended from tracking-ended; exact old duplicates remain safe after terminal state.
- Support distinct per-event outcomes (accepted, duplicate, retryable, rejected), or documented atomic per-run batch semantics with deterministic results. A successful acknowledgement means PostgreSQL committed. Ambiguous HTTP failures must safely replay. Server sets receivedAt; retain occurredAt and sequence separately.
- Standard central errors and request IDs, bounded bodies before parsing, auth-aware rate limits, sanitized structured logs, status metrics and audit correlation. Avoid logging credentials, raw headers, request bodies, prompts and sensitive paths. Ensure failure logs do not leak the content they reject.
- Protect device revocation, logout and credential rotation. Test race conditions around revocation and in-flight writes. Do not implement a public daemon endpoint, always-on WebSocket or push notification here.

## 5. Part 01 acceptance
- Real disposable PostgreSQL with existing migrations, real HTTP server on allocated localhost port, real local persistence and authenticated device credentials. Test live committed rows against normalized adapter events, seq ordering, duplicates, foreign ownership, invalid payload, server restart, lost acknowledgement, daemon crash, queue recovery, offline reconnect, logout and consent withdrawal.
- Start local Matka CLI and two genuine supported agent sessions in the same test workspace when available. Trigger safe read/write/test operations in an isolated project, enable tracking on one, compare observed hooks, local journal, network records and DB rows; prove untracked session has no cloud records. Add both agents to live integration where installed. Label scripted fixtures and simulated providers separately. Do not use actual private project data.
- Run all applicable repo checks, integration suites without silent skips and document actual versions, test counts and limitations. Update docs/build-progress.md and architecture/protocol docs. Stop Part 01 after HTTP ingestion passes. Part 02 contains remote intervention, web UI and the full 10k+ gate.

## Engineering references
Verify against installed versions; read and document applicable sections before implementation.
- Claude Code hooks: https://code.claude.com/docs/en/hooks
- Codex hooks/docs: https://developers.openai.com/codex/ (locate current official hooks reference and pin version)
- PostgreSQL locking: https://www.postgresql.org/docs/current/explicit-locking.html
- SQLite atomic commit: https://www.sqlite.org/atomiccommit.html
- HTTP semantics: https://www.rfc-editor.org/rfc/rfc9110.html
- OWASP authorization: https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html
- OWASP REST assessment: https://cheatsheetseries.owasp.org/cheatsheets/REST_Assessment_Cheat_Sheet.html
