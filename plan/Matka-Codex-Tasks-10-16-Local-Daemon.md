# Matka — Tasks 10–16 — Local daemon and per-session tracking

## Objective

Build the first useful local-only Matka monitoring product. A foreground device daemon receives supported agent hook events over a restricted user-local socket. A person can discover and explicitly track one live Claude Code or Codex session, see metadata in Matka's interactive CLI, then stop tracking. No event is uploaded to the central server at this stage.

Read AGENTS.md, Matka-Codex-Plan.md, docs/build-progress.md and docs/agent-capabilities.md from Tasks 05–09. Follow the repo's Graphify workflow. Inspect the current repository and preserve authentication, database startup, existing schemas, CLI command registry and Ink interface. Implement only agent behavior supported by previous evidence. Disable unverified capabilities; continue independent work.

Use strict ESM TypeScript, pnpm, Zod, Vitest and existing package conventions. Complete 10–16 sequentially. Local fixture tests must work without Clerk, Postgres or network. No agent PTY wrapper, monitoring LLM request, raw transcript capture, central HTTP upload, remote approvals, WebSocket, push notifications or OS background-service installation. Foreground daemon only. Begin with Linux Unix sockets and isolate OS-specific details for future macOS/Windows verification.

## 10 — Shared protocol

Reuse @matka/protocol if it already exists from authentication. Define versioned Zod schemas for local IPC and sanitized event metadata:
- Agent kind, native agent session ID and separately generated Matka tracking run UUID.
- Request/event ID, protocol version, per-run event sequence and timestamps.
- Lifecycle types session.started, prompt.submitted, tool.started, tool.finished, turn.completed, session.ended and interruption only where evidenced.
- Discover/list, track, untrack, status and bounded event history requests/responses with typed errors.

Never confuse the original conversation, a live session instance and an individual tracking run. Do not invent agent payload fields. Use bounded strings and safe event metadata. Align sequence encoding with the documented database bigint strategy; do not lose precision. Do not put raw prompts, command arguments, output, credentials, transcripts or unredacted paths into shared event payloads. Discovery is ephemeral/local only.

Test round-trip, unknown version/event, malformed input, missing ID and conflicting identity.

## 11 — Agent adapters

Create or extend @matka/adapters with separate Claude Code and Codex modules using sanitized fixtures and verified version-specific contracts. Validate payloads and normalize events. Map exact session identity, top-level/subagent distinctions and verified lifecycle semantics. Do not guess by working directory or most recent active session. Unknown events produce no misleading state updates. Keep capability metadata and neutral responses per agent. Do not implement permission decision handlers.

Test all supported fixtures, missing fields, duplicate starts, subagents, unknown events and absent transcript paths. Do not read transcript files in this phase.

## 12 — Session registry and pure state rules

Create @matka/core only if absent. Implement pure state transitions separate from authorization. Registry key uses agent + native session ID plus live instance correlation where verified. A fresh tracking run gets a new Matka UUID and event sequence at activation.

Track only explicitly selected live sessions. Keep other sessions' minimal discovery data local and ephemeral. A new, resumed or ambiguous run starts untracked unless live instance continuity and explicit consent are proven. A completed turn can be idle without ending the session. Model ended, interrupted, stale/unknown and waiting-for-input only where evidenced; never invent process health. Separate agent state from tracking state.

A repeated track/untrack must be predictable and safe. Untrack immediately stops metadata retention and future collection. Use bounded registry/history storage and prune stale untracked discovery records. In-memory tracked event history is enough for this MVP. After daemon restart, conservatively require activation again unless identity/consent continuity can be verified. No SQLite upload queue yet. Keep current CLI credentials and machine ID separate.

Test transitions, duplicate events, late events, two concurrent sessions and a resumed conversation.

## 13 — Foreground daemon and hook shim

Add real direct CLI commands matka daemon and matka hook <agent> <event>. Never initialize Ink for hook or daemon processes.

Implement a single user-local foreground daemon:
- Restrictive runtime directory and Unix socket permissions (0700/0600 where applicable), safe path/owner checks and singleton protection.
- Stale socket recovery without unlinking a live daemon, unrelated socket or symlink target.
- Bounded framed JSON IPC, request IDs, validation, concurrency limits, timeouts and structured responses. Handle split/coalesced socket chunks. Do not assume chunks equal complete messages.
- Local services for discovery, track, untrack, state updates and recent metadata.
- Graceful SIGINT/SIGTERM shutdown and deterministic cleanup.

