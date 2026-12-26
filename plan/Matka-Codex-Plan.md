# Matka • Codex build plan

Build a TypeScript app that lets a developer opt individual Claude Code and Codex CLI sessions into monitoring, see progress on a phone, desktop or website, and answer a waiting permission request from another device. A person can also connect another agent through a remote MCP server, signed in with OAuth, so that it can follow chosen sessions on any of their machines and, with separate permission, message them or answer what they ask.

## Run one task at a time

Give Codex this file as context in the Matka repository. Paste this prompt, replacing the number for each subsequent task. If the repository already has a scaffold, still begin with 01. Keep the checklist in the repository so a fresh Codex session can resume.

```text
Read plan/Matka-Codex-Plan.md and the repository's AGENTS.md files.
Implement ONLY task 01. Follow the shared engineering rules in this plan.
Inspect the working tree and existing tests first. Preserve user changes.
If the task is already complete, verify it and skip duplicate work.
If a prerequisite is missing, identify the earliest missing task and stop
before implementing dependent changes. Never silently widen the task.
Run the task's acceptance checks and the applicable repository checks.
Record the task number, changed behavior, commands run, actual results
and any unverified checks in docs/build-progress.md. Keep this log concise.
Report the files changed, how I can try the feature, and the next task ID.
Stop there. Do not commit, push, deploy or start the next task.
```

## Milestones

| Tasks | What you can demonstrate at the end |
|---|---|
| 01–04 | Launch the CLI, Tauri desktop app, Expo React Native mobile app and HTTP server, with CI checks for each |
| 05–09 | Find out exactly which hooks can pause, resume or return control locally |
| 10–16 | Track just one of two agent sessions in the same folder |
| 17–23 | Pair a machine, upload events reliably and see live sessions in a browser |
| 24–26 | Read redacted logs from the point tracking began |
| 27–33 | Approve a waiting request on the web, including an answer sent before the socket opens |
| 34–37 | Receive a push notification and act on it from a phone |
| 38–40 | Install, diagnose, measure and recover the MVP |
| 41–43, 46–48 | Add optional remote instructions, rules, desktop tray notifications and analytics |
| 44A–44D | Connect an agent over remote MCP with OAuth, and read chosen sessions across machines |
| 45A–45D | Message sessions, answer or escalate requests with separate permission, and pass the MCP gate |
| E01–E23 | Run agents under Matka, see their terminal, and reach them over one permanent connection |

### Dependencies and gates

