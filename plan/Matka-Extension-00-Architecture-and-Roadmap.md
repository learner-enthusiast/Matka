# Matka extension — architecture and roadmap (WebSocket-only, durable queues and realtime revision)

This revision supersedes both the hybrid design and the later split HTTPS-upload/WSS-command design. Every authenticated running daemon maintains one outbound secure WebSocket for its entire running lifetime, even with zero tracked sessions. All daemon operational events, logs, commands, acknowledgements and synchronization travel over WSS. Keep local hooks plus private tmux (Option A), not HTTP event uploads. Existing HTTP login/pairing, human/MCP APIs and historical retrieval remain. Preserve all unrelated extension requirements.

## Status and intent

This is an incremental extension to the existing Matka TypeScript monorepo, not a rewrite. The owner reports that Matka is implemented through MCP integration and testing. The local checkout, its AGENTS.md files, installed versions, current schema, capability matrix, and build-progress log are authoritative. This plan does not certify the current implementation.

The new product goal: Matka should work both as a lightweight hook-based agent monitor and as an optional remote-control terminal for long-lived Claude Code and Codex sessions on laptops and VPSs. Keep the existing Clerk authentication, opaque device pairing credentials, local hooks, per-session tracking, existing ingestion business rules (adapt to WSS), remote decisions, notifications, MCP authorization and frontend behavior that are actually implemented.

## Read first and reconcile

Find the existing Matka-Codex-Plan.md (including under plan/ or docs/), docs/build-progress.md, docs/agent-capabilities.md, MCP plan, existing transport implementation and test reports. Read all applicable AGENTS.md. Identify the actual package layout, backend framework, existing outbox/decision tables and daemon singleton mechanism. Do not impose an alternate framework or invent source paths.

Use strict TypeScript, typed schemas at boundaries, existing pnpm workspace conventions, centralized errors and async controller handling, model/router/controller/middleware/service separation where supported by the existing framework, Winston application logging and Morgan HTTP logging if already adopted. Preserve Drizzle schema and migrations by default; never silently rewrite migrations. If missing persistence makes a requirement impossible, write the smallest additive migration proposal, with rollback and indexing implications, and stop that affected portion for approval. Complete unrelated work. Keep secrets out of Winston, Morgan, terminal logs and diagnostics.

Before implementation, update the master plan with an extension section and link these phases. Do not renumber original tasks, erase historical decisions/results or mark new work complete. Cross-reference old tasks for daemon setup, session ingestion, transcript, transport, idle input and MCP. If original numbering matches the earlier plan, likely references include 22, 24–26, 29–33, 38, 41 and 44–45; verify locally rather than blindly editing. Explain the following limited supersessions:

- Optional tmux-managed execution and explicitly consented terminal capture are now allowed; unmanaged hooks still do not require tmux or terminal injection.
- Both directions of daemon operational messaging use only outbound WSS. There is no inbound HTTP receiver, webhook registration, direct endpoint, tunnel or transport selection. Never expose privileged local IPC.
- One authenticated WebSocket per device remains open from daemon startup/login to daemon shutdown/logout, regardless of session count, tracking state or pending questions. Network/authorization failures are handled through reconnect/revocation, not normal idle closure.
- No production systemd setup, automatic tunnels, inbound firewall changes, daemon polling or daemon SSE. Replace daemon HTTP event uploads with typed WSS frames; retain pairing/auth HTTP and authorized human/MCP APIs. Browser, desktop and mobile live updates use an authenticated WSS gateway and durable cursor catch-up.

## Architecture

    Local agent hooks + private tmux --> Matka daemon --> SQLite outbox
               native agent <---------- SQLite command inbox
                                           |
                              one authenticated bidirectional WSS
                                           |
                                  Matka WSS gateway + API
                  /                        |                        \
       log/event ingestion queue   command ingestion queue     delivery queue
                  |                        |                        ^
            pull log workers       persistence worker               |
                  |                        |                  outbox relay
                  +------------ PostgreSQL transaction -------------+
                                           |
                                    commit notification
                                           |
                              authorized realtime gateway
                                           |
                               web / mobile / desktop (WSS)
                               MCP (same authorized services)

    All daemon operational traffic uses WSS. Human/MCP HTTP APIs and auth stay.
    Queues are shared; device/session identity selects the live target.

