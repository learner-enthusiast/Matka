# Matka — multi-provider terminal agent extension (MA01–MA16)

**Research snapshot:** 28 December 2026. **Status:** implementation plan; not a verified implementation. The owner reports the original E01–E23 architecture extension is complete. Read the current repository, AGENTS.md, build-progress, capability matrix, original plan and Matka-Session-Resume-Extension.md before changes. The latter's same-session continuation invariant is mandatory. Do not repeat earlier architecture phases or rewrite completed modules.

## Product scope

Extend Matka from Claude Code/Codex to the following local agent terminal surfaces while reusing the existing singleton daemon, hooks, private tmux, durable WSS/spool, backend, web/mobile/desktop, authorization and MCP services.

| Matka canonical target | Native executable(s), candidates to verify                                | Priority        |
| ---------------------- | ------------------------------------------------------------------------- | --------------- |
| grok                   | grok (current Grok Build TUI)                                             | primary         |
| cursor                 | agent / cursor-agent (legacy Cursor CLI or verified alias of unified TUI) | compatibility   |
| copilot                | copilot (standalone GitHub Copilot CLI)                                   | primary         |
| antigravity            | agy (Google Antigravity CLI)                                              | primary         |
| gemini                 | gemini (legacy Gemini CLI)                                                | compatibility   |
| claude, codex          | existing native executables                                               | regression only |

On 30 Nov 2026 the vendor [announced Cursor and Grok Build's unification](https://grok.com/news/cursor-is-now-grok-build); the current terminal is Grok Build TUI, with Cursor's harness. The [Cursor CLI page](https://cursor.com/en-US/cli) still shows an agent command and unified install flow; branding is not proof of shared binary or session storage. Detect exact version and binary identity, use one adapter when compatibility is proven, otherwise isolate legacy behavior. Avoid duplicate installations/hook registration. On 19 May 2026 [Google announced the transition](https://developers.googleblog.com/an-important-update-transitioning-gemini-cli-to-antigravity-cli/) to Antigravity CLI; consumer Gemini CLI access through the specified subscriptions/free Code Assist ended June 18. [Legacy Gemini CLI documentation](https://geminicli.com/) describes limited transitional reference/access for eligible enterprise or paid API-key users. Treat Antigravity as primary; support legacy Gemini only when the actual installation/account still works. Do not confuse it with generic Gemini API CLI or IDE agents.

## Non-negotiable experience

For every supported surface, support native/manual activation with Matka foreground or detached, managed attached, managed detached, exact-ID resume, and all existing monitoring/control features **where independently verified**. The intent is strongest achievable parity, not fictional parity. A missing native ability must be explicit, not faked by a fresh chat or unsafe terminal injection. Verify permissions, questions, free-text prompts and remote inputs separately. A feature advertised supported requires a real native end-to-end test in that mode/version. Desktop/IDE and provider-hosted cloud agents are not automatically covered; do not intercept them or enable provider-native remote control by default.

Resume the exact prior native conversation. If Matka already tracked it, reopen the original Matka session and original run ID; append to the same logical log history/storage, one dashboard entry, no replacement run. If not previously tracked, begin capture on explicit activation and register once. Original native session ID is the namespaced conversation idempotency key. New execution generation only for fencing; logical session identity remains unchanged. Optional opt-in historical transcript import may fill verifiable gaps; never fabricate old hook/terminal events or read hidden reasoning.

## Implementation stages

| ID        | Implementation                                                             | File |
| --------- | -------------------------------------------------------------------------- | ---- |
| MA01–MA03 | Audit, provider registry, identity, hook install/runtime capabilities      | 01   |
| MA04–MA06 | Current Grok Build and legacy Cursor/alias verification                    | 02   |
| MA07–MA09 | GitHub Copilot CLI                                                         | 03   |
| MA10–MA12 | Antigravity and legacy Gemini                                              | 04   |
| MA13–MA16 | End-to-end parity, mixed-provider regression, performance and release gate | 05   |

Use file 06 for one Codex execution prompt per stage, stopping at each gate. Previous Matka architecture remains authoritative and is not to be re-run. Make the minimal additive integration changes, propose any required schema migration and obtain approval as required by existing project rules. Never reset provider state or modify existing global configs in tests. No paid calls, credential acquisition, installation requiring privilege, commit, push, publish or deploy without authorization. Document blockers individually and continue independent work. Source references in per-provider files are first-party starting points; re-fetch version-matched docs and inspect installed CLI help/actual behavior.

## Definition of done

Real verified launches for every advertised provider/version/mode; exact identity and session continuity through hooks and storage/UI; existing WSS and controls remain intact; real verified prompt/permission/question support only where safe; accurate unavailable/partial labels elsewhere. Targeted regression evidence and documented installation/uninstallation, privacy, capability matrix and reproducible tests. No claim of perfect coverage based on fixtures or documentation alone.
