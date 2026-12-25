# Hook coverage

Every hook that `matka setup` installs, on 2026-12-25 with Claude Code 2.1.358 and codex-cli 0.180.0. In the live lab, a recorder of its own saw each hook independently of Matka. Its list was compared with the rows in PostgreSQL, and the end of the session was read on the page.

| Hook                        | Claude Code | Codex       | Becomes                                                    | On failure of the hook                                                  |
| --------------------------- | ----------- | ----------- | ---------------------------------------------------------- | ----------------------------------------------------------------------- |
| SessionStart                | Live ¹      | Live ¹      | `session.started`, or nothing for an untracked session     | Session appears with its next event                                     |
| UserPromptSubmit            | Live        | Live        | `prompt.submitted`                                         | Event missing                                                           |
| UserPromptExpansion         | Live        | Not offered | Answers `/matka …`. No event                               | Claude Code sends the command to the model, which is told to do nothing |
| PreToolUse                  | Live        | Live        | `tool.started`                                             | Event missing. The tool runs                                            |
| PermissionRequest           | Live        | Live        | `permission.requested`, and with consent a question        | The agent asks in the terminal                                          |
| PostToolUse                 | Live        | Live        | `tool.finished`                                            | Event missing                                                           |
| PostToolUseFailure          | Live        | Not offered | `tool.finished`, failed                                    | Event missing                                                           |
| SubagentStart, SubagentStop | Live        | Live        | `subagent.started`, `.finished` under the parent's session | Event missing                                                           |
| Stop                        | Live        | Live        | `turn.completed`                                           | State stays until the next event                                        |
| StopFailure                 | Live        | Not offered | `turn.failed`                                              | State stays until the next event                                        |
| Interrupt                   | Live        | Live        | `turn.interrupted`                                         | State stays until the next event                                        |
| SessionEnd                  | Live        | Live        | `session.ended`                                            | Session is called unknown after a while                                 |

¹ A session is always untracked when it starts, so this hook normally creates no event. In Claude Code, compacting the conversation starts the same session again. That event was followed to the page. Codex did not report one for its compaction.

| Checked for                    | By                                                                                   |
| ------------------------------ | ------------------------------------------------------------------------------------ |
| Payload and session identity   | [Captured payloads](../../scripts/agent-probe/fixtures), `protocol` family, live lab |
| Nothing private in events      | `protocol` and `api` families with planted secrets, J24, J40                         |
| Malformed input, no daemon     | `protocol` family, `apps/cli/test/daemon.test.ts`, J34                               |
| Order                          | J04, J05 with sequence numbers on the page                                           |
| Waiting, late and lost answers | `delivery` family, J17 to J21, J25 to J28                                            |

The lab drives the agents through their headless protocols. How the terminals look is unverified, as is a real `/hooks` review in Codex. The lab uses managed policy there. Hooks that Matka does not install are listed in [agent capabilities](../agent-capabilities.md#hooks-that-exist-and-hooks-that-matka-uses).
