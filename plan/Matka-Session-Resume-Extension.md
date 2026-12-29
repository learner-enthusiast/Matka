# Matka — incremental native session resume and monitoring continuity

## 0. Starting point and scope

The previous Matka architecture update and extension are already implemented, as reported by the owner. This is a new, narrowly scoped follow-up feature, not a request to execute E01–E23 again. Inspect the current repository and applicable AGENTS.md, existing implementation, capabilities, migrations and build-progress; use the actual source as authoritative. Reuse the existing daemon singleton, manual hook integration, managed tmux runtime, WebSocket connection, durable queues/spool, backend persistence, authorization, dashboard/MCP access and tests. Do not redesign, reinstall or reimplement those features. Do not run the earlier large verification campaign; run targeted new tests and relevant existing regressions. Any earlier plan wording suggesting a new Matka session/run on resume is superseded by this document.

Goal: allow a user to resume by original native Claude Code or Codex session ID, with Matka enabled in manual mode, managed foreground mode or managed detached mode, regardless of whether Matka monitored that conversation in the past. Continue the same existing Matka history when already tracked.

## 1. User-facing behavior

Proposed CLI, aligned with existing command conventions (verify the actual CLI and native installed versions before implementation):

```bash
# Hook-only, direct native foreground process
matka resume claude <native-session-id> --manual
matka resume codex <native-session-id> --manual

# Managed attached
matka resume claude <native-session-id>
matka resume codex <native-session-id>

# Managed background (existing private tmux runtime)
matka resume claude <native-session-id> --detach
matka resume codex <native-session-id> --detach
```

Also support direct native resume through existing manual setup/activation with either foreground or detached Matka daemon:

```bash
claude --resume <native-session-id>
codex resume <native-session-id>
```

Use native provider resume, not prompt reconstruction, fork or a brand-new conversation. Explicit Matka resume authorizes tracking for the verified target starting at activation; direct native resume should support the existing explicit Matka activation mechanism. Respect consent, original provider profile, workspace/cwd and permissions. Do not re-enable remote control, raw capture or upload outside existing consent scopes. No implicit historical backfill.

If the native session is already running, attach to the exact existing Matka-owned managed process when appropriate, or report the live external process and use the existing manual activation path; never create a duplicate. Distinguish agent attach from conversation resume. A missing/invalid ID, wrong profile, unsupported provider, missing local history or failed resume must not silently create a new conversation or mark a session live. Detach/attach, singleton and security behavior remain unchanged.

## 2. Identity, continuity and persistence — mandatory contract

| Scenario                                               | Required result                                                                                                                         |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| Native conversation was previously tracked             | Reopen the exact original Matka session/run; append to its existing logical log history/storage; retain previous logs and original IDs. |
| Native conversation existed but Matka never tracked it | Create its first Matka session association and begin live ingestion at verified activation.                                             |
| Matka was disabled for part of conversation history    | Resume existing history, mark coverage gap; optionally import supported transcript records with consent.                                |
| Live session already exists                            | Attach or report verified existing target; no duplicate process/session.                                                                |
| Same resume request/handshake/event delivered again    | Idempotent result; no duplicate session, no duplicate logs.                                                                             |

Persist the **original native conversation/session ID** (distinct from the Matka ID). Use an atomic unique lookup/get-or-create scoped to verified owner, device, provider and local provider profile, with the original native ID as the conversation-level idempotency key. Reuse any existing identity mapping and stable IDs; do not introduce redundant fields or tables if the current implementation already supports this. The native ID alone is not globally unique and is not an individual log/event idempotency key. Never identify a session by cwd, PID, label or “last session” alone.

For previously tracked sessions, keep the exact same Matka session ID, original run ID, one dashboard entry, existing logical log storage and historical records. Reopen its lifecycle state only after verified native identity handshake and append new events; never allocate a second user-visible Matka run, session, chat, log collection or history for a resume. Preserve creation time and update current activity/resume time. Add a resume lifecycle marker and any coverage gap. A terminal stream may have reset markers at process boundaries, but the user-visible timeline remains continuous.

Internally rotate an execution-generation/fencing token per actual process incarnation as needed; this is metadata, not a new Matka session/run. Existing attach, prompt, permission, live-routing, pending-command and native-waiter logic must reject old generations; historical valid already-captured batches may finish persistence under existing consent/retention rules but cannot mutate the live state or trigger actions. Use stable event IDs and generation/stream offsets, durable ordering/cursor and existing ACK/deduplication semantics; never overwrite earlier logs, reset global history sequence or lose a committed event. Reconnection/repeated hook delivery must not create a second runtime generation for the same actual process.

