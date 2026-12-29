# RA03 — native slash commands and side questions

Read 00 plus existing remote input/intervention safety contract. This is provider-native command execution, not a new prompt parser or command shell.

## Discovery and catalog

- Extend current capability registry with command descriptors: canonical provider command ID/name/aliases, short description, parameter schema/required args, supported runtime version and surface, required state, scope (root/verified child/side/local-only), effect category, confirmation requirement, provenance and discovery timestamp.
- Prefer documented native command enumeration/API or verified native configuration/skills metadata within allowed project/profile. Where unavailable use a small, version-pinned documented allowlist verified on actual runtime; do not invent commands or assume aliases work. Refresh on relevant session/profile/project/version change. Never crawl secrets or upload skill bodies by default.
- Custom skills/commands may execute tools or change state. Discover authorized metadata only; invocation requires exact supported native channel and original native policy. Never execute command config text in Matka backend.
- UI opens searchable picker on leading slash; filter by provider, current runtime context and state. Show argument help, unavailable reasons, danger/confirmation. Unknown slash command rejects by default; user may explicitly choose send literal as ordinary message (distinct intentional action, never silent fallback). Ordinary prose containing a slash is still prose.

## Routing and policy

Classify native query/read, side conversation, normal skill invocation, configuration mutation, destructive lifecycle/state command, local UI-only and unsupported. Start with a small verified safe allowlist. Commands affecting history/model/permissions/session switching/destructive actions require appropriate explicit confirmation and native safeguards; if cannot safely represent, disable. Do not expose bypass permissions, shell escape, auth/token management, arbitrary keystrokes or commands that alter Matka identity without proof.
Use same typed remote command service as existing prompts with separate capability and explicit per-session control consent. Bind provider command ID, typed args, exact native session/root or verified child ID, current generation/target lease, actor, expiry, idempotency and current state. Revalidate locally. Native command result must be distinguishable from mere delivery and ordinary chat. Respect native waiters; don't send into permission dialogs, shell or mismatched foreground agent. Existing optional proven tmux input path may only be used under its existing opt-in guards and actual per-command routing/state validation; no blind send-keys or TUI scraping fallback.
Hook-only/manual session may have a read-only catalog but remote invoke stays unavailable unless it has a verified live control route. No new native process to simulate an existing session command. Headless/API surface isn't equivalent to interactive TUI. No hidden reasoning or internal prompt extraction.

## Claude /btw case

Desired UX: ask a quick side question about the active conversation without inserting it as a normal follow-up, interrupting the main task, or permanently altering its context. Show a separate compact side-question panel with asking/answering/completed/failed and explicit target session. Keep main task state and transcript unchanged except genuine provider events.

- Verify installed Claude version, actual interactive behavior (including busy vs idle and whether side request can run during active work), native side-question invocation channel and event correlation. Native docs may describe UI behavior but not a programmatic API.
- If supported, invoke exactly native /btw with validated text, associate side question + answer with unique interaction ID, parent native session, generation and actual native correlation. Store as side interaction only, under existing consent/retention; do not inject answer back into main chat. Preserve main stream concurrency; don't cancel/queue main task merely because side panel opens. Allow closure without killing task. Reconnect restores known status, never repeats question automatically.
- Native internal SubagentStop may also refer to side questions or prompt suggestions; do not automatically classify as user-visible task subagent. Use verified event correlation; ambiguous events appear unclassified or not surfaced.
- If provider cannot expose distinguishable side answer or safe invocation on specific mode/version, label unavailable or local-only. Never fake /btw with another model call, duplicated main context, new session or standard prompt.
- Check relevant command behavior on Codex, Cursor, Grok, Copilot, Google runtime; only enable documented and native-tested commands. Do not give all providers a /btw equivalent automatically.

## Official evidence entry points

Verify current version/source in implementation:

- Claude hooks: https://code.claude.com/docs/en/hooks
- Claude subagents: https://code.claude.com/docs/en/sub-agents
- Claude agent view: https://code.claude.com/docs/en/agent-view
- Claude skills: https://code.claude.com/docs/en/skills
- Codex harness/app-server overview: https://developers.openai.com/blog/codex-as-a-platform (not proof of TUI slash execution)
- Copilot CLI /fleet: https://docs.github.com/en/copilot/how-tos/copilot-cli/use-copilot-cli/speed-up-task-completion
  For other providers follow official docs/release notes and observed installed CLI help; not third-party examples as proof.

## Gate

Test discovery, stale version, custom metadata, missing args, unknown command, explicit literal, unsafe command blocked, native confirmations intact, wrong target, queued/busy/offline, child focus change, concurrent commands and prompt/permission arbitration, lost ACK, reconnect, native errors, correct side answer separated/no main task disruption and no fake subagent. Demonstrate actual /btw in same native session if feasible/authorized; document exact unsupported mode otherwise. Run existing remote prompts and permission regressions.