- Task numbers 01–48 are fixed. 44 and 45 have parts A–D, described in [the MCP specification](Matka-Codex-MCP-Implementation-and-Testing.md).
- 44A–44D need 17–23. `get_session_log` also needs 24–26. Until then MCP returns metadata only and says so.
- 45A–45D need 27–33 and 44A–44D. Sending text to an idle session needs a capability verified under 41. The mailbox does not.
- The core gate of more than 10,000 distinct scenarios comes before mobile (34). MCP has its own gate of more than 10,000 before it is made available. A release that includes MCP needs both. MCP does not have to be finished before mobile.
- E01–E23 are the [extension](#j--extension), which follows 45D. They change none of the numbers above.

## Shared engineering rules

- Keep diffs small and readable. Use strict TypeScript, ESM, explicit package exports, typed errors, Zod at trust boundaries and Vitest. Avoid unsafe casts, blanket lint exceptions, speculative frameworks and duplicate representations of the same state.
- Use pnpm workspaces and Turborepo. Keep business logic pure in packages/core, wire schemas in packages/protocol and agent peculiarities in packages/adapters. Add each package when it has real work. Prefer Node LTS with Hono for apps/server and a Bun-compilable apps/cli. Keep the Bun-specific runtime behind the CLI boundary.
- Add the relevant failure test with each feature. Use a controllable clock for deadlines, explicit test barriers for race conditions and disposable storage for integration tests. Never use personal credentials, real conversations or a production database in tests.
- Verify current official Claude Code and Codex documentation before relying on an agent feature. Record source URL, installed version, operating system and observed results. Distinguish a fixture test from a live test. If a live test cannot run, mark the capability unverified and keep it disabled. Continue independent tasks when available.
- Use a temporary home for installation tests. The product installs its CLI and integrations at user scope, never inside a customer's project. Do not modify the developer's real settings or services while building the feature. No PTY wrapper, model calls for monitoring, bypass of hook trust, or automatic approval by default. _Changed by the extension: `matka run` may start an agent in Matka's own tmux. Agents that people start themselves still need no wrapper._
- Treat agent outputs, transcripts and tool arguments as untrusted data. Do not execute them. Minimize sensitive data and redact before logging, queueing or transmitting it. Reject ambiguous identity and mismatched ownership.
- Keep three kinds of credential apart: a person's Clerk session, a machine's Matka device token, and an MCP client's Clerk OAuth token. None works in place of another. An MCP client acts for a person within one Matka connection. It is not proof of which agent session is calling.
- Start with a single server process and PostgreSQL. No Redis until there is a measured reason. No public inbound webhook on the user's computer. _Changed by the extension: Redis and BullMQ process logs and commands from E07 on. PostgreSQL stays the only durable record on the server._

## Transport and state decisions

The [extension](#j--extension) replaces 1, 2 and the SSE part of 5. 1 and 2 are history since E13. 5 describes the product until E18. 3, 4, 6 and 7 still hold.

1. The daemon sends events and logs over outbound HTTPS. Batch ordinary events. Send permission requests immediately with a stable request ID. The server derives the owner and device from authenticated credentials.
2. Only a live, remotely answerable request starts an outbound WSS connection in standard mode. All sessions on a device share it. Cancel the proposed 60-second cooldown if a new request arrives. Ordinary turn completion alone does not keep the socket open.
3. Commit each answer in Postgres before delivery. A connected daemon receives it immediately. On reconnect, reconcile outstanding answers against live local waiters. The server must cover the gap between subscribing to live delivery and reading stored answers.
4. Decision, delivery and local handoff are different facts. A receipt confirms that a message arrived. A handoff confirms the hook received a result. Neither proves the agent executed a command. If a crash makes the outcome unknowable, show it as uncertain. Never replay into a different or expired request.
5. The web and foreground mobile clients read snapshots and SSE updates. Decisions use authenticated HTTP mutations. Background phones get minimal push notifications. A device with no open connection can still be healthy. Show last activity accurately.
6. MCP uses authenticated Streamable HTTP and the same services as the web app. It never opens a device socket to read. A client's effective permission is the intersection of its OAuth scopes, its active Matka connection, ownership, the assigned machines or runs, the target's consent and what the agent supports.
7. The durations and batching windows in this plan are initial settings to measure. They do not override a shorter agent hook deadline.

---

## A • Foundation

By the end of Task 04, both clients should launch independently and show a simple Matka welcome screen. They must work without sign-in, a running daemon or a backend. If you completed the earlier CLI-only foundation, preserve it and add only the missing parts of Tasks 01–04. Record fresh results for the new clients.

### 01 — Scaffold the CLI, Tauri desktop app and React Native mobile app

Inspect the repository, scripts and lockfiles. Preserve compatible work. Set up pnpm workspaces and Turborepo if absent. Pin pnpm, document the supported Node version and use strict TypeScript with unchecked index access and exact optional properties. Keep one pnpm lockfile at the workspace root and track the desktop application's Cargo.lock separately. Use three small checkpoints, each runnable on its own.

1. **CLI** in `apps/cli`. Read the version from package metadata. Implement help, version and unknown-command behavior. Keep the existing CLI intact if it passes these checks.
2. **Desktop** in `apps/desktop`. Scaffold Tauri 2 with a React, Vite and TypeScript frontend and a minimal Rust host in `src-tauri`. Set the window title to Matka. Use a local frontend, remove template demos and grant only the capabilities the screen needs. Keep product logic in TypeScript. Do not include an embedded daemon, shell execution, tray or notification plugins yet.
3. **Mobile** in `apps/mobile`. Scaffold a single Expo React Native app in TypeScript targeting Android and iOS. Use Expo-compatible React and React Native versions and native UI components. Keep the Metro setup compatible with the pnpm workspace. Leave push, authentication and deep links for the mobile feature tasks.

Give both clients a readable, accessible Matka welcome screen explaining that tracked sessions will appear here after pairing. Do not fabricate sessions or connection status. Keep their UI implementations independent. Avoid a shared UI library until there is a concrete need. Add app-local development scripts. Do not add a server, agent hooks or a database yet.

**Verify** Run a clean install, enumerate all three workspace packages, and type-check each. Test CLI output and exit codes for --help, --version and an unknown command. Build the desktop frontend and bundle the mobile app for Android and iOS. Record missing native prerequisites separately from TypeScript or bundling failures.

### 02 — Apply quality checks across the three workspaces

Configure shared strict TypeScript settings, type-aware ESLint, Prettier, Vitest and Turbo tasks. Retain framework-specific settings for React JSX, Vite and Expo. Include format:check, lint, typecheck, test, build and a root `pnpm check` for portable checks. Ensure the mobile workspace actually participates. Keep Node-only imports out of both clients. Add a focused render test for each welcome screen using tooling compatible with its runtime. Use the Expo-compatible test runner for native component tests if needed.

Keep Rust checks in a dedicated `pnpm check:desktop:native` script that runs formatting checks and Cargo checks against the desktop manifest. Exclude generated bundles, Rust targets and Expo caches from source checks. Document these boundaries in AGENTS.md.

**Verify** Run the portable checks twice. Introduce and revert a temporary type error in each client to confirm the root check catches both. Run the native checks on a supported host. Confirm no test or check starts a persistent dev server or needs signing credentials.

### 03 — Start the HTTP server and verify each app launches independently

Add apps/server with Hono and Node. Separate app construction from listening. Validate environment values, expose GET /health, log only safe metadata and implement graceful shutdown. Include the server in portable checks. Keep the endpoint independent of databases and authentication.

Expose root scripts for `pnpm dev:desktop` (the Tauri window), `pnpm dev:mobile` (Expo), `pnpm dev:server` and `pnpm dev:cli --help`. Document per-platform prerequisites, how to choose an emulator or device, and how to stop each process. Keep desktop and mobile opt-in during ordinary CLI development.

**Verify** Test a healthy response, invalid configuration and clean shutdown. With the backend stopped, launch the desktop app in a real Tauri window and the mobile app on an available device or emulator. Check the welcome screens, restart each client and confirm they work independently. Record the OS and device used. If a GUI or SDK is unavailable, run the applicable build checks and mark the launch unverified. A Vite preview or JavaScript bundle alone cannot establish native launch success.

### 04 — Exercise the foundation in CI

Add GitHub Actions checks using the pinned package manager and a frozen pnpm install. Run these jobs independently so a platform failure is easy to identify.

- **Workspace** — run `pnpm check`, including the CLI tests, server health tests and client checks.
- **Desktop** — install the Tauri Linux system prerequisites and Rust toolchain, build the Vite frontend, run the native checks and compile the desktop application without signing or publishing.
- **Mobile** — verify Expo dependency compatibility and export the JavaScript and assets for both Android and iOS into separate output folders. Keep native binaries, store credentials and release publishing outside this task.

Document the four app entry points, checks and current architecture. Replace stale notes that describe a permanent daemon SSE connection with HTTP uploads and on-demand device WebSockets. Preserve dashboard SSE.

**Verify** Validate the workflow syntax and run applicable jobs locally. Confirm separate failures are visible for the two clients. Distinguish local checks, hosted CI, JavaScript exports, native compilation and observed device launches in the progress log.

## B • Prove the agent integrations first

### 05 — Collect a minimal local hook sample

Create a development-only hook probe that reads bounded JSON from stdin. Emit only a safe event type, pseudonymous session correlation, field names and timing to a restricted temporary file. Reserve stdout for agent responses. Create synthetic fixtures for both agents and an isolated test procedure. Do not save raw prompts, commands or transcripts.

**Verify** Two sessions in one folder remain distinguishable. Malformed, oversized and unknown input causes no accidental decision. The probe requires no server.

### 06 — Test Claude Code permission behavior

Check the current official hook reference. In a disposable environment, use a harmless operation that genuinely asks for permission. Measure whether the local terminal is blocked, when the hook times out, how cancellation is signaled and which outputs mean allow, deny or no decision. Use a deliberate local test choice for each case.

**Verify** Record observed ordering, exact response shapes, terminal behavior and a conservative wait limit. Include a crashed-probe case. Keep the results in docs/agent-capabilities.md.

### 07 — Test Codex CLI permission behavior

Repeat the same experiment for a supported Codex CLI version. Document trust review, top-level versus subagent identity, supported approval types, timeout behavior and the normal local fallback. Never bypass trust review.

**Verify** Add a separate Codex capability row and sanitized fixtures. Mark differences explicitly. If permission decisions are unsupported in a particular mode, keep that mode monitoring-only.

### 08 — Test how users activate one session

Probe manual skill invocation, an explicit text command and a natural-language request in both agents. Check which session identity the hook receives, which identity a skill-launched CLI can obtain and whether sandbox policy permits local IPC. Check what the user sees when a control prompt is intercepted. Do not assume both agents expose the same slash syntax.

**Verify** Run two sessions in the same folder. Demonstrate how to target A while B stays untouched. A pasted discussion of Matka must never switch tracking on. Document a manual session picker fallback.

### 09 — Test replies to idle agents separately

Use isolated examples to distinguish a permission decision, an agent asking a question and an idle conversation. Investigate documented wake or resume options for each agent, including Claude asyncRewake if available. Check what happens if the user already typed locally. Do not inject terminal keystrokes or silently open another conversation.

**Verify** Record a supported, unsupported or unverified result per agent and input type. The rest of the MVP must work without idle-message support.

## C • Local-only monitoring

### 10 — Define the first shared contracts

Introduce packages/protocol with versioned Zod schemas for a session reference, event envelope and a minimal set of session, tool and turn events. Include a stable event ID, per-session sequence, timestamp and agent identity. Separate the agent conversation ID from a local tracking run ID so resuming a conversation cannot inherit a stale waiter.

**Verify** Round-trip valid fixtures. Reject missing IDs, malformed sequences and unsupported versions. Explain how unknown future events are handled safely.

### 11 — Normalize both agents

Build separate adapter modules in packages/adapters using the verified fixtures. Map agent event types to the shared contracts. Keep local-only paths and raw input out of the wire format. Detect subagent activity without accidentally starting an independent tracked session.

**Verify** Run table-driven tests for both agents, including a missing transcript path, unknown event, missing session identity and parent-child correlation.

### 12 — Implement the session state machine

In packages/core implement pure state transitions for working, waiting, idle and ended, with tracking consent and connectivity kept separate. A completed turn may become idle. A new run starts untracked. Ignore duplicate updates and handle out-of-order events deliberately.

**Verify** Test turn completion versus session end, concurrent sessions, stop tracking, resume, duplicate starts and a late event after termination.

### 13 — Connect the hook shim to a local daemon

Implement foreground matka daemon and matka hook using a restricted user-local Unix socket on Linux. Define bounded, validated messages, framing, timeouts, singleton behavior and graceful shutdown. Isolate OS-specific code for future named pipes. Keep ordinary hooks fast and independent of the network.

**Verify** Use a real temporary socket and separate processes. Test concurrent clients, unavailable daemon, malformed frames, stale socket cleanup and a second daemon start. Failure must produce no permission decision.

### 14 — Add per-session opt-in

Build matka sessions, track, untrack and status against the daemon. Support an explicit local session selector and --current only where identity is verified. Keep minimal ephemeral discovery data for untracked sessions. Start monitoring at activation, stop immediately on opt-out, invalidate live waiters and prevent old queued data from being uploaded after opt-out.

**Verify** Activate A while B runs in the same folder. Assert only A emits monitorable events. Test repeated commands, ambiguous identity, stale runs, daemon restart and the absence of untracked content in logs.

### 15 — Install the verified agent integrations

Implement matka setup --dry-run, setup and uninstall for user-scoped hook and skill configuration. Back up safely, merge without damaging existing entries, install only verified activation paths and explain any trust review. Support an exact manual command and explicit natural-language skill request. Do not infer consent from a substring. Keep remote answers off by default.

**Verify** In disposable homes, run setup twice, preserve a pre-existing hook and remove only Matka-owned changes. Simulate a failed write and recovery. Demonstrate the supported command spelling for each agent.

### 16 — Demonstrate the first useful local product

Add a local status view or event tail for tracked sessions and a repeatable smoke test using the installed CLI. Connect the probe fixtures to production adapters and the daemon. Include a live walkthrough for each available agent. Keep this slice independent of the server.

**Verify** Open A and B in one folder, activate A, observe a tool event and turn completion, then untrack A. No B content, network requests or pending remote decisions should appear. Record fixture and live results separately.

## D • Pair a device and see live sessions

### 17 — Create the storage foundation

Add packages/db with PostgreSQL, Drizzle and reviewed migrations for owners, devices, tracked runs and events. Use foreign keys, stable event IDs, unique per-run sequences and indexes for device ownership and ordered reads. Include a disposable local development database setup.

**Verify** Migrate an empty test database. Reject duplicate IDs and cross-device run references. Test ordered reads for two runs with the same project path.

### 18 — Establish browser identity

Create the minimum Next.js web shell with sign-in, sign-out and a protected Devices page. Choose one supported user-auth integration compatible with the existing repository and document the choice. Add authenticated tRPC context to the server and one owner-scoped device listing query. Keep all queries tenant-scoped.

**Verify** Two owners cannot see each other's records. Anonymous access fails. Test a signed-out browser reaching the protected page.

### 19 — Pair the CLI with a browser

Implement the device authorization flow with a short-lived user code, separate secret device code, browser confirmation showing machine and OS, rate-limited polling and a one-time opaque device credential. Add matka login with a URL and user code that work over SSH. Persist only token hashes on the server and protect local credentials. Do not log codes or tokens.

**Verify** Test successful pairing, refusal, expiration, replay, excessive polling and credential redaction. Two devices must pair independently. Reusing a machine label alone must never transfer ownership.

### 20 — Implement revocation and logout

Add device revocation from the Devices page, CLI logout and credential removal. Share one device authentication check across future HTTP and WSS endpoints. Keep device authentication separate from user authentication. Clearly report the outcome of an offline logout.

**Verify** Revoked credentials fail immediately on new authenticated requests. Reject attempts to revoke another owner's device and prove device re-login cannot recover old credentials.

### 21 — Accept event batches

Implement a bounded HTTPS event endpoint with Zod validation, device authentication, ownership checks and an idempotent database transaction. Derive owner and device from authentication. Return explicit accepted, duplicate and rejected event IDs. Define retryable failures and payload limits.

**Verify** Resending a committed batch after a lost response creates one copy. Check mixed validity, sequence gaps, conflicting payloads, wrong-device runs and concurrent submissions.

### 22 — Queue and upload from the daemon

Add a local SQLite outbox for normalized, redacted event metadata. Persist sequence assignment and enqueue atomically. Upload bounded batches on a configurable timer or size threshold, with jittered retry and explicit acknowledgement handling. Handle queue limits, logout, switching accounts and opt-out. Keep event content disabled until task 24.

**Verify** Simulate offline mode, restart, duplicate replies, a lost response, disk pressure and account switching. Prove deleted or revoked tracking data cannot leak into a later account. Ordinary monitoring opens no WebSocket.

### 23 — Render live sessions

Add owner-scoped snapshot queries and an authenticated SSE feed for the Next.js dashboard. Use a replay cursor or snapshot reconciliation to prevent missed updates while connecting. Group by machine and run. Show agent, last activity, working, idle and ended. Show uncertainty when data is stale. Avoid treating a closed device socket as a disconnected machine.

**Verify** A second browser sees new activity without refresh. Reconnect across a missed event and confirm no duplicates, owner crossover or stale status regression.

## E • Redacted transcript history

### 24 — Define what can leave the machine

Add a shared local redaction and data minimization policy for transcripts, event details, permission previews and diagnostic logs. Default to no environment dumps, no credential values and bounded previews. Make log collection explicit at activation. Document coverage and limitations. Suppress content on redaction failure.

**Verify** Synthetic tokens, authorization headers, private keys and credentials in URLs stay out of local logs, persisted upload queues and transmitted payloads. Include split chunks and nested fields.

### 25 — Follow only authorized transcripts

Introduce version-aware local transcript readers behind the adapters. Validate the source path and run identity, begin at the consent boundary, handle partial lines, rotation and truncation, and atomically checkpoint the offset with enqueue. Recover from restarts only for still-authorized runs. Offer a clear metadata-only state when transcripts are unavailable.

**Verify** Pre-activation text, another session's file and incomplete records are excluded. Simulate a crash during processing, a rotated file and immediate untracking. Confirm no duplicate lines or skipped complete authorized records.

### 26 — Display logs with bounded retention

Implement deduplicated transcript storage, paginated owner-scoped reads and a live log view. Render agent output safely as data. Add a documented retention setting and deletion path for related stored content. Handle large sessions incrementally.

**Verify** Test paging while new entries arrive, large output, deletion, retention expiry, restricted access and untrusted markup. Deletion must not resurrect content on the next retry.

## F • Remote approvals

### 27 — Specify an approval and a local waiter

Define a stable request ID for one exact operation, bound to device, tracking run, agent and a deadline. Add a local registry of waiting hooks keyed by request ID. Support explicit allow, deny and no decision using a fake agent first. Keep remote answering opt-in per device. Treat an agent's ordinary Stop event as turn completion.

**Verify** Two simultaneous waiters resolve independently. Wrong-session, unknown, duplicate, canceled and expired answers cannot authorize a tool. Daemon failure, disabled controls and timeout return control to the agent without authorizing the operation.

### 28 — Persist requests and answers before delivery

Add pending_inputs and an immutable audit history. Create authenticated, idempotent immediate HTTP request submission, an owner-scoped pending list and an authenticated answer mutation. Record who answered, how, the decision, device, run and timestamps. Use an atomic conditional update for first-answer-wins. A matching retry returns the existing outcome. Reject conflicts, expired requests and canceled or revoked operations.

**Verify** With the device socket completely absent, store an approval and retrieve it by authorized device. Race two conflicting answers against a real Postgres instance. Only one decision wins. Commit must precede notification or delivery.

### 29 — Build the on-demand connection manager

Use a fake transport and controllable clock around a device-wide connection manager. The first eligible live waiter opens one outbound socket. Concurrent waiters share the same connection attempt. Start a configurable 60-second cooldown after the last waiter disappears. Cancel that timer when another waiter arrives. Handle pending receipts, stale timers, failed opens, reconnect backoff, shutdown and revocation.

**Verify** A hundred simultaneous waiters trigger one open. At 59 seconds, a new waiter keeps the connection alive. The final 60 seconds of inactivity close it. A normal monitoring event never opens it. An obsolete socket callback cannot close its replacement.

### 30 — Deliver and reconcile decisions over WSS

Implement the authenticated ws gateway and daemon transport. Register live delivery before reconciling stored answers or use an equivalent race-safe cursor. On connect, match stored decisions to the daemon's current waiter IDs and authorized device. Preserve the same request ID across live delivery and replay. Persist receipt and hook-handoff evidence separately. Keep unconfirmed work recoverable after a dropped socket. Close active connections on revocation.

**Verify** Use a real local server, WebSocket client and disposable database. Force answers before socket authentication, during reconciliation, after connection and immediately before a disconnect. Test replaced sockets and a wrong-device credential. No valid live decision may be silently lost or applied twice.

### 31 — Connect the real permission hooks

Wire each verified agent permission hook to the local waiter and immediate request submission. Register the waiter before sending. Start connection establishment without delaying the POST. Use the shortest applicable deadline with headroom for local fallback. Accept only matching, unexpired replies for a live hook. Return agent-specific output once. Handle local cancellation when observable and report uncertain outcomes honestly.

**Verify** Exercise explicit allow, deny, unanswered timeout and agent termination. Simulate loss of an acknowledgement and a daemon crash between receipt and handoff. A dead waiter must never be revived to execute an old approval. Record live results per supported agent.

### 32 — Let a user answer on the web

Show pending requests with machine, project, agent, relevant redacted operation, expiry and prior context. Provide explicit Allow once and Deny actions. If essential details are hidden, require local review. Show saved, received, handed to hook, expired, canceled and uncertain states accurately. Include a per-device remote-answer toggle with revocation.

**Verify** Two open browser tabs race different decisions. Both show the same winner. A stale tab cannot answer an expired operation. Verify disabling remote answers invalidates active waiters and closes delivery safely.

### 33 — Run the approval failure drill

Build a repeatable integration scenario with two tracked sessions, one daemon, a database and a browser or API test client. Gate WebSocket establishment with a deterministic test barrier. Create request A, answer while disconnected, restart the server, then connect. Add request B on the same socket. Lose an acknowledgement, repeat delivery and let the cooldown finish. Include cancellation and expiry during downtime.

**Verify** One accepted decision per request, one hook handoff at most, zero misrouted answers, one shared active socket and no idle socket after cooldown. Assert the history exposes uncertainty if a handoff cannot be proven. Document the exact command to rerun the drill.

## G • Mobile

### 34 — Bring the dashboard to a phone

Extend the existing Expo React Native app in apps/mobile from Task 01. Preserve its workspace scripts and CI. Reuse the welcome screen for the unpaired state and share typed request contracts through packages/api-client where useful. Add sign-in, protected credential storage, device and session lists, and a read-only session detail screen. Load snapshots on foreground resume. Use foreground streaming only where supported by the selected client.

**Verify** Test logout, offline display, resuming after a missed update and account changes. Cached data from account A must never appear for account B.

### 35 — Send a push notification

Register and remove per-installation push tokens. Publish notification jobs from committed requests using a durable outbox. Add separate user preferences for permission requests and turn completion. Send a minimal notification with an opaque reference. Avoid raw command text and secrets. Handle invalid tokens, retries and outdated requests.

**Verify** A fake provider records the intended recipient and a deduplication key. A rolled-back request creates no notification. Verify one real delivery only on a configured test device and report when unverified.

### 36 — Answer safely on mobile

Deep-link into the authenticated app, fetch the current request and display the same context and choices as the website. Use the same mutation and audit path. Recheck access and deadlines on every action. Avoid one-tap approval from the lock screen.

**Verify** A notification opened after the browser already answered shows the current state. Test expired links, changed accounts, offline retries and two phones answering at once.

### 37 — Demonstrate the phone-to-agent loop

Write a repeatable walkthrough with a daily-use agent session and an isolated harmless permission example. Include agent versions, simulated versus live device steps, notification delivery timing, socket counts, cold connection delay and what the user sees at the terminal.

**Verify** Demonstrate monitoring, a phone approval, a denial, no answer, a lost connection and eventual cooldown. Mark untested platforms clearly. No test may use a destructive operation.

## H • Ship and measure the MVP

### 38 — Package and support platforms

Make distributable CLI builds with Bun and verify runtime assets, SQLite and version reporting. Pick one platform per run of this task, starting with Linux. Add explicit user-service installation, status and removal. Repeat for macOS launchd and Windows named pipes and user startup. Implement doctor checks for hooks, trust, daemon, credentials and connectivity. Keep uninstall reversible and scoped to Matka.

**Verify** On each available clean test machine install, run setup twice, start a session, restart the service, diagnose an intentionally missing dependency and uninstall. Preserve unrelated settings. Record actual platform coverage.

### 39 — Measure the transport trade-off

Create a local load generator with synthetic devices, multiple sessions per device, ordinary HTTP batches and bursts of approval requests. Compare the on-demand policy with an always-connected baseline in the harness. Measure concurrent sockets, handshakes, requests per second, memory, CPU, database load, decision latency and p95 time from answer to hook handoff.

**Verify** Publish reproducible commands, hardware, workload assumptions and measured results. Test zero-waiter periods and reconnect storms. Recommend a cooldown based on actual data. Avoid claiming a socket count reduction equals an equal cost reduction.

### 40 — Review recovery and release readiness

Add operator guidance for HTTPS/WSS termination, SSE buffering, schema upgrades, backup and restore, revocation, retention, redaction limits, rate limits and safe metadata-only diagnostics. Verify production checks reject insecure default configurations. Define a compatibility matrix for monitoring, remote answers and operating systems.

**Verify** Restore a test backup, rotate a test credential, interrupt delivery, repeat task 33 and confirm no expired approval is revived. List release blockers by feature and platform. Do not publish a release as part of this task.

## I • Optional features after the MVP

### 41 — Support idle instructions where verified

Use the evidence from task 09. For supported agents add a separately enabled continuous remote-control mode that may keep a device socket open. Validate the target run, expiry and ordering of free-text instructions. If the agent has moved on, require review before applying stale instructions. Show unavailable or queued status when delivery is impossible.

**Verify** Send a harmless message to a live idle test conversation, type locally during the race and check that a second conversation never receives it. Standard monitoring retains its on-demand socket policy.

### 42 — Preview deterministic rules

Implement a pure rule evaluator with explicit scope, precedence, expiry and a dry-run explanation for allow, deny or escalation. Keep all automatic action disabled. Route ambiguity and missing context to a person.

**Verify** Table-test conflicting rules, partial matches, unrelated devices and dangerous or unclear requests. A dry run must never create an answer.

### 43 — Activate explicitly authorized rules

Add per-device opt-in, an emergency disable control, policy version audit and one deterministic responder using the same transactional answer service as humans. Only explicitly permitted operations are eligible. Keep the deadline and human fallback.

**Verify** Test disable during evaluation and a rule racing a human. No rule can overwrite an existing decision or cross ownership boundaries.

### 44 — Expose read-only MCP tools

Connect external agents to a remotely hosted MCP server. Reading covers explicitly assigned sessions of the person's own account, on any of their machines. This replaces the earlier limit to one machine. Treat tool output as untrusted. Do not share the developer's credentials or route requests through the product creator's subscription. Details are in [the MCP specification](Matka-Codex-MCP-Implementation-and-Testing.md).

#### 44A — Secure remote MCP and Clerk OAuth

Add packages/mcp and a thin `/mcp` route. Verify Clerk OAuth access tokens for the exact resource on every request, publish protected resource metadata, and challenge with 401. Reject session tokens, device tokens, and tokens for another audience or issuer. Fail closed when Clerk is unavailable.

**Verify** Test every wrong token class, audience and expiry, provider failure, body limits and Origin. No token appears in an address, log or error.

#### 44B — Connections, grants and assignments

Store a revocable Matka connection with its scopes, assigned machines and runs, and expiry. A person creates and widens it in the web app. The default is read-only with nothing assigned. Including future runs is a separate choice. Record what one connection can and cannot identify.

**Verify** Revoking one connection leaves another working. Assignments cannot cross accounts. A caller cannot choose its own identity or widen its access.

#### 44C — Shared read tools and API parity

Add identity, device, session, event, summary, pending-input and message reads on the existing services. Keep docs/mcp/api-parity.md in step with the user-facing API. Add `get_session_log` only after 24–26.

**Verify** Each tool returns the same facts as the web API, only for assigned runs, with bounded pages. Missing transcripts are stated and never filled in.

#### 44D — Client setup and read acceptance

Document and test setup with the installed Claude Code and Codex, a real Clerk development sign-in and real tracked sessions.

**Verify** Both agents list, open and read assigned sessions. Neither sees an unassigned or foreign run. Report fixture and live results separately.

### 45 — Add MCP messages, answers and escalation

Coordinate rules, MCP clients and people within the same deadline and first-answer-wins service. Disallow recursive self-supervision. Fall back to a person when the client is unavailable or uncertain.

#### 45A — Durable messages, replies and audit

Store a message before anyone hears of it, for one run that opted in. Answer pending requests through the existing service, with separate scopes for replying, approving, denying and escalating. Record the connection as the responder.

**Verify** Repeating a request changes nothing, and different content under the same key conflicts. A person and an MCP client can race, and one answer wins. A read-only connection cannot answer.

#### 45B — Exact native delivery

Reuse the on-demand device connection for waiting requests. Keep four capabilities apart: permission, native question, mailbox, and text to an idle session. Offer each only where the lab proved it.

**Verify** Nothing reaches another run or generation, or is applied twice. Reads open no device socket. An offline target stays queued until it expires.

#### 45C — Connection management

Add a connected agents page with scopes, assignments, expiry, message consent, audit and revocation in the existing design.

**Verify** Test keyboard and screen reader labels, narrow screens, errors, stale tabs and account changes.

#### 45D — MCP verification gate

Run the campaign and the live lab from the specification, with at most 1,000,000 attempts.

**Verify** More than 10,000 distinct scenarios pass on the final code, the live OAuth, read and answer journeys are proven, and no high or critical defect is open.

### 46 — Deliver desktop notifications

Extend the existing Tauri desktop app in apps/desktop from Task 01. Add a system tray, authenticated access through the shared APIs, a small pending-request list and deep links to the current request. Reuse the existing device daemon. Keep operating-system notifications free of command text.

**Verify** Closing the window does not duplicate the daemon. Reconnecting or signing out cannot show stale approvals or another user's data.

### 47 — Add usage analytics

Derive sessions per day, waiting duration and decision outcomes from audited events. Document timezone handling, missing terminal events and what counts as waiting. Exclude transcript content. Add indexes only after inspecting query plans.

**Verify** Fixtures cover duplicated events, overnight sessions, unanswered requests and late acknowledgements. Compare aggregates with known totals.

### 48 — Add another server process only when needed

Use the results of task 39. If a second server instance is justified, introduce cross-process notification routing with Redis or an equivalent pub/sub layer. Retain PostgreSQL as the durable record. If no bottleneck is demonstrated, write down the scaling trigger and defer deployment changes.

**Verify** With two processes, accept an answer on one and deliver to a socket on the other. Simulate a dropped pub/sub message, a gateway restart and a reconnect. Confirm stored decisions still reconcile without duplicate application.

---

## J • Extension

Five documents describe this part: [roadmap](Matka-Extension-00-Architecture-and-Roadmap.md), [runtime](Matka-Extension-01-Managed-Runtime-and-tmux.md), [logs](Matka-Extension-02-Terminal-Logs-and-Ingestion.md), [transport](Matka-Extension-03-Hybrid-Delivery-Transport.md), [control](Matka-Extension-04-Remote-Control-MCP-and-Interfaces.md) and [verification](Matka-Extension-05-Verification-and-Release-Gate.md). Transport keeps an old file name, but only WebSockets are meant. The [audit](../docs/architecture/extension-audit.md) compares them with the code. Run the [prompts](Matka-Extension-Codex-Prompts.md) one at a time.

### Decisions that change

| Before                                               | Now                                                                                                                                                       | From     |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| Events over HTTPS, socket only for answers           | Everything a daemon sends or receives while it works uses one outbound WebSocket. Pairing, login, people's APIs and MCP stay on HTTP                      | E12      |
| Socket opens for a question and closes after 60 s    | Open from the start of a paired daemon until it stops, logs out or is revoked, even without sessions                                                      | E11      |
| No PTY wrapper                                       | Optional private tmux for `matka run`. Hooks work without it                                                                                              | E02      |
| Metadata only                                        | Terminal output of managed runs, with its own consent, off by default                                                                                     | E05      |
| The server confirms when it has stored               | Two confirmations: accepted into the queue, then stored in PostgreSQL. Only the second lets the daemon delete                                            | E06      |
| No Redis, one process                                | Redis, BullMQ and a worker. One gateway process until routing between several is tested                                                                   | E07      |
| Signals in memory, SSE to clients                    | `LISTEN/NOTIFY` after each commit, WebSockets to clients, and catching up by cursor                                                                       | E18      |
| Messages only to idle Codex sessions that asked      | New prompts to a session that allowed them, where proven safe                                                                                             | E15      |

Never planned: webhooks, inbound ports, tunnels, polling or SSE by the daemon, HTTP as a fallback, systemd.

### Rules

- **Schema.** No migration is needed. Terminal output uses `transcript_entries`, commands and their outbox use `pending_inputs`, and confirmations and cursors use the sequence of each run. If that proves wrong, stop that part and ask the owner first.
- **Deleting on the machine.** Only a confirmed commit, withdrawn consent, logout or another account may delete what was not sent. Refused batches go to quarantine.
- **Order.** One batch of a run is in flight at a time. A gap can only mean that the server lost what it had confirmed, so that run stops and says so.
- **Retries.** Same IDs and content each time. 5 s for acceptance, 30 s for storage, then a random delay that grows from 1 s to 60 s, or longer if the server asks. After five failures the state is degraded, and retries go on.
- **Queues.** Separate for critical events, hook events, terminal output, command ingestion and command delivery. Delivery jobs carry IDs only.
- **Answers.** Questions, reports and answers are committed directly, because a hook is waiting. New prompts go through command ingestion and count as stored only after the commit.
- **Outbox.** A command and its delivery entry are the same row. The relay adds a job named after the command, so repeating is harmless. An offline machine occupies no worker, and connecting starts delivery.
- **Live updates.** `NOTIFY` carries IDs only and may be lost. Clients subscribe first, then read from their cursor. Whoever loses the listener reads everything again.
- **Effects.** Received is not done. An unclear effect is never repeated.

### Tasks

Each has its full text and checks in the phase document. `[x]` means done, with evidence in docs/build-progress.md.

| Task                                                     | Builds on     | Schema                       |
| -------------------------------------------------------- | ------------- | ---------------------------- |
| [x] E01 Baseline and ownership of the daemon             | 13, 16, 38    | None                         |
| [x] E02 Private tmux                                     | E01           | None                         |
| [x] E03 Commands to run, attach and stop                 | E02           | None                         |
| [x] E04 Packaging and tmux for each platform. *macOS never run*             | 38, E02       | None                         |
| [x] E05 Log sources and consent                          | 24, E02       | `user_preferences`           |
| [x] E06 Capture, local store and retries                 | 22, 25, E05   | None on the server           |
| [x] E07 Redis, BullMQ and the log worker. *No socket yet, that is E11–E13*                 | 21, E06       | `events`, `transcript_entries` |
| [x] E08 Reading logs. *API and terminal, no web or phone screen*                                     | 23, 26, E07   | `transcript_entries`         |
| [x] E09 Commands, relay and queues                       | 28, 30, 45A   | `pending_inputs`             |
| [x] E10 Authentication before the upgrade                | 20, 30        | `device_credentials`         |
| [x] E11 One connection for the daemon's lifetime         | 29, E01, E10  | None                         |
| [x] E12 Reconnecting and catching up, E12A frames        | 30, E07, E09  | None                         |
| [x] E13 Transport tests and load                         | 33, 39, E12   | None                         |
| [ ] E14 What each agent accepts, and its state           | 09, 41        | None                         |
| [ ] E15 New prompts and approvals                        | 31, 41, E14   | `pending_inputs`, `events`   |
| [ ] E16 The same over MCP                                | 44, 45, E15   | Scopes are text              |
| [ ] E17 Live activity in the terminal                    | E08, E11      | None                         |
| [ ] E18 Web, phone and desktop                           | 23, 34, 46, E08 | None                       |
| [ ] E19 Campaign setup                                   | 45D           | None                         |
| [ ] E20 More than 10,000 distinct scenarios              | E19           | None                         |
| [ ] E21 Live sessions                                    | E18           | None                         |
| [ ] E22 Speed, failures and cleanup                      | 39, E20       | Measures the audit's options |
| [ ] E23 Release gate                                     | 40, E19–E22   | None                         |

### Order and gates

- E01–E04 change no transport. E05–E08 keep the HTTP upload working and test the worker without a real socket. E13 switched over. The old routes stay for older machines.
- Stop after E04, E08, E13, E18 and E23 and report.
- 24–26 are covered by E05–E08 for terminal output. Reading native transcripts stays open in 25 until E05 decides on each agent.
- 46 and 48 stay as they are. Several gateway processes still need 48.
- Not available on the development machine: macOS, a second computer, a deployed TLS proxy. Real models need the owner's consent.

---

## First release checklist

- [ ] The Tauri window and React Native app launch independently on the documented test platforms. CI checks both clients.
- [ ] A user can track one of two sessions in the same folder without exposing the other.
- [ ] A clean install and uninstall preserve existing user settings.
- [ ] An instruction saved before the connection opens reaches only the correct live hook.
- [ ] Losing the network, the daemon or the server cannot silently authorize a command.
- [ ] A phone and web browser can race without two accepted decisions.
- [ ] Monitoring alone leaves zero device WebSockets open after cooldown. _Replaced from E11 on: a paired, running daemon has exactly one._
- [ ] Supported and unverified capabilities are visible per agent and platform.
- [ ] Timings, retention limits and platform claims match measured results.
- [ ] If MCP is included: its own gate of more than 10,000 distinct scenarios passed, in addition to the core gate.
- [ ] If MCP is included: a real OAuth sign-in, sessions on two machines, isolation between accounts, and revocation of one connection while another works are proven live.
- [ ] If MCP is included: no message or answer is applied twice, queued is never shown as delivered, and each native reply is offered only where it was proven.
