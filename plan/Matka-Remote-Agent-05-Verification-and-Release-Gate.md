# RA06 — targeted verification, docs and completion gate

Read 00–04. This is not a repeat of previous full architecture campaign. Validate the new code plus relevant existing regressions. Use isolated test profiles/homes/worktrees, sanitized fixtures, mock test broker and controlled temp DB as appropriate. Do not modify actual user sessions, global hooks, auth, provider profiles or production data. Obtain approval for paid/quota-consuming real tests, external installs or migrations as required.

## Capability evidence

Maintain existing versioned matrix per provider/runtime/profile constraints and mode (manual, managed attached, managed detached; SDK/app-server/ACP only when actually integrated):

- machine discovery, approved workspace, start, exact native ID handshake, resume previously tracked/untracked, initial prompt, stop/interrupt;
- native command list/invoke, command state/scope, custom skill discovery, side question invocation/result;
- child discovery, identity/lineage, lifecycle, transcript/result, native waiter routing, direct child message/cancel.
  For each: documented, fixture-verified, actual-native-verified, unsupported, unknown or blocked, evidence path, version and OS, date. Only actual-native-verified operations enabled or advertised. Do not infer native CLI behavior from SDK docs or another runtime. Verify current official docs and version/help; cite source links. Test installed Claude, Codex, Cursor, Grok, Copilot, Antigravity/Gemini only as applicable to real supported integrations. If missing auth/executable/permission, leave blocked/unverified and explain. No fictitious success.

## Acceptance scenario table

| Scenario                                        | Expected                                                                |
| ----------------------------------------------- | ----------------------------------------------------------------------- |
| Remote launch on device A while device B online | Exact A and authorized workspace; root independent; no B effect         |
| Two independent agents on same machine          | Separate verified native IDs, one daemon socket                         |
| Retry same command, lost ACK/crash windows      | At most one spawn; reconcile ambiguous window; no blind duplicate       |
| Same native resume requested concurrently       | Original Matka session/run and history, one execution, conflict handled |
| Prior never-tracked resume                      | First association; capture starts now; gap explicit                     |
| Same ID across different profiles/devices       | No incorrect merge; exact scoped identity                               |
| Device offline/revocation/expiry                | No unapproved delayed effect; explicit receipt                          |
| Path/argv/token/shell injection                 | Denied, no unsafe invocation or leaked secrets                          |
| Remote initial prompt while state unknown       | Not sent; truthful receipt                                              |
| Manual existing sessions                        | Continue monitoring unchanged; no unsolicited remote input              |
| Native /btw, where verified                     | Separate side answer; main unaffected; correct session/child scope      |
| Unsupported slash/unsafe command                | Disabled/rejected, no prompt or shell fallback                          |
| Parent creates concurrent/nested children       | Verified lineage/state; no duplicate root or misleading tree            |
| Missing child events/partial history            | Unknown/partial; no fabricated state or transcript                      |
| Child reports result                            | Real parent report remains linked; no synthetic duplicate               |
| Native /btw internal worker                     | Not mislabeled as a normal task child                                   |
| Stale generation/permission waiter              | Rejected; no current-state or side-effect mutation                      |
| Web/mobile disconnect, WSS reconnect            | Durable execution/receipt where host stays up; catch-up deduped         |
| Tenant/role/device revocation mid-stream        | No unauthorized reads/action; local policy rechecked                    |
| MCP mutation without new scope                  | Denied without side effects                                             |
| Retention, sanitization, path security          | No hidden reasoning/secret/unrelated history captured                   |

## Run and report

- Existing repo lint, typecheck, tests, build; targeted unit, integration DB and actual transport tests; security negative tests; affected manual/managed/resume/auth/log/approval regressions.
- Native smoke for supported mode and installed version: start remote, verify exact session ID and prompt; resume exact native ID from tracked + untracked; observe real side command result if exposed; request harmless native subagents and verify lifecycle/result; validate exit, reconnect, duplicate and stale action protections. Avoid unnecessary quota usage; capture actual evidence with redaction.
- UI browser and available mobile/desktop emulator, accessibility keyboard/focus/contrast, MCP real client handshake if exposed. Distinguish fixture/simulation, real native and not run. No test invented to satisfy matrix.
- Security review of daemon privilege, team isolation, local policy, idempotency/journal/command receipts, path validation, trust boundary, transcript/privacy, native permission workflow, revocation and throttling. Do not approve unsupported or unverified capabilities.
- Update existing progress, roadmap, capability matrix, ADR only if justified, tests and agent-first public docs. Docs public without login (no credentials or private paths), searchable, machine-readable Markdown/llms.txt if already used; explain device opt-in, launch/resume, available commands, /btw limitations, subagent visibility, security model, supported versions, troubleshooting and explicit unsupported states. No public/private dashboard boundary changes.
- Final report: exact files changed, test commands/results, versioned capability table, migration approval status, limitations, remaining issues and rollback instructions. Unsupported cells remain disabled. No release/deploy until appropriate approval. A phase is complete only when acceptance conditions are satisfied or explicitly recorded blocked; do not claim universal provider support.
