# MA04–MA06 — Grok Build TUI and Cursor CLI compatibility

Read 00/01. Current first-party references (28 Dec 2026):

- https://grok.com/news/cursor-is-now-grok-build (Nov 30 unification)
- https://docs.grok.com/build/overview
- https://docs.grok.com/build/cli/reference
- https://docs.grok.com/build/features/hooks
- https://docs.grok.com/build/features/sessions
- https://docs.grok.com/build/cli/headless-scripting
- https://github.com/xai-org/grok-build
- https://cursor.com/en-US/cli
- https://cursor.com/changelog/cli-jan-16-2026 (legacy lifecycle hooks; verify old versions)
- https://forum.cursor.com/t/cursor-cli-chat-from-previous-message/147894 (legacy resume evidence; secondary community source, not normative)

## MA04 — identify actual runtimes, aliases and native sessions

The current TUI is `grok`; Cursor branding was unified with Grok Build, but legacy Cursor binaries may persist. Probe `grok --version/--help`, `agent --version/--help`, `cursor-agent --version/--help` if present; record resolved real paths and provider version. The current Cursor landing page uses unified installation and shows agent commands. Do not assume all installations are aliases. If identical proven runtime + history namespace/profile, use the same adapter and canonical identity, not two independent integrations. A genuinely legacy Cursor installation gets its own versioned adapter and provider namespace. If legacy binary/version no longer runs, explicitly report unsupported, not install an arbitrary similarly named package.

Verify correct interactive command:

```bash
grok
grok --resume <full-native-session-id>
grok sessions list
grok export <id> <temporary-output>
```

The docs distinguish assigning a new UUID with session-id from actually resuming; never use the new-session flag for resume. Probe candidate legacy Cursor `agent`/`cursor-agent --resume <id>` via version-matched help and true sessions; don't rely on an old community post. Verify provider-native discovery scoped to workspace/profile and actual ID in session hook or supported machine-readable interface.

Current Grok docs describe local session storage shared across its TUI, headless and ACP; test exact identity and whether a loaded conversation stays the same session. Native /resume, /fork, session switch and background tasks need tests. Cross-tool import/continuation commands (including Claude or Codex import) may create a Grok-owned conversation; record lineage only if exact and verified, never merge Matka records across providers automatically.

## MA05 — hooks, monitor, activation and history

Documented current native personal hooks use a JSON file in ~/.grok/hooks/; project hooks use .grok/hooks/. Grok also discovers Claude settings and Cursor-compatible hooks. Use dedicated Matka-owned minimal hook config and local command shim with valid argv; verify neutral result and actual event payloads. Do not auto-trust a project or pass trust/approval shortcuts. Audit discovered config with the native inspection facility (candidate grok inspect --json) in isolated workspaces. Preserve existing hooks and don't double-count Matka Claude/Cursor compatible configs. Test same project with Claude and Grok open simultaneously, both hooks installed, no duplicate or misattributed records.

Current docs name lifecycle hooks SessionStart/SessionEnd, UserPromptSubmit, PreToolUse, PostToolUse, PostToolUseFailure, PermissionDenied, Stop/StopFailure, Notification, subagent and compaction events. Actual native hook payload is documented with hookEventName, sessionId and cwd (and provider-specific tool fields). Environment provides GROK_SESSION_ID/GROK_HOOK_EVENT. Capture real fixture for each relevant event; compare both identifiers, validate trusted runtime and generation. A PermissionDenied hook is NOT a permission-request waiter; a Stop hook is turn end, not necessarily process death or safe prompt readiness. Exit/timeout handling is provider-specific; short-circuit monitoring safely without turning a failed log hook into an approval decision or altering execution. Set time budgets aligned to actual installed version, especially short SessionEnd budget. For legacy Cursor, verify documented supported .cursor/hooks.json scope, field names and event coverage in the installed version, not IDE hook assumptions. Native TUI/desktop/legacy surface discrimination mandatory.

Use Matka-Session-Resume invariant for all modes. Current native export supports local Markdown transcript; inspect exact session and output schema with a synthetic conversation, then optional user-consented read-only import, provenance and dedupe. Never use plaintext export as full historical hook data; sanitize and remove temporary exports. No automatic clipboard or provider cloud share. If old Cursor history cannot be accessed reliably, leave optional import unavailable while live tracking works.

## MA06 — controls and real gate

Investigate native ACP documented surface (`grok agent stdio` per CLI docs) or other supported owned live channels. Prove whether the existing interactive TUI can be controlled through the channel without a second copy; headless prompts or export cannot prove it. Map genuine questions, permission prompts, notifications and idle prompt steering only if actual native target/waiter supports it and Matka existing consent/arbitration is satisfied. Do not assume Grok's own remote mobile control grants third-party API access. Unavailable capability must be disabled, not emulated through force flags or unsafe terminal keys.

Execute tests for primary and each legacy runtime claimed: new and old untracked session manual and managed attached/detached, previously tracked exact resume same Matka session/run + old logs unchanged and new append, native session switches, fork/import distinctions, concurrent sibling isolation, duplicate imported hooks, wrong ID/cwd/profile, absent binaries, missing credentials, legacy alias resolution, tool success/error/denial, safe real intervention/idle prompt when supported, no duplicate daemon/WSS. Compare CLI native ID to hook, DB, UI and actual conversation sentinel; run affected regressions. Report which aliases and legacy versions truly work, mark unverified explicit. Stop after MA06 with capability evidence before enabling controls.
