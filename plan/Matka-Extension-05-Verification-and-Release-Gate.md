# Phase 05 — Extensive verification and release-readiness gate (E19–E23)

Read all previous phases, master plan, AGENTS.md, current capabilities, baseline and build progress. Do not replace existing tests with generated case counts. No release, commit, push or deployment. The owner wants more than 10,000 meaningful tests, in batches, and real Claude/Codex sessions on localhost with end-to-end dashboard inputs. This file is an execution plan, not evidence that tests ran.

## E19 — Campaign setup and isolation

- Audit quality scripts and existing reports. Run baseline tests against real PostgreSQL using Docker, real Redis/BullMQ workers, actual existing migrations and isolated database. Record every failure, skip and blocker. Use locally installed hardware and Docker only for this authorized test campaign, with resource limits and namespaced containers, networks and volumes. Do not prune globally, delete user data, inspect private sessions, reset actual home config or edit real provider settings. Use temporary homes, isolated credentials, private tmux sockets, ports and per-worker test devices. Clean up only campaign-owned resources after each batch, preserve sanitized evidence and regression fixtures.
- Use temporary test accounts with actual Clerk development instance if authorized and available. Do not impersonate accounts or bypass real auth. Synthetic credentials and local auth fixtures remain separate. Use actual provider logins only if available and approved; do not make paid API calls or consume substantial quota without permission. Record agent/version/models and environment. Keep test prompts/files harmless and synthetic.
- Verify official docs and versioned behavior for Claude hooks, Codex interfaces, tmux, Node/HTTP/WebSocket, Clerk and MCP. Review trustworthy OSS test and security guidance (OWASP WebSocket, protocol docs, fast-check, WCAG). Capture URLs/access date and claims in test design; no external copying of private data. Do not download/run arbitrary skill scripts.
- Test runner: deterministic seeded property-based tests, explicit boundary and adversarial matrices, concurrency/fault injection and reproducible artifacts. Each generated case needs inputs, expected invariant and observed outcome. Repeating identical checks or merely iterating empty loops is not meaningful testing. Record seed, case ID, family, code version, batch and result. Avoid counting individual asserts as separate cases. Use independent expected models/oracles.
- Run in batches of 250–500 meaningful cases; limit concurrency to CPU/memory/disk capacity and avoid destabilizing machine. Target 12,000 distinct meaningful automated cases initially (more than 10,000), maximum one million executed case attempts across campaign unless owner explicitly changes cap. A rerun counts as an attempt, not a new unique case. Do not aim for one million just to inflate numbers. Record unit, property, DB, network, integration and UI totals separately; live journeys counted separately from generated cases.

## E20 — Automated campaign

Initial allocation (12,000 distinct cases, adjust documented rationale but preserve >10k meaningful total):

| Family | Target | Core invariants |
|---|---:|---|
| daemon, tmux, CLI and identity | 1,500 | singleton, lifetime, attach/stop exact target, no unrelated process changes, stale IDs, concurrent starts |
| hooks/session lifecycle | 1,800 | validated supported event types, opt-in, same cwd isolation, transitions, cancellation, timeout, malformed fixtures |
| terminal capture/SQLite/queue/log persistence | 2,000 | UTF-8/ANSI splits, consent, sanitizer failure, ordering, exact readback, gaps, retention, crash, duplicates |
| auth, ownership and MCP | 1,500 | user/device/session isolation, revocation, scope, actor source, raw-log visibility, cursor boundaries |
| WSS upgrade and credential security | 1,500 | auth before 101, malformed upgrade, missing/wrong/revoked/expired token, TLS, origin policy, token redaction, rate limits, credential rotation |
| WSS lifetime and delivery reliability | 1,500 | one socket even at zero sessions, multiple sessions, reconnect, jitter, generation fencing, dedupe, heartbeat failure, server restart, no idle closure |
| prompts/decisions/native state | 1,500 | safe exact routing, queue/expiry, no shell injection, local arbitration, uncertain effects |
| UI contracts and end-to-end state | 700 | machine logs, session filter, statuses, mobile/web accessibility, no unauthorized payload |
| Total | 12,000 | distinct meaningful scenarios |

