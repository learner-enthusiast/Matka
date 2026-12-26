# Codex execution prompts — Matka extension

Place all six numbered Markdown files in the local repository (prefer plan/ or the existing plan directory; use exact discovered paths). Keep previous implementation and plans. Run one prompt at a time. Do not send all at once; review each report, resolve blockers, approve any required additive schema changes explicitly before advancing.

## Prompt 0 — Audit and master-plan update

    Read Matka-Extension-00-Architecture-and-Roadmap.md and all applicable AGENTS.md.
    Inspect the actual local Matka implementation, existing Matka-Codex-Plan.md,
    build-progress, agent-capabilities, schema, device pairing, hooks, HTTP
    ingestion, device WebSocket, web/mobile, MCP and tests.

    Matka is already implemented through MCP according to me. Do not rebuild
    existing features. Treat the checkout as authoritative. Reconcile the
    new extension with what actually exists.

    Update the existing master plan additively with E01–E23 and references to
    the five phase documents. Preserve original task numbers and history.
    This revision supersedes hybrid and split HTTP-upload/WSS designs.
    Explain the changed decisions: optional private tmux-managed runtime;
    separately consented continuous terminal capture; one bidirectional WSS
    per authenticated running daemon, even with zero sessions; all
    operational logs/events/commands/ACKs over WSS (auth/pairing and
    authorized human APIs stay HTTP-compatible); local hooks plus tmux;
    SQLite durable spool, Redis/BullMQ pull workers, command transactional
    outbox, LISTEN/NOTIFY plus authorized cursor-based realtime; secure
    TLS HTTP Upgrade with bearer device token validated before 101;
    eligibility for unsolicited prompts; no inbound webhook, polling,
    daemon SSE, automatic tunnel or systemd.

    Map dependencies, existing schema reuse and any proposed minimal additive
    migrations. Do not alter the database schema without my approval.
    Run baseline applicable quality checks, document exact results, and
    identify real live-agent prerequisites. Do not implement extension code
    during this audit. Do not commit, push or deploy. Stop and report.

## Prompt 1 — Managed runtime

    Read Matka-Extension-00-Architecture-and-Roadmap.md,
    Matka-Extension-01-Managed-Runtime-and-tmux.md, the updated master plan,
    relevant AGENTS.md, build progress and agent capabilities completely.

    Implement E01–E04 sequentially. Preserve the existing hook-only workflow,
    auth, device pairing, schema, HTTP, WebSocket and MCP.
    Build one daemon per local device/profile with safe ownership, private
    tmux-managed daemon and agent sessions, matka --detach, matka run claude,
    matka run codex, exact attach/stop, shared Ink/direct registry and safe
    optional platform-specific tmux packaging. Reuse compatible installed
    tmux; no sudo, unverified downloads or global configurations.
    Protect simultaneous starts, foreground-to-detached handover, session
    identity and SSH detach. Keep socket lifetime owned by the daemon,
    not agent count/attached UI; implement the new policy in Phase 03.
    No terminal upload or remote injection yet.

    Run the phase tests plus existing repo checks, update progress and
    capability docs, distinguish actual tmux/agent tests from fixtures.
    No database changes without approval, commit, push or deploy.
    Stop after E04.

## Prompt 2 — Logs

    Read Matka-Extension-00-Architecture-and-Roadmap.md,
    Matka-Extension-02-Terminal-Logs-and-Ingestion.md, Phase 01 evidence,
    master plan, AGENTS.md and existing log protocol/schema.

    Implement E05–E08 sequentially. Distinguish structured hooks, native
    transcripts and separately consented managed terminal output. Capture
    safely, implement bounded durable SQLite spooling and stable WSS-ready
    batches, separate acceptance/persistence deadlines (5s/30s), capped
    jittered retry with escalation after 5 failures but no deletion before
    durable ACK, reconnect reconciliation and explicit backpressure. Add
    Redis Docker + typed queue package + pull log worker, configurable
    concurrency/bulk DB writes, atomic durable batch receipts,
    exact stream/run ownership, idempotent persistence and authorized
    pagination/retrieval. Preserve current hook uploads and approvals.
    Do not capture keystrokes or claim exact visual output after redaction.
    If persistence needs a schema addition, propose it and ask first.
    Test actual terminal markers, PostgreSQL, privacy, split bytes, outages,
    races and cross-tenant isolation. Update documentation and run checks.
    Test real Redis/DB, both ACK losses, crash windows and queue overload.
    Integrate real WSS in phase 03, not a new HTTP upload. No remote
    typing, commit, push or deploy.
    Stop after E08.