Two independent flows:

1. Machine to backend: persist sanitized events locally in SQLite before sending a bounded WSS batch; gateway validates and queues it in Redis/BullMQ; pull workers commit PostgreSQL; send BATCH_PERSISTED over WSS only after commit. BATCH_ACCEPTED confirms queue acceptance only. Missing acknowledgement schedules retry of stable batch/event IDs with capped backoff and jitter; never delete uncommitted local events. Reconnect reconciles pending batches.
2. Backend to machine: authenticated user/MCP command ingestion queue -> persistence worker atomically commits command and transactional delivery outbox -> relay wakes shared delivery queue -> delivery worker routes to authenticated device socket. Recommend persisting a small command synchronously before returning a durable acceptance if API contract allows; queue-first UI must distinguish queued from persisted and keep an idempotent pending submission until persisted. No receipt of application success until native verified outcome. Offline commands remain durable and resume on reconnect; no worker blocked waiting for device.
3. Clients: PostgreSQL is authoritative. Start with transactional LISTEN/NOTIFY signals (IDs/cursors only; not a durable stream) and Matka's authorized WSS realtime gateway. Subscribe only to allowed sessions; backfill by durable cursor after connect, listener failure or gaps. Evaluate true WAL CDC (Supabase Realtime/Debezium) later if measured needs justify it. Do not add another platform now.

Identity: use existing immutable owner/user, device and Matka session IDs. Native agent session ID and managed run ID/generation bind to the session. Authentication derives owner and device from verified credentials; identifiers in request bodies are routing hints, not proof. A project path, terminal title, PID or pane index by itself is never identity.

## Runtime modes and proposed CLI contract

Adapt exact command names to the existing shared registry, document changes, and preserve old aliases.

| Command                   | Expected behavior                                                                                                                   |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| matka                     | Interactive Ink UI showing machine activity; reuse the singleton daemon; if none exists start an explicitly foreground-owned daemon |
| matka --detach            | Start or select a background daemon hosted under private tmux; return terminal promptly                                             |
| matka run claude          | Start/reuse detached daemon, create one isolated managed Claude run and attach                                                      |
| matka run codex           | Same daemon, separate managed Codex run                                                                                             |
| matka run claude --detach | Start managed agent without attaching                                                                                               |
| matka attach SESSION_ID   | Attach exact owned live managed run                                                                                                 |
| matka sessions            | List managed/unmanaged sessions and truthful capability/status                                                                      |
| matka daemon status       | Show process, mode, health, transport and queue status                                                                              |
| matka daemon stop         | Stop daemon only; explicitly warn what monitoring/control is lost                                                                   |
| matka stop SESSION_ID     | Explicitly stop exact managed run, with confirmation where appropriate                                                              |
| matka transport status    | Show WSS authentication, liveness, reconnect state, and last successful delivery                                                    |

External Claude/Codex sessions: continue existing explicit per-session activation (for example /matka start or a Codex skill invocation only where actually supported). If user launches agents manually, they can keep the foreground Matka terminal open or use a detached daemon. Hook-only mode shows structured events and supported transcripts, not an invented raw terminal stream. If a plain Matka UI attaches to a detached daemon, closing the UI must not kill it. Closing SSH should not end detached managed runs; host reboot/process crash is a separate limitation, not automatic resurrection.

## Delivery policy

The daemon initiates outbound WSS as soon as it is running with a valid paired device credential. It maintains exactly one logical active connection per registered device/profile, regardless of whether there are zero, one or many tracked sessions or questions. A fresh unauthenticated daemon stays disconnected until login/pairing. Never open a socket per agent or close merely because an agent or machine is idle. Foreground and detached daemons follow the same policy. Close deliberately on shutdown/logout/revocation; recover transient failures indefinitely with capped exponential backoff plus jitter while authenticated and running.

Secure initiation: TLS certificate/hostname validation comes first. The daemon sends an HTTP/1.1 Upgrade request over TLS to the configured Matka backend, with Authorization: Bearer carrying its existing opaque Matka device token (not Clerk human token). The backend validates credential, owner/device, scope, expiry and revocation before accepting the upgrade; only then return HTTP 101 Switching Protocols. The established connection remains encrypted WSS. Do not put tokens in URLs, logs or subprotocol names. Reuse existing credential lifecycle; do not introduce a second long-lived token or schema change. If an existing short-lived upgrade ticket is used, validate its audience, expiry and atomic one-time use before upgrade. Full details in Phase 03.