Include ACK deadlines at 4.999/5/5.001s and 29.999/30/30.001s, late duplicate ACK, lost acceptance, lost persistence, five-failure escalation without deletion, capped jitter and Retry-After, SQLite crash/restart/full, stable ID retries, Redis AOF/restart/loss, stalled/dead-letter worker, queue saturation, DB rollback/commit before ACK, relay crash after enqueue, offline command no hot loop, fairness and no duplicate native effects. Include notification before/after commit, lost listener, client backfill/live race, cursor gap, unauthorized subscriptions and slow clients. Use realistic combinatorial cases with independently checked invariants, real Redis/DB/network integration subsets and targeted regression tests. At least include deterministic cases for all identified threat model risks. For fault test, inject controlled crashes/timeouts/partition at each persistence and acknowledgment boundary. Test transactional rollback and PostgreSQL constraints, process-level races, real socket count, restart/reconciliation, no lost/duplicated records, server log hygiene, idempotent commands, duplicate conflict, offline retention and cancellation.

On failure: stop affected batch, preserve sanitized minimal reproduction and seed, classify product bug/test defect/environment issue, fix actual root cause without weakening security or deleting valid tests, add permanent regression, rerun failed and impacted batches then resume. Keep failure and remediation history. Do not mark flaky tests passed on one rerun; explain nondeterminism and stabilize. Halt for data loss, cross-tenant leak, unapproved global changes, spend, resource limit, unresolved critical capability, destructive operation or schema change needing approval. Provide precise next actions.

## E21 — Real end-to-end sessions on localhost

Minimum target 24 independently documented live journeys across actual installed agents and available environments; not 12,000 paid LLM calls. If credentials/platform/capability absent, report blocked live cases, don't replace them with mocks or declare passed. Each journey must observe actual process, native session ID, Matka session/device, hooks, DB records, authorized UI and relevant result.

Required scenarios (split into separate journeys across Claude and Codex where supported):
1. Start plain Matka and manually launch native agent A; activate only A with actual supported hook/skill.
2. Launch two sessions of same agent in same cwd; track one; prove sibling not tracked, activate both and prove distinct IDs.
3. Managed Claude startup attached and managed Codex startup detached on same device; exactly one daemon.
4. Independent tmux run and reattach after terminal/SSH disconnect simulation; show agent remains alive; separate actual reboot limitation.
5. Receive start/tool/permission/stop and all hooks verified supported by installed version. Verify actual event in local Ink, server DB, web and mobile if implemented. Compare native hook payload to sanitized expected fields. For unsupported hooks record reason.
6. Output unique harmless markers in each managed terminal, check local SQLite spool, WSS batches, queue workers, persistence ACK, DB readback and correct per-session terminal view. Disable raw capture prove no upload, preserve hook monitoring.
7. Use approved synthetic permission request; pause at real question, answer from actual dashboard, prove reaches exact native waiter and agent resumes with intended behavior. Check sibling unaffected; deny then test expired/late response. No unsafe permission bypass.
8. Actual idle agent prompt from dashboard without pending question, verify exact agent receives unique sentinel and responds; repeat from MCP client. If installed interface or managed terminal cannot safely support it, keep unavailable and mark target capability gate blocked.
9. Busy agent, local attached typing or permission dialog: prove no injection; queued or rejected as designed. Exited agent/shell/stale generation never receives prompt.
10. Real TLS HTTP Upgrade with valid paired device bearer token returns 101 only after authorization; invalid/revoked/expired token is rejected before upgrade. Capture sanitized handshake status and verify no token leakage. Exercise central reverse proxy if available; distinguish isolated TLS from deployed internet verification.
11. WSS behind simulated NAT/no inbound route. Daemon with zero sessions connects on startup; two concurrent sessions share one real socket; after all sessions end it remains connected. Show daemon stop/logout/revoke disconnect and foreground/detached reuse.
12. Silent network partition, missed heartbeat, backend restart and temporary DNS failure; send commands while disconnected and verify capped jittered reconnect, fresh authenticated upgrade, durable reconciliation, expiry, generation fencing and dedupe. No polling/tunnel or automatic endpoint fallback.
13. Server restart after save, daemon restart after receipt and connection drop after send; Redis lost before commit, worker killed before/after commit, missing each ACK and retry after threshold. Verify no SQLite deletion before durable commit, correct reconciliation, no blind execution retry; transactional outbox relay crash and reconnect triggers offline delivery. Verify LISTEN/NOTIFY missed signal and authorized cursor catch-up.
14. At least two separately paired logical devices with independent homes/credentials and ports; at least two users using real Clerk dev accounts if available. Cross-account requests, raw logs, MCP, commands denied; commands for device A never reach B. Real physical second device/VPS if available, label separate from logical simulation.
15. Revoke a device while connected, disable session remote control, logout and confirm rejection/transport closure when observed. Confirm no further unauthorized delivery.
16. Mobile and desktop actual supported flows if implemented/available; record emulator vs physical hardware. CLI + web always exercise current product implementation.