## Prompt 3 — Secure persistent WebSocket delivery

    Read Matka-Extension-00-Architecture-and-Roadmap.md,
    Matka-Extension-03-Hybrid-Delivery-Transport.md, previous evidence,
    master plan and existing device auth, DeviceSocket and decision services.

    Implement E09–E13 sequentially. All daemon operational logs, events,
    commands, acknowledgments and sync use authenticated WSS; keep existing
    pairing/human API. Integrate Phase 02 queue workers and durable ACK
    retry protocol. Add shared command ingestion/delivery queues, atomic
    command+outbox transaction and reliable relay; offline commands stay
    pending in DB, no blocked worker or tight loop. State distinguishes
    queued/committed/delivered/applied. Add one durable pipeline with
    one outbound WSS per authenticated running device daemon, even
    when no session is tracked or asking for input. Use existing opaque
    device token in Authorization: Bearer on TLS HTTP Upgrade; verify
    credential, device, scope, expiry and revocation BEFORE returning 101.
    Never upgrade first and authenticate later; no tokens in query/logs.
    Implement heartbeat/watchdog, capped exponential backoff with jitter,
    fresh authorization and durable sync on reconnect, connection fencing,
    dedupe, retries, expiry and active revocation. No idle/sessions-based
    disconnect. Only shutdown/logout/revocation or failure closes it.
    No direct callbacks, polling, daemon SSE, tunnels or public listener.
    Preserve schema unless I approve an additive migration.
    Test real TLS HTTP Upgrade/WSS/DB, invalid credentials rejected before
    upgrade, zero-session idle, cross-device isolation, stale generations,
    reconnect storm, token leakage, ACK deadline/retry, Redis/worker crash,
    transactional outbox and offline durable delivery. Update docs
    and run checks.
    Do not enable native unsolicited prompts, commit, push or deploy.
    Stop after E13.

## Prompt 4 — Remote control, MCP and UI

    Read Matka-Extension-00-Architecture-and-Roadmap.md,
    Matka-Extension-04-Remote-Control-MCP-and-Interfaces.md, current
    capability matrix, MCP implementation and previous phases/evidence.

    Implement E14–E18 sequentially. Verify actual installed Claude Code
    and Codex capabilities using official docs and isolated live sessions.
    Implement safe typed new prompts to an exact eligible live session,
    separate from existing approvals. Prefer supported native interfaces;
    optional tmux submission only if explicit consent, exact live target,
    verified prompt state and exclusive input safety are proven. If not,
    leave unsupported. Never send raw keys or text to shell/permission
    dialogs, bypass native safety, or blindly retry uncertain effects.

    Extend existing MCP scopes/services and audit without privilege bypass.
    Extend Ink and current web/mobile/desktop as implemented, with
    structured machine activity, separate authorized per-run terminal
    stream, prompt/decision statuses, dark design and useful accessibility.
    Add PostgreSQL LISTEN/NOTIFY commit hints and authorized WSS client
    subscriptions, cursor backfill/gap recovery, no public streams or
    per-client polling. Native hooks plus tmux remain local.
    Preserve existing schema unless approved, authenticate every operation,
    and test real target/sibling separation and UI recovery.
    Run applicable checks and update docs. No commit, push or deploy.
    Stop after E18.

## Prompt 5 — Comprehensive verification

    Read all Matka-Extension-00 through 05 phase documents, especially
    Matka-Extension-05-Verification-and-Release-Gate.md, plus master plan,
    AGENTS.md, capability matrix and build-progress.

    Execute E19–E23. Use my local hardware and Docker for isolated temporary
    tests. Run more than 10,000 distinct meaningful automated cases, target
    12,000 initially in batches of 250–500, max 1,000,000 case attempts.
    Do not inflate counts with repeats or empty assertions. Test properties,
    Redis/BullMQ workers, SQLite spool, database, security, hooks, terminal
    logs, ACK retry thresholds, real WSS, queue saturation, outbox crash,
    database notification/cursor replay, routing,
    MCP, UI and edge cases using reliable official internet references.

    Run actual Claude Code and Codex sessions locally with Matka foreground
    and detached, same-folder concurrent sessions and multiple separately
    paired logical devices/users. Check real hook and terminal output from
    native process to local CLI to DB to dashboard. Send actual safe test
    answers and unsolicited prompts from dashboard/MCP to exact native
    sessions when supported, verify sibling isolation and actual receipt.
    Exercise secure WSS upgrade, one socket per running daemon, failure
    recovery, 100–1,000 simulated sockets within available hardware limits,
    detached SSH-like scenario,
    real Clerk dev login if credentials available, and actual mobile UI if
    implemented. Separate real experiments, fixtures, mocked auth and
    unverified external VPS/physical devices. Ask before paid calls,
    schema changes or privileged operations.

    Fix root causes as failures appear, add regressions and rerun affected
    batches before proceeding. Clean only owned temporary resources after
    each batch. Preserve sanitized reproducible evidence and exact counts.
    Run all repository checks and update master, capability matrix,
    architecture, progress and verification reports. Mark unsupported/
    blocked features honestly; do not claim production readiness until
    release criteria actually pass. Do not commit, push, publish or deploy.
    Stop with final verification report.
