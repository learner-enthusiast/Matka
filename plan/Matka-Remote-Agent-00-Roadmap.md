# Matka — remote agent lifecycle, native commands and subagent visibility

## Incremental extension roadmap (RA01–RA06)

### Execution directive

Read AGENTS.md, actual repository code, current build-progress and existing design/test documents. Treat the existing Matka architecture as the baseline, not as a task to recreate. This package extends the previous architecture, session-resume and multi-agent extension; it supersedes only the earlier restriction on remote launch (now explicitly approved). The actual source and installed provider versions are authoritative. Locate prior docs by name or equivalent in the repo:

- Matka-Extension-00-Architecture-and-Roadmap.md and phases 01–05.
- Matka-Session-Resume-Extension.md.
- Matka-Multi-Agent-00-Roadmap.md and phases 01–06.

The owner reports the previous architecture work completed. Verify actual implementation before changes; do not assume all provider extensions or clients are implemented. Do not repeat earlier implementation campaigns. Record baseline checks and fix only blockers directly relevant to this extension, with an explicit explanation. Keep the existing daemon, CLI, manual hooks, managed tmux runtime, process ownership, single authenticated outbound device WSS, durable spool/queues, backend persistence, auth, client feeds and consent controls. No new orchestration engine, cloud agent runtime, generic SSH gateway, port forwarding, second connection per agent, or remote shell API.

### Approved scope and order

| Task | Work                                                              | Priority                                  | Dependency                       |
| ---- | ----------------------------------------------------------------- | ----------------------------------------- | -------------------------------- |
| RA01 | Machine capability/profile/project discovery and launch policy    | P0                                        | Baseline audit                   |
| RA02 | Remote independent session start/resume and lifecycle             | P0                                        | RA01                             |
| RA03 | Native slash command discovery/execution (including Claude /btw)  | P1                                        | Existing safe input and RA01     |
| RA04 | Native subagent discovery, hierarchy, logs and result correlation | P1                                        | Existing identity/event pipeline |
| RA05 | Web/mobile/desktop and scoped MCP integration                     | P0 for launch, P1 for commands/visibility | Corresponding feature            |
| RA06 | Verification, security review, docs and release gate              | Required                                  | All implemented tasks            |

Implement phases in order; client changes may be delivered alongside their backend phase. Direct native child interaction is P2 and only enabled with actual proof of exact child routing. No Matka-directed subagent scheduler or automatic delegation.

### Four distinct entities

1. Device: existing authenticated Matka machine, online independently of native agent processes.
2. Root session: independent native conversation started locally or remotely; not a child merely because it shares a device/project.
3. Native child: provider-owned subagent/fork/task/team member, represented only with verified lineage, type and identity.
4. Execution generation: internal incarnation/fencing metadata for a process, never a new logical session/run upon resume.

A slash command is not necessarily a prompt, child or shell command. A /btw question is a separate side interaction presented out of the main conversation, only if native behavior is verified. Don't infer every internal worker is a user-visible subagent.

### Hard invariants

- Existing manual/native tracking works without a remote launch feature; existing detached execution remains unchanged.
- Same verified original native conversation ID -> same original Matka session/run, dashboard entry and logical log history. Append, don't split history. First-track prior unmonitored conversation on consented activation; display gaps. Historical import separate opt-in, supported history only.
- Scope native identity to authorized owner/tenant, device, provider/runtime and profile; enforce atomic uniqueness and exact proof. Never match by cwd, PID, title, pane or last session alone. Native IDs are conversation keys, not per-event or per-command keys.
- Every side effect is a typed, expiring, idempotent operation with actor, target, policy, consent and current execution generation checks. Provider security defaults and native approvals remain intact.
- Device registration/online status never grants remote launch access by itself. Local policy, authorization and revocation are enforced on both backend and daemon.
- Provider/version/surface capability registry is the single source of truth. Documented is not synonymous with native-tested. Unverified operations must be unavailable with reasons; read-only/manual fallback where appropriate.
- Schema/API additions: reuse first. If applicable project rules require approval for migration, present additive migration, backfill/collision/rollback plan and pause affected change until approved; proceed with unaffected work.
- No release, commit, push, publishing, dependency install or paid native calls outside existing project approval rules.

### Provider scope

Claude Code, Codex, Cursor Agent, Grok Build, GitHub Copilot CLI, Google Antigravity CLI/Gemini CLI (only actual supported installations). Preserve other registered providers. Never assume Cursor/Grok or Antigravity/Gemini are the same runtime; prove aliases and profiles before sharing identity. No new vendor integration just to claim parity.

### Evidence and delivery

For each phase record current implementation paths, actual provider versions/surfaces, official source links, sanitized fixture provenance, tests and actual observed results, unknown/unsupported/blocked features, and remaining decisions. Use the existing capability matrix and progress docs, not parallel tracking systems. Provide a concise summary with changes, regressions, migration decisions and blockers. Do not report unrun smoke tests as passed.

### Deliverables

01 remote launch/resume; 02 slash commands; 03 subagent visibility; 04 client surfaces; 05 verification/docs; 06 execution prompts. Read all relevant constraints before implementation.
