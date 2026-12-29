# MA10–MA12 — Google Antigravity CLI and legacy Gemini CLI

Read 00/01. First-party references researched 28 Dec 2026:

- https://developers.googleblog.com/an-important-update-transitioning-gemini-cli-to-antigravity-cli/
- https://antigravity.google/docs/cli/commands/resume/
- https://antigravity.google/docs/cli/conversations/
- https://antigravity.google/docs/hooks/?tab=cli
- https://antigravity.google/docs/cli/headless/
- https://antigravity.google/docs/ide/extensions/acp/
- https://antigravity.google/docs/cli/statusline/
- https://geminicli.com/ (legacy access/transition)
- https://geminicli.com/docs/cli/cli-reference/
- https://geminicli.com/docs/cli/session-management/
- https://geminicli.com/docs/hooks/reference/

Google Antigravity CLI is the primary new integration; Gemini CLI is a legacy compatibility target only where legitimate installed version/account access works. Provider generations are not interchangeable. Gemini model/API selection inside a different harness does not identify Google CLI.

## MA10 — Antigravity (agy) exact identity and lifecycle

Resolve trusted `agy`, verify version/help, workspace/account/project context and actual conversation ID. Current native docs:

```bash
agy
agy --conversation <full-conversation-id>
```

Do not use workspace-latest -c/--continue to resolve an exact Matka session. Native /resume can switch conversations and native Antigravity App imports may make copies; native /fork is separate. Compare actual ID and profile/workspace ownership, no cross-surface merging or cloud-agent management. Reuse existing manual/managed wrapper and tmux, preserving trust and permissions. Test actual local execution even though agent platform can coordinate background/remote agents; track only local verified targets, mark cloud/remote delegation unavailable unless separately supported.

Documented native hooks for CLI are in workspace .agents/hooks.json, global ~/.gemini/config/hooks.json or a plugin. Hooks in ~/.gemini/antigravity-cli/settings.json are not loaded per current docs. This is not Gemini CLI's hook schema and global config may affect other Google surfaces; install a Matka-owned declaration only with explicit scope consent and verified filtering, otherwise opt for isolated workspace/plugin integration preserving trust. Never copy Claude/Gemini hook configs or alter existing settings. Current reference uses named hook groups with differing nested handler layouts. Verify actual installed schema, loading, precedence, stdout/exit semantics, working-dir resolution and event ordering; neutral observer output must not injectSteps, terminate, or allow unsafe actions.

Probe documented SessionStart, PreToolUse, PostToolUse, PreInvocation, PostInvocation, Stop (verify exact availability and additional events by version). Native hook common fields include hookEventName, conversationId and cwd; transcriptPath can identify supported history. SessionStart documented at first model invocation, so CLI startup/idle resume may not fire immediately: do not claim live until a trusted identity observation, verify resume/startup timing and in-TUI switch; use verified supported native state/statusline only if needed, no fuzzy inference. No fabricated SessionEnd or permission/question event; distinguish loop Stop from process termination and multi-agent/background task state. Determine exact subagent attribution; unknown stays unknown.

## MA11 — history and safe input for Antigravity; legacy Gemini compatibility

Antigravity docs describe hook transcriptPath and a statusline transcript_path; path availability may lag. Optional exact-session transcript reading must be verified for the installed CLI and authorized owning profile; resolve bounded read-only file, reject path/symlink escapes, exclude provider internal artifacts, hidden reasoning and secrets. Do not scan entire ~/.gemini/ or import account/IDE data. Sanitize, label historical and dedupe; keep live tracking independent.

Antigravity includes documented `agy acp` and ACP permissions/question elicitation capabilities in supported clients; headless supports structured output/continue. Investigate with real native probes. ACP/SDK mode can be used when Matka is the established owner of that exact native session and the existing architecture can support it safely. Starting another ACP/headless process is not proof of controlling a running TUI. Do not silently substitute a headless conversation for TUI or route arbitrary remote-agent actions; only enable exact verified live prompt/question/approval capability with existing consent, waiter, generation and input arbitration. No auto/accept-edits mode changes.

Legacy `gemini` adapter: identify binary/version and confirm eligible auth/access before any native live claims. Current legacy docs list `gemini -r <session-id>`/--resume, session IDs and workspace scoping, plus synchronous hooks (e.g. SessionStart with source startup/resume/clear, BeforeAgent/AfterAgent, BeforeTool/AfterTool, and other version-specific hooks). Probe actual help/format (ID vs positional/index), not latest shortcut; verify exact session ID from supported native metadata. Audit documented user/workspace settings and hook format, preserve user's configuration and approvals, no broad discovery or unsafe mode. Legacy docs identify conversation history in ~/.gemini/tmp/<project_hash>/chats/; do not blindly read directories or reasoning summaries. Use exact owned supported record and separately consented bounded import only. Google migration/import between Gemini and Antigravity may copy conversation history; no canonical merge unless an officially documented and experimentally proven same-ID/same-history mapping exists. Otherwise distinct provider identity and optional verified lineage; never force history migration.

## MA12 — Google native release gate

Both variants claimed require native-version evidence, not only docs. Antigravity test manual hook install/user/workspace scope, no IDE leaks, explicit current runtime ID, new/old untracked and already tracked resume in manual and managed attached/detached, in-process session switch, fork/import, background/subagents, possible delayed SessionStart, structured events and native-auth/trust/missing history failures. Verify exact same Matka original session/run + append. Test optional transcript path not available, malformed/partial file, redaction and duplicate import; genuine remote prompt/permission/question only where supported, stale generation rejection. Legacy Gemini tests independently run same relevant matrix, verify hook schema and activation/resume with valid account; report blocked/unavailable if legacy service cannot run. No substituting Antigravity results as Gemini evidence.

Cross Google variants with mixed other providers on same daemon and workspace, verify no wrong-provider hook routing, IDs, consent, logs or input. Run affected existing regressions. Document explicit support bounds and stop after MA12.
