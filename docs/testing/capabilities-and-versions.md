# Capabilities and versions

Checked on 2026-12-25 before and during Part 02.

## Machine

| Item                   | Value                                                                                                                    |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Hardware               | AMD Ryzen 5 5600H, 12 threads, 30 GB memory, about 16 GB free disk                                                       |
| System                 | Ubuntu 24.04 x64. **macOS and Windows were not tested**                                                                  |
| Claude Code, Codex     | 2.1.358, codex-cli 0.180.0                                                                                               |
| Node, pnpm, TypeScript | 24.10.0, 10.20.0, 5.9.3                                                                                                  |
| PostgreSQL, Docker     | 17.12 in a container, 29.9.3                                                                                             |
| Tests                  | Vitest 4, fast-check 4.11, playwright-core with Chromium, axe-core 4.14.1                                                |
| Devices                | One physical computer. "Machines" are namespaces with their own home, credential, machine ID, sockets, daemon and agents |
| Accounts               | Clerk development instance, two test people created and deleted per run. No agent accounts were used                     |

## Agents

| Mechanism                                   | Claude Code                                                | Codex                                                        |
| ------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------ |
| Approve or deny through a hook              | Supported                                                  | Supported                                                    |
| Free text to the same session               | Supported, as the answer to its own question               | Supported, as a message to an idle session                   |
| Free text answer to a question of the agent | Supported                                                  | **Not supported by hooks.** Matka says so and offers nothing |
| Message to an idle session                  | **Not offered.** Claude Code marks it as not from the user | Supported while its shared local server runs the session     |

Both agents therefore have one verified way to receive free text in the same session. Details are in [agent capabilities](../agent-capabilities.md).

## References

All were opened on 2026-12-25 and answered with status 200. The Codex addresses in the plan now lead to learn.chatgpt.com.

| Source                                                                                                                                                                                                                                                                                                    | Used for                                                                                                 |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| [Claude Code hooks](https://code.claude.com/docs/en/hooks)                                                                                                                                                                                                                                                | `updatedInput`, PermissionRequest and its missing tool use ID. Protocol family, live lab                 |
| Codex [hooks](https://learn.chatgpt.com/docs/hooks), [app-server](https://learn.chatgpt.com/docs/app-server)                                                                                                                                                                                              | Hook trust, 600-second default, `unix://`, `turn/start`, `thread/loaded/list`. Protocol family, live lab |
| fast-check [start](https://fast-check.dev/docs/get-started/), [model-based testing](https://fast-check.dev/docs/guides/model-based-testing/)                                                                                                                                                              | Seeds, shrinking, comparing with a simpler model. State, storage and delivery families                   |
| [PostgreSQL locking](https://www.postgresql.org/docs/current/explicit-locking.html)                                                                                                                                                                                                                       | One lock order everywhere against deadlocks. API and delivery families                                   |
| [SQLite atomic commit](https://www.sqlite.org/atomiccommit.html)                                                                                                                                                                                                                                          | What a killed process may leave. Storage family                                                          |
| [RFC 9110](https://www.rfc-editor.org/rfc/rfc9110.html)                                                                                                                                                                                                                                                   | Idempotent repetition, 401, 403, 409 and `Retry-After`. API family, contract snapshots                   |
| [Server-sent events](https://html.spec.whatwg.org/multipage/server-sent-events.html)                                                                                                                                                                                                                      | Framing, and a comment every 15 seconds or so. Web family                                                |
| OWASP [REST assessment](https://cheatsheetseries.owasp.org/cheatsheets/REST_Assessment_Cheat_Sheet.html), [WebSocket](https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet.html), [authorization](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html) | Origin check, message limits and rates, checks on every request, deny by default. API and wire scenarios |
| [Playwright accessibility](https://playwright.dev/docs/accessibility-testing)                                                                                                                                                                                                                             | axe-core tags, and that it cannot replace manual checks. J38 and the web family                          |
| Design references                                                                                                                                                                                                                                                                                         | In [dashboard decisions](../design/ux-decisions.md#references)                                           |
