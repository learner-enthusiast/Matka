# Execution prompts — incremental multi-provider extension

Copy parts 00–06 into existing repo planning directory. Use the following prompts one at a time, in this order. The existing Matka architecture extension and session-resume invariant are the baseline. No need to rerun E01–E23. Use actual repository instructions, verify installed CLI versions and official docs at implementation time. Stop after each stage and review real evidence; do not silently ignore blockers, paid calls or schema migration approval requirements. Never use docs alone as verified runtime support.

## Prompt 1 — MA01–MA03: common integration contract

    Read Matka-Multi-Agent-00-Roadmap.md and
    Matka-Multi-Agent-01-Shared-Adapters-and-Runtime.md,
    applicable AGENTS.md and the existing Matka-Session-Resume-Extension.md.
    The previous Matka architecture is complete. Audit current source,
    capabilities and tests. Implement only minimal shared provider registry,
    version/alias resolver, identity and resume continuity, hook installation
    and event normalization contracts using the existing architecture.
    Persist original native ID scoped to owner/device/provider/profile.
    Previously tracked resume MUST reopen the exact existing Matka session
    and original run ID, appending to the same log history and dashboard row.
    Rotate only an internal execution generation. Never-tracked resume
    starts first tracking at opt-in activation. No duplicates, no stale actions.
    Preserve manual/managed foreground/detached setup, existing WSS, queues,
    permissions, consent, and Claude/Codex. Verify source, tests and docs.
    If a schema change is needed, propose smallest additive change and ask
    approval, complete unrelated work. No silent installs or paid calls.
    Record baseline and capability evidence. Stop after MA03.

## Prompt 2 — MA04–MA06: Grok Build and Cursor compatibility

    Read parts 00–02 and MA03 evidence. Verify official current Grok Build
    terminal docs, exact native installation, CLI flags, hooks and version.
    Inspect grok, agent, cursor-agent binaries independently. Use a shared
    adapter/canonical namespace only when identical runtime/history is
    proved; isolate distinct legacy Cursor runtime and report unsupported
    versions honestly. Native resume uses exact ID (not new-session flags).
    Implement manual activation, managed attached/detached, original-session
    resume and ongoing history; avoid duplicate Claude/Cursor-compatible
    hooks, wrong session/pane mapping, and unconsented imports. Test real
    provider sessions, hook payloads/version and native supported controls;
    headless/ACP copies are not proof of interactive TUI control.
    Add separately opted-in history import only where safe and verifiable.
    Run targeted + existing affected checks and record evidence, stop MA06.

## Prompt 3 — MA07–MA09: GitHub Copilot CLI

    Read parts 00, 01, 03 and prior evidence. Verify official standalone
    GitHub Copilot CLI docs and installed version. Extend existing integration
    and test native exact-ID resume in all supported manual/managed modes.
    Copilot can have multiple live native sessions inside one TUI/PID,
    including /new, /resume and /clear. Never assume pane = native session.
    Implement verified per-session mapping, neutral hooks with real dialect
    payloads, scoped reversible setup, original Matka session/run log append
    and optional local consented import. Respect all provider permission
    rules and distinguish observed requests from genuine waiters; never
    auto-allow or bypass sandbox, never enable cloud sync or remote sharing.
    Verify actual prompt/question/permission capability and stale/sibling
    isolation, mark unsupported unavailable. Run regressions; stop MA09.

## Prompt 4 — MA10–MA12: Google CLIs

    Read parts 00, 01, 04 and prior evidence. Antigravity CLI (agy) is the
    primary integration; verify actual current docs/hooks/schema/behavior.
    Resume by --conversation full ID; keep original Matka session/run and
    append history. Scope native hooks to CLI only with existing consent;
    verify conversation identity and late/missing lifecycle signals, in-TUI
    switch/fork, background execution, exact target, live controls and
    optional transcript import. Never infer that an ACP or headless copy
    controls an existing native TUI. Legacy Gemini CLI has distinct
    executable/config/session history and service eligibility; separately
    audit / test it where supported, report blocked if unavailable. Do not
    auto-migrate histories or confuse Gemini API CLI, model choice or IDE
    with terminal ownership. Protect unrelated Google surface settings.
    Verify real untracked/tracked resume in supported modes, existing
    provider regressions and capability evidence. Stop MA12.

## Prompt 5 — MA13–MA16: focused end-to-end verification and release gate

    Read all parts, baseline and implementation evidence, especially
    Matka-Multi-Agent-05-Verification-and-Release-Gate.md.
    Execute targeted real provider journeys and automated integration /
    property tests against the existing daemon/spool/WSS/queues/database/UI.
    Cover every advertised provider, installed version and eligible mode,
    same Matka session/run ID/log append, never-tracked activation, alias
    collision, concurrent provider sessions, in-process session switching,
    stale command fencing, consent, dedupe, optional history and actual
    supported prompt/question/permission capabilities. Prove exact native
    effects and sibling isolation. Missing native access is BLOCKED, not
    passed via mocks. Never inflate counts or repeat old extension campaign.
    Run current affected lint/typecheck/build/regressions and packaging.
    Fix actual root causes, rerun impacted checks, update capability matrix,
    progress and sanitized evidence. Report per-provider supported/partial/
    blocked/unsupported, honest limits and exact next actions. No commits,
    pushes, publication or deployment unless requested. Stop MA16.
