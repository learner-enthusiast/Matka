# Matka — Tasks 05–09 — Agent capability tests

Implement a small local-only proof of the Claude Code and Codex CLI hook contracts. Produce sanitized fixtures, a reproducible test harness and a capability matrix before relying on these integrations. Authentication, database schemas, device pairing and the Ink CLI are reported complete. Verify the current checkout, preserve working code, read AGENTS.md, Matka-Codex-Plan.md and docs/build-progress.md, and follow the existing Graphify workflow. Complete 05–09 in order and stop.

## Boundaries

- Use TypeScript, pnpm, Zod, Vitest and existing package conventions. No server, database, network ingestion, background daemon, remote approvals or notification publishing in this task.
- Use temporary homes/projects and supported agent configuration options. Do not edit real global settings, real projects, credentials or installed services. Never copy personal agent credentials or conversation history into a test environment.
- No PTY wrappers around agents, keystroke injection, modified agent binaries, trust bypass flags or approval-policy weakening. Monitoring itself must call no model. A harmless live test may use the developer's normal agent account only with their authorized setup.
- Verify official docs against installed versions: https://code.claude.com/docs/en/hooks, https://code.claude.com/docs/en/skills, https://developers.openai.com/codex/hooks/ and https://developers.openai.com/codex/skills/.
- Record agent version, OS, source links, test method and observed behavior. Distinguish documented, fixture-tested, live-verified, unsupported and unverified. If a CLI or isolated authenticated test profile is unavailable, complete independent fixture tests and supply the exact harmless manual test procedure. Do not claim a fixture proves actual agent behavior.

## 05 — Build a safe local hook probe

Build a development-only TypeScript hook probe with the existing CLI toolchain or a focused scripts/agent-probe directory. Do not register a fake production command.

Read bounded JSON from stdin and validate the expected agent and hook event. Extract documented session identity and event name directly from agent payload. Generate a restricted local report with timestamp, event type, pseudonymous per-test session correlation, field shape and presence of a transcript-path field. Keep raw prompts, commands, file contents, paths to private files, conversation transcripts and secrets out of the report. Reserve stdout for the agent's documented hook-response contract. A malformed/oversized payload or local error must fail quickly with neutral/no-decision behavior.

Create sanitized fixtures for startup, user prompt, tool start/end, turn stop, cancellation and session end as supported. Use obviously synthetic IDs. Test malformed JSON, unknown and mismatched events, missing session ID, input limits and concurrent invocation. Demonstrate two sessions in the same directory have distinct identity. Do not use cwd to infer session.

## 06 — Claude Code experiments

Inspect installed version and documented hook configuration scope. Use an isolated scratch project. Establish:
- Which lifecycle hooks are supported, including SessionStart, UserPromptSubmit, PreToolUse, PostToolUse, Stop, SessionEnd and interruption/notification events where available.
- Exact identity and event fields, transcript path availability and top-level versus subagent semantics.
- Difference between turn completion, session termination and interruption.
- PermissionRequest behavior: does a waiting hook pause the terminal approval prompt, what timeout applies, and what happens on cancellation? Record documented allow, deny and no-decision responses and observed fallback.
- Whether exact user-entered control commands can be consumed locally with sensible terminal feedback.

Only exercise allow/deny deliberately on an isolated harmless test operation. Production-like probe behavior remains neutral. Never enable automatic approvals. Record sanitized input/output examples, timing and unsupported or unobserved fields.

## 07 — Codex CLI experiments

Run the equivalent isolated experiments for Codex. Verify its hook review/trust requirements and preserve them. Establish supported lifecycle events, current session and turn ID fields, transcript pointer behavior, and main-thread/subagent identity. Verify PermissionRequest response shape, waiting behavior, fallback, cancellation, timeout and differences by approval mode. Verify Stop, interruption and SessionEnd evidence where supported.

Keep separate adapters' fixture data and reports. Do not assume Claude Code response formats or event semantics apply to Codex. Never edit internal trust records or use trust bypass flags. Mark unverified capability disabled.

## 08 — Prove per-session activation

Intended UX:
- Claude Code: /matka start, /matka stop, /matka status through a supported personal skill.
- Codex: $matka start, $matka stop, $matka status or selection through /skills where supported. Do not assume arbitrary plugin-defined slash commands exist.
- Both: user can explicitly request tracking in natural language, use an exact control command, or choose a specific locally discovered session.

Verify how identity is obtained in the current agent version. Claude's skill session-ID substitution and Codex's hook session ID are candidates. Verify what the UserPromptSubmit hook receives for exact commands and whether the agent can later reach a local socket under its normal sandbox policy. Do not weaken the sandbox.

An explicit standalone allowlisted activation message may identify the current session. Never infer consent from substring matches in pasted content, tool results, transcripts or model-generated messages. For natural-language skills, enable tracking only with a trustworthy explicit user consent signal. If that signal cannot be established, require a deliberate confirmation using an exact user-entered command or local session selector. Record the actual supported UX and whether activation itself requires model inference or permissions.

Test two sessions in the same working directory, activation of A only, ambiguous ID, resumed conversation and pasted prompt-like text. Do not build the production tracking registry yet.

## 09 — Separate permission replies from idle wake-up

Investigate agent-side mechanisms for a session that has actually finished a turn. Review Claude asyncRewake if supported and documented Codex app-server/attach capabilities where relevant. Permission hook wait, Stop hook, truly idle conversation and network delivery are different concerns. Record whether a reply can wake the same conversation, how it is interpreted, deadlines and races with user terminal input.

Use only harmless isolated experiments with appropriate user authorization. Never inject terminal keys, start a new conversation pretending it is the old one or approve anything by default. If idle wake or remote permission support is unverified, keep it disabled. Metadata monitoring must remain possible independently.

## Deliverables and checks

- Safe local probe and focused unit tests.
- Sanitized per-agent payload fixtures.
- Reproducible temporary configuration and cleanup steps.
- docs/agent-capabilities.md with the matrix of agent/version, identity fields, events, terminal waiting, no-decision fallback, supported activation syntax and idle wake evidence.
- Actual or explicitly unverified evidence for two sessions in one directory.
- Exact proposed user-scope hook/skill installation locations and supported commands for the next task.
- Update docs/build-progress.md for 05–09. Run applicable formatting, linting, typecheck, tests, build and pnpm check. Update Graphify per repo instructions.

Do not commit, push or deploy. Stop at 09. Tasks 10–16 will implement protocol, adapters, local IPC, daemon and opt-in session tracking.