For legacy records lacking a provable native-ID mapping, inspect existing stored metadata and safely backfill only exact verified associations; do not merge by fuzzy inference, cwd or timestamps. Flag ambiguous records for resolution rather than guessing. Preserve existing session IDs, logs and permissions. If schema/index changes are necessary, present the smallest additive migration, collision checks, safe backfill and rollback plan, and request approval before implementing the migration (per the existing project's change rules). Finish unaffected work.

## 3. Historical transcript import — capability-dependent

Tracking must work even when there is no historical import capability.

Default for a previously never-tracked session: start live logs at Matka activation. Do not read/upload unrelated native histories or manufacture missing logs. A partial gap in previously tracked history is also explicitly visible.

Investigate supported local/provider transcript or thread history interfaces for each agent and installed version. Where possible, offer a separately explicit per-conversation option to import the available earlier transcript with clear range, source, privacy controls and bounded size. Import only authorized, readable, sanitized supported conversation records; do not collect hidden reasoning, credentials or unrelated sessions. Use the existing durable pipeline and access rules. Label historical records separately, preserve available original timestamps/provenance, maintain gaps, deduplicate overlap with existing live logs and repeat imports, and never turn imported records into active permission requests or command executions. Historical import and raw terminal replay require distinct consent; a resumed TUI can show old messages again, so do not imply they were newly observed when originally produced. Raw terminal bytes, original hook events and other historical data not actually retained cannot be recovered reliably. If a provider does not expose supported history or identity is unprovable, report that clearly; continue live monitoring. No new transport or storage architecture.

## 4. Incremental implementation steps

1. Audit the actual CLI/adapter resume path, native start/resume hooks, current session lookup, session lifecycle, event identity, logs, cursors, command generation checks and dashboard query. Record actual files/packages and versions. Confirm scope and migration preconditions.
2. Add the small shared resume entry point and provider-specific validated native argv integration. Reuse manual and managed launchers, daemon singleton, existing attach and foreground/detached paths; test native identity and failure handling.
3. Extend existing session registry/backend identity and persistence to atomically reopen the same existing session/run, or first-register an untracked native conversation. Ensure correct current generation, dedupe, durable append, single history and existing WebSocket/queue/ACK integration. Handle verified legacy mapping without losing old logs.
4. Update current session detail/list and CLI status only where needed to show resumed/active state, resume marker, historical coverage and terminal reset without duplicate entries. Existing web/mobile/MCP readers should continue using the same session ID and authorized log history. Do not add remote dashboard/MCP relaunch as a new capability unless separately requested.
5. Add optional transcript import only where verified, and targeted tests/brief capability documentation. If unsupported document the limitation rather than blocking core resume.

## 5. Required targeted test/acceptance matrix

Run automated unit/integration tests and targeted real Claude/Codex smoke tests where installed and authorized. Cover both providers, with manual/native activation under foreground and detached daemon, wrapper manual, managed attached and managed detached:

- Previously tracked conversation: create it, capture unique old event, stop, resume exact native ID, capture unique new event; assert same existing Matka session and original run ID, one session/dashboard row, original log unchanged and new log appended to the same history, native conversation context retained, correct active state and cursor catch-up.
- Never-tracked conversation: create and end it without Matka, resume with Matka, assert first association, correct native ID, capture from activation, no prior unintended upload.
- Previously tracked but paused/untracked interval: same history plus explicit gap; no accidental retrospective capture.
- Repeated resume, duplicate hooks/handshakes, concurrent same-ID attempts, daemon restart, WSS disconnect/reconnect, lost ACK and durable spool replay: stable IDs, no duplicate log/session or process, old valid history only, stale actions rejected.
- Wrong/unknown IDs, wrong provider/device/profile, same cwd different sessions, missing history, agent launch/resume failure and already-live process: no false activation, no new fallback session or cross-session access.
- Terminal process reset: no wrong terminal state, one user history; attach/detach existing managed mode still works.
- Optional historical import: opt-in versus default disabled, bounded supported records, privacy, malformed/unsupported history, partial coverage, repeat import and live-overlap dedupe. No historical fake hooks/terminal output or pending commands.

Run applicable existing lint/typecheck/test/build and regressions around current manual/managed launch, existing session history persistence, auth, WSS, remote commands and dashboard/MCP reads. Use isolated test data; do not change user's actual native histories, global hooks/config or existing live processes. Obtain approval before paid or quota-consuming live calls where required. Report true live vs fixture tests separately. No need to repeat full old architecture rollout/testing campaign. Record tests, observed results, capability gaps, migrations and remaining blockers in existing progress docs. No commits, pushes, publishing or deployment unless explicitly requested.

## 6. Codex execution prompt

Read this document completely and follow AGENTS.md. Matka's previous architecture and extension are already implemented. Implement **only** this incremental native session-resume feature on the current working codebase. Do not rerun E01–E23, recreate infrastructure or rewrite existing phases. Treat the prior implementation as the baseline; inspect it and make minimal compatible changes. The central invariant is that a verified resume of the same original native Claude/Codex ID reopens the exact existing Matka session/run and appends new logs to its existing history, not a second run. A prior untracked conversation can also be resumed and first registered. Support manual, managed attached and managed detached modes with existing daemon and launchers. Keep execution-generation fencing internal, preserve log history and existing consent. Historical import is separate opt-in and capability-dependent. Implement the steps and targeted tests in this document, stop only for actual blockers/required approval, and report exact files changed, real verification evidence and limitations. Do not change already-completed unrelated functionality.