Connection liveness: ping/pong and a daemon-side watchdog detect silent failures. Reconnect and reconcile durable pending commands for that device, validate current session/run eligibility, and fence stale connection generations. When disconnected the server cannot wake the daemon; commands remain durable until reconnect or expiry. No inbound listener, user networking setup, automatic tunnel, daemon polling or daemon SSE. Persistent connectivity does not grant prompt permissions: unmanaged/managed capability and explicit session consent still apply. Do not promise uninterrupted connectivity, reboot survival or exact-once native effects.

## Delivery and execution semantics

Backend durable command -> delivery attempt -> durable daemon receipt -> validated dispatch -> native agent action -> verified outcome or uncertain result. Transport receipt is not execution. At-least-once delivery, idempotent durable receipts, explicit execution state and conservative handling of crash windows. Do not promise exactly-once terminal effects. No automatic retry after an uncertain native side effect. Commands bound to target current run/generation, expiry and permission scope, not just device. Existing approvals stay pending only as long as actual native waiter/capability permits. Do not revive expired hooks or inject a stale answer into another prompt. Report queued, delivered, executing, applied, rejected, expired, cancelled, unsupported and unknown as meaningful states; map to actual existing schema.

Remote new prompts: only for eligible sessions, separately consented, verified idle and safe native input capability. Prefer native interfaces; optional managed tmux adapter may be enabled only after actual verification and a local/remote input arbitration mechanism. Never send arbitrary shell commands, raw terminal keys, or automatic permission approvals. If unsafe or busy, queue with expiry or explicitly reject.

## Phase order and acceptance

1. E01–E04: runtime, private tmux, CLI and packaging. File 01.
2. E05–E08: terminal capture, SQLite outbox with retry timers, Redis/BullMQ infrastructure and pull workers, committed retrieval. File 02; test queue/worker contracts in isolation until WSS integration in Phase 03.
3. E09–E13: secure WebSocket upgrade, daemon-lifetime connectivity, full bidirectional operational protocol, command/upload queues and reconnect. File 03 (legacy filename retained for existing references; content is WebSocket-only).
4. E14–E18: safe remote prompt execution, approvals, MCP, PostgreSQL commit notifications, authenticated realtime UX. File 04.
5. E19–E23: integration, 12,000+ meaningful cases, live sessions and rollout gate. File 05.

Run quality checks and record evidence after every phase. Do not proceed automatically past a blocking security flaw, unapproved schema change, missing required credential or live native capability. Tests in earlier phases may stub only explicitly unfinished dependencies; never report those mocks as completed integration.

No commits, pushes, deployment, global config edits, paid calls, root changes or destructive host cleanup without explicit authorization. Temporary isolated homes, sockets, containers and test accounts only. Update docs/build-progress.md and a new extension verification record with actual commands, counts, skips, known limitations and next actions.

## Reference starting points

Verify installed versions and official current documentation at implementation time. Do not assume feature parity between Claude and Codex.

- tmux: https://github.com/tmux/tmux/wiki ; https://man.openbsd.org/tmux
- npm package metadata: https://docs.npmjs.com/cli/v11/configuring-npm/package-json/
- Claude Code hooks: https://code.claude.com/docs/en/hooks
- Codex: https://developers.openai.com/codex/
- WebSocket RFC: https://www.rfc-editor.org/rfc/rfc6455
- OWASP WebSocket security: https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet.html
- xterm.js: https://xtermjs.org/docs/
- Accessibility: https://www.w3.org/WAI/standards-guidelines/wcag/
- Property tests: https://fast-check.dev/
- BullMQ production: https://docs.bullmq.io/guide/going-to-production
- PostgreSQL NOTIFY: https://www.postgresql.org/docs/current/sql-notify.html
- SQLite WAL: https://sqlite.org/wal.html
- CDC research only: https://debezium.io/documentation/reference/connectors/postgresql.html ; https://supabase.com/docs/reference/self-hosting-realtime/introduction