Hook shim reads bounded JSON stdin, validates it using the selected adapter and forwards minimum metadata via local IPC. It must remain fast and fail neutrally if daemon is missing, payload is invalid or connection times out. Reserve stdout/exit codes for the agent's verified neutral contract. No Ink, logging of raw payload, allow or deny output, model calls or HTTP. Untracked event contents must be discarded without capture.

Use real temporary sockets, separate processes and deterministic deadlines for tests. Verify singleton behavior, stale socket recovery, malformed/split/oversized frames, concurrent clients, unavailable daemon and clean shutdown. Keep a platform transport boundary rather than implementing unverified Windows support.

## 14 — Explicit session tracking and CLI

Extend the existing command registry, not a parallel parser:
- matka sessions and /sessions: show locally discovered sessions, matching agent, native ID suffix, sanitized project label if authorized, lifecycle status and tracking state.
- matka track <selector> and /track: require explicit exact selection. Interactive mode can use a keyboard-driven session picker. Enable --current only with the verified identity mechanism from Task 08.
- matka untrack <selector> and /untrack: stop the exact tracked run and prevent further collection.
- matka status and /status: add daemon connectivity and local tracking counts while preserving actual auth state.
- matka events <selector>: bounded real metadata history for one tracked run, plain output for scripts. Add an interactive view only with a functioning data source.

Implement the verified exact standalone activation control and skill workflow with current session ID. Treat explicit consent as mandatory. Never guess by cwd, perform global all-session tracking by default, or enable using text inside a pasted prompt, transcript, tool output or model-generated content. Natural-language skill invocation must have a trustworthy user consent signal; otherwise require an exact local confirmation/chooser. Do not pretend arbitrary slash commands are available on every agent. Use the supported fallback and document it.

Test A/B in same cwd, tracking A only, repeated commands, ambiguous identity, stale run, late events, untrack while events arrive and daemon restart. Verify B's content never enters tracked history. Keep auth and daemon status distinct when backend is unreachable.

## 15 — Reversible user-scope agent setup

Implement real commands:
- matka setup --dry-run: detect installed supported agents; show planned changes without writing anything.
- matka setup: explicitly install verified hooks and activation skills at user scope for detected/selected agents. Hooks remain globally available but tracking stays individually opt-in. Do not change user approval modes or install a global daemon service.
- matka uninstall: remove only Matka-owned hook and skill entries. Preserve unrelated user settings and later edits.
- matka doctor: extend existing non-secret diagnostics with detected agent versions, hook/skill config, daemon/socket readiness, trust review guidance and capability gaps.

Use verified current docs and capability matrix to locate user-level settings/skills, resolving configured homes correctly. Use a stable installed executable path and safe invocation without shell injection. Back up settings, merge idempotently, preserve permissions, write atomically, detect malformed settings or name collisions and roll back partial failure. Never overwrite a user-owned skill. Respect the user's existing trust review, especially Codex /hooks where required. No trust bypass or internal trust DB edit.

Install only the verified monitoring and activation functionality. Document exact supported Claude and Codex command syntax and fallback, including any manual trust step. Do not dynamically modify config each time tracking is toggled.

Develop/test in disposable homes only. Verify dry-run leaves no mutation, setup twice introduces no duplicates, unrelated settings survive setup/uninstall, collision and malformed config fail safely, and write failure recovers. Let the user execute real setup after reviewing the result.

## 16 — Demonstrate the local product

Create a repeatable automated multi-process smoke test using actual built Matka CLI, foreground daemon in an isolated home/socket, and sanitized fixtures:
1. Start two agent sessions in one directory and discover both.
2. Explicitly activate session A, leaving B inactive.
3. Emit tool and turn lifecycle events for A and B.
4. Observe only A's tracked metadata and status, then untrack A.
5. Verify no further events are collected after untrack, then exit daemon and verify hooks remain neutral.

Repeat with actual Claude Code and Codex where authorized isolated test sessions and supported versions are available. Record live agent version and observed results. If a test is unavailable, give exact manual reproduction steps and keep unverified capabilities disabled. Do not claim fixture simulation proves a real hook is supported.

Add docs/local-monitoring.md with dev commands, socket/setup/activation details and troubleshooting. Update docs/agent-capabilities.md with new observed evidence and docs/build-progress.md for 10–16. Run format, lint, typecheck, tests, build and pnpm check. Follow Graphify update instructions and distinguish independently failing/unverified checks. No commit, push, deployment or global settings modification.

Stop after Task 16. The following phase will use already authenticated devices to upload events through HTTP, persist a local SQLite upload queue, and render real sessions in the backend/dashboard. Defer transcripts, notifications and on-demand WebSockets to their respective tasks.