For each journey record: environment, real agent version, test user/device aliases, native and Matka IDs (sanitized), command ID, timestamps, DB assertions, UI evidence, target sentinel and sibling absence, connection counts, result. Screenshots/log snippets must be sanitized. Distinguish actual native activity from fixture replay. Do not claim provider state solely from a Matka status badge.

## E22 — Performance, resilience, UX and cleanup

- Measure daemon idle CPU/RSS, WSS idle with zero/one/many native sessions and heartbeat costs, N active local sessions, buffer bounds, DB write/read throughput, command receipt/application latency p50/p95/p99, reconnect and queue drain, error rate, dropped/gap bytes, open sockets. Compare baseline vs extension under reproducible load (suggest 1, 10, 50, 100, 500 and 1,000 simulated authenticated device sockets and multiple sessions; add a synchronized server-restart reconnect storm with jitter, and measure CPU/RSS, event-loop lag, DB load and delivery latency; scale only within hardware limits; do not simulate paid agents at scale). Publish workload, hardware and measurement method, not universal capacity claim.
- Long idle soak without question and with zero sessions, WSS always connected while authenticated daemon runs, restart and expiry. Verify heartbeat and revocation checks do not cause command polling or per-heartbeat PostgreSQL queries; local logout/stop closes promptly. Use fake time for hours/months TTL boundary tests; actual short soak separately. No claim months of uptime based on simulation.
- Stress queue flood with independently bounded worker concurrency, PostgreSQL pool wait and batch insert throughput, retry amplification, queue age, Redis memory/disk, spool bytes, ACK latency, command priority, and client fan-out. Measure no worker occupied waiting for offline machine, no per-idle-device queries, no discarded uncommitted logs; overload means explicit backpressure/degradation.
- Verify raw terminal rendering and log filtering under volume; focus, screen reader, keyboard, contrast, responsive size, errors/recovery, offline state, mobile accessibility and target clarity. Use real UI tests with browser, actual emulator if available; screenshots alone not acceptance.
- Check npm pack/local install, missing/compatible tmux handling, license notices, platform limits, daemon teardown, no unrelated tmux or Docker changes, no leftover test credentials/containers except intentional sanitized artifacts. Do not remove existing user files/images/volumes.

## E23 — Release gate and deliverables

Run applicable repo-wide lint, format check, strict typecheck, builds and all tests. Actual scripts discovered locally; don't assume commands. Include Redis/BullMQ and PostgreSQL integration, CLI tests, MCP transport/auth, protocol, frontend and native checks where available. No skip hidden under aggregate success.

Create or update:
- Master Matka-Codex-Plan.md extension references and decisions, preserving original tasks/history.
- docs/build-progress.md with E01–E23 statuses (passed, partial, blocked, not run).
- docs/agent-capabilities.md with observed version-specific behavior.
- Architecture and threat model: SQLite spool, durable batch receipt and retry state machine, Redis/BullMQ processing, transactional command outbox, authenticated realtime subscription, ephemeral notification catch-up, pre-upgrade authentication, TLS and credential lifecycle, connection generation fencing, offline reconnect limitation, native input arbitration, log consent/retention.
- docs/verification/managed-sessions-extension.md or existing equivalent; test manifests/seeds and sanitized batch reports, unique case/attempt counts, per-family outcomes, failures and fixes, live journey table, performance, resource cleanup.
- User docs: runtime commands, tmux detach/reboot limits, hook-only vs managed, WSS status, reconnect and offline behavior, privacy and unsupported platforms/features.

Acceptance requires >10,000 distinct meaningful executed cases (initial goal 12,000), passing applicable security invariants, verified DB ownership/persistence, successful real live journeys for every advertised capability, no unresolved critical/high-severity findings, no unsupported claims. A skipped live Clerk login, deployed WSS/TLS verification or native prompt capability does not become verified via fixture tests. Release readiness can be PARTIAL/BLOCKED by unavailable credentials/platforms; report honest status and exact next step. Do not ship a remote-control capability that failed safety verification.

Stop at a complete evidence report. Do not commit, push, publish npm artifacts or deploy.
