# MA07–MA09 — standalone GitHub Copilot CLI

Read 00/01 and reuse already verified provider integration work. First-party references researched 28 Dec 2026:

- https://docs.github.com/en/copilot/concepts/copilot-surfaces/copilot-cli
- https://docs.github.com/en/copilot/how-tos/copilot-cli/use-copilot-cli/chronicle
- https://docs.github.com/en/copilot/how-tos/copilot-cli/use-copilot-cli/work-with-multiple-sessions
- https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/use-hooks
- https://docs.github.com/en/copilot/reference/hooks-reference
- https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-config-dir-reference
- https://docs.github.com/en/copilot/how-tos/copilot-cli/use-copilot-cli/steer-remotely
- https://docs.github.com/en/copilot/how-tos/copilot-sdk/troubleshooting/compatibility
- https://docs.github.com/en/copilot/how-tos/copilot-sdk/features/session-persistence

## MA07 — actual standalone CLI and exact sessions

Detect trusted standalone `copilot` executable/version/help. Do not confuse it with the GitHub CLI extension (`gh copilot`), Copilot IDE extension, Copilot SDK-created session, hosted cloud agent, or GitHub account sync. Matka support is for the terminal execution its daemon can verify. Use existing user authentication and organization policy; no tokens in process logs or auto-auth. Never enable GitHub history sync, generate share links or delegate to cloud automatically.

Expected native commands (verify installed version):

```bash
copilot
copilot --resume <full-native-session-id>
```

Documentation supports IDs, prefixes and names, but Matka must resolve full exact verified ID and not use --continue, name, or latest as durable identity. /session info can expose native session ID for verification. Native /resume may switch current conversation inside the same process, /new can leave previous session active in background, /clear ends prior session and begins another, /fork creates independent conversation, /rewind changes provider history. Test all using isolated synthetic sessions. Distinguish actual foreground selection from native running state; a session switching out of view is not an ended process; preserve Matka records for each identity. Multiple conversation IDs can share one TUI/PID/pane. Matka must not send prompts or permission answers to background/sibling session just because its pane is attached. Existing terminal arbitration requires verified currently selected identity and state. When raw output is multiplexed, keep it pane-scoped or disable per-session stream; never duplicate/misattributed bytes.

Never treat Copilot resume warning as invitation to resume anyway: refuse duplicate active target and offer safe existing attach/status. For provider-native local/remote session picker, do not assume locally executing or select cloud sessions automatically. Only track local validated execution. Apply original Matka session/run continuity for reopened native ID, including previously untracked.

## MA08 — user-level hooks and exact JSON

Prefer dedicated user hook file under the documented Copilot config root hooks/ (default ~/.copilot/hooks; honor verified COPILOT_HOME). Repository hooks in .github/hooks/ and other policy/project/Claude-compatible layers can coexist; preserve them. Do not mutate policy hooks or auto-trust. The current reference describes camelCase event/input and compatible PascalCase/snake_case variants; choose one canonical native config dialect per installed version, normalize observed payloads explicitly, and test imported Claude hooks do not double-register or misclassify provider. Test root, subagent ID/parent ID, timestamp formats and event names with real fixture payloads. User-level hooks may remain loaded in a running TUI after uninstall; deactivate Matka consent immediately and document when restart is required.

Probe sessionStart (source startup/resume/new and sessionId), sessionEnd including /clear, userPromptSubmitted, preToolUse, postToolUse/postToolUseFailure, permissionRequest, notification, subagent and any documented version-matched lifecycle/turn-end hooks. Confirm I/O and timeout behavior; final process-exit hooks have very short shared execution budget in current docs. Do not rely on terminal text or sessionEnd for all paths; reconcile actual lifecycle. Notification is asynchronous observational data, not a blocking native waiter. Return verified neutral output only and preserve normal provider permission policy. Unknown event/identity never silently maps to another conversation.

Historical import: current docs describe per-session local files under the Copilot session-state directory; provider local Markdown export uses /share file or export alias. Prefer supported exact-session local read/export, never /share link, /share gist, cloud sync or account reindex. Do not read internal DB/auth/config indiscriminately. Verify immutable IDs/overlap; import optional sanitized records only with consent, exclude hidden reasoning, preserve actual prior Matka history and coverage gaps.

## MA09 — safe interventions and end-to-end gate

Copilot permissionRequest runs before the provider's normal authorization flow and a hook decision may short-circuit it; therefore logging hooks must stay neutral and must not treat observation as an approved request. Permission decisions via Matka require a separately verified real eligible waiter and explicit user decision, correct native ID, current generation, bounded timeout and provider policy compliance. Sandbox escape requires native interactive confirmation per documented provider exception; Matka must not override. On disconnection, timeout, uncertain request, cancellation or unrecognized waiter retain normal native approval path or policy denial as explicitly configured; never auto-allow. Preserve policy hooks and normal decisions. Native user questions such as ask_user may be exposed as tool lifecycle, but observing them does not prove ability to respond. Investigate documented SDK/JSON-RPC interfaces separately; an SDK-managed session is not proof of controlling an already-running CLI TUI. Provider-native remote steering from GitHub web/mobile is not Matka input API; no automatic enabling.

Test real new and resumed sessions with manual and managed attached/detached modes, old untracked activation, same original Matka record/log append, /new /resume /clear /fork /rewind including concurrently active/background sibling, repeated handshake/late events, alias/other Copilot surfaces, user-level hook merge/uninstall, no accidental cloud sync, auth/trust failure, exact user question/approval/deny and safe idle prompt when supported. Use unique harmless sentinels and sibling absence; demonstrate genuine native outcome and dashboard/MCP/DB association, not status text. Run mixed Claude/Codex/Grok/Copilot regressions with one daemon/socket and correct provider isolation. Mark unsupported/unverified capability unavailable. Stop after MA09.
