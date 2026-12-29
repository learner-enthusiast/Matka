# Verification of remote agents

RA01–RA06, on 2026-12-29, on one computer with Linux x64 (Ubuntu 24.04). It covers [starting, resuming and stopping agents from elsewhere](../remote-launch.md), [the agents' own commands](../native-commands.md), [subagents](../subagents.md), and the pages, phone screens and MCP tools for them.

This report was written before the change was committed. Nothing was published or deployed. The migration has run only on disposable databases.

## Outcome

| Agent           | Version            | Start, resume, stop | Own commands          | Subagents                | Model in the test              |
| --------------- | ------------------ | ------------------- | --------------------- | ------------------------ | ------------------------------ |
| Claude Code     | 2.1.358            | Yes                 | None                  | Each, and who started it | Scripted                       |
| Codex           | 0.180.0            | Yes                 | `/compact`, `/review` | Each, starter unknown    | Scripted                       |
| Copilot CLI     | 1.0.114            | Yes                 | None                  | Direct ones              | Scripted                       |
| Gemini CLI      | 0.41.2             | Yes                 | None                  | None                     | Scripted                       |
| Grok Build      | 2.0.25             | Yes                 | None                  | None                     | Real, with the owner's sign-in |
| Cursor CLI      | 2026.12.15-99da7c2 | Yes                 | None                  | None                     | Real, with the owner's sign-in |
| Antigravity CLI | 1.6.4              | Yes                 | None                  | None                     | Real, with the owner's sign-in |

**`/btw` cannot be used from elsewhere for any agent.** No agent offers a tested way to ask a side question from outside of its terminal. The page says so and offers no replacement.

## Added on the same day

The owner asked for the parts that were missing: a choice of the model, a list of earlier sessions, and both on the phone.

**Later that day** `/model` and `/effort` were added, the same on the dashboard and the phone. The table shows the last runs.

| Agent           | Models listed | Changed in the same conversation                                                                                            | Kept as the usual one |
| --------------- | ------------- | --------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| Claude Code     | By sign-in    | `opus`, low to `sonnet`, max. Both seen at the scripted model                                                               | No                    |
| Codex           | By sign-in    | `gpt-6.2-sol`, high to `gpt-6-luna`, low. Both seen there                                                                   | No                    |
| Copilot CLI     | By version    | `gpt-6.2-sol`, high to `claude-sonnet-5.5`, max. Both seen there, the first as a larger budget for thinking                 | No                    |
| Gemini CLI      | By version    | `flash` to `pro`, seen there. It has no effort                                                                              | No                    |
| Grok Build      | By sign-in    | `grok-4.6`, low to `grok-4.5`, high, with the real model                                                                    | **Yes**               |
| Cursor CLI      | By version    | `composer-2.5` to `cursor-grok-4.6-medium`, real. `grok-4.7` with low became `grok-4.7-low`, which the owner's plan refuses | **Yes**               |
| Antigravity CLI | By sign-in    | `gemini-4-hydrogen`, low to `gemini-helium`, medium, real                                                                   | No                    |

With the real models it was seen that the agent took the option, went on in the same conversation and answered a new question. The first runs of that day proved less for these three: the answer from before was still on the screen, and the lab took it for the new one. Which model answered is known only to its provider.

The list of earlier sessions was read from the real records of Claude Code, Codex, Copilot CLI and Gemini CLI in the lab, and holds the conversation that a person had there before Matka ran. For Grok, Cursor and Antigravity it was tested with files in their form only.

## What was real

| Layer                                 | Real                                                                              | Stand-in                                     |
| ------------------------------------- | --------------------------------------------------------------------------------- | -------------------------------------------- |
| Remote lab, all seven agents          | Agent, its interface and hooks, command line, daemon, tmux, WebSocket, PostgreSQL | Sign-in to Matka. The model for four of them |
| `/compact` and `/review`              | Codex, its shared server, Matka's own client                                      | Model                                        |
| Subagents, and `/btw` in the terminal | Agent and hooks, Matka's adapters and rules                                       | Model                                        |
| Browser journey                       | Chromium, the page's components, server, PostgreSQL                               | Next.js, Clerk, the machine                  |
| Phone                                 | The screens                                                                       | Phone, server                                |
| MCP                                   | The official client over HTTP, server, PostgreSQL                                 | Clerk, the machine                           |

After the last change to the product, the remote lab was repeated for the four agents with a scripted model, and the experiments for subagents, commands and `/btw`. It was not repeated for Grok, Cursor and Antigravity, to spare the owner's accounts.

## Acceptance

| Scenario                                   | Result            | Evidence                                                                                                                                             |
| ------------------------------------------ | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Start on A while B is online               | Pass              | Requests are bound to one machine. `launches.integration`: other people and machines see and get nothing                                             |
| Two independent agents on one machine      | Pass              | `launches-cli.integration`, one daemon and one connection                                                                                            |
| Repeated request, lost confirmation, crash | Pass              | One receipt for a key. Repeated deliveries start nothing. A daemon that is killed in between finds the run and does not start it again               |
| The same resumption twice                  | Pass              | The second gets `already_open` while the first runs. The machine handles requests one after another. Two sent at the very same moment were not tried |
| Resume one that was never tracked          | Pass              | Tested with four agents. History starts then, and the page says so                                                                                   |
| Same ID in another profile or machine      | Pass              | The identity holds agent, ID, settings directory and machine. `resume.test.ts` with scripts, not with two real profiles                              |
| Offline, revoked, expired                  | Pass              | Refused at once, or ended after a minute. Never started later                                                                                        |
| Path, argument, token, shell               | Pass              | There is no field for them. A leading `/`, `!`, `&` or control character is refused, and a leading dash stays text                                   |
| First message while the state is unknown   | Pass              | It counts as given only after the agent's hook. Otherwise `waiting` or `unknown`                                                                     |
| Sessions started by hand                   | Pass              | All earlier tests, and the campaigns below                                                                                                           |
| Native `/btw`                              | **Not available** | Seen only in Claude Code's own terminal                                                                                                              |
| Unsupported command                        | Pass              | Disabled with a reason, and refused by server and machine. No fallback                                                                               |
| Several and nested subagents               | Pass              | Nested ones with Claude Code. For the others see the table above                                                                                     |
| Missing events of a subagent               | Pass              | "Not known who started these", "End not reported", or a count                                                                                        |
| Result of a subagent                       | **Not collected** | Matka stores no conversation. Nothing is made up                                                                                                     |
| Internal helper of `/btw`                  | Pass              | Counted apart, with a real one                                                                                                                       |
| Outdated request or permission             | Pass              | A changed policy, agent or folder, or a run that somebody resumed since, is refused                                                                  |
| Page or connection lost                    | Pass              | The agent goes on. A reload shows the same receipt                                                                                                   |
| Access ends in between                     | Pass              | Checked again in each transaction, and by the machine                                                                                                |
| MCP without the scope                      | Pass              | The tool does not exist for it. Refused without effect and recorded                                                                                  |
| Storage and privacy                        | Pass              | The first message is deleted from the server once the machine has it. Logs hold IDs only                                                             |

## Checks

| What                                                    | Result                                                                                                                                                            |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lint, types and builds                                  | 77 of 77 tasks, with the tests                                                                                                                                    |
| Tests                                                   | 1,096 passed, 0 failed, 4 skipped, with PostgreSQL, Redis and tmux. 290 of the command line, 388 of the server, 56 of the pages and 62 of the phone app           |
| Remote lab                                              | The full journey of the four agents with a scripted model again on the final code. The change of a model with all seven, before the last correction of the daemon |
| Browser journey, `pnpm --filter @matka/gate lab:remote` | 12 of 12, each view at 1,000 and 320 pixels and with axe                                                                                                          |
| Campaigns, generated scenarios                          | Again on the final code: core 325, agents 330, MCP 202 and extension 375, 0 failures. Before the models were added: core 925 and agents 542                       |
| `format:check`                                          | Names only the owner's own files in `plan/`                                                                                                                       |

The large campaigns and the labs with real Clerk accounts, the phone emulator, Redis and worker containers were **not** repeated.

## Found on the way

| Symptom                                                                     | Cause                                                                                               | Repair                                                                           |
| --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| "Database is malformed" when two parts of the daemon opened one file        | Older. A second opening in one process gave up the locks of the first                               | `database.ts`, with a test                                                       |
| A Codex start stayed unconfirmed beside another Codex                       | Hooks run in a shared server, with the environment of the first terminal                            | Remote starts use `--no-daemon`. Plain `matka run codex` still has this          |
| Antigravity could not be resumed from elsewhere                             | It notes no folder for a conversation that was started with a message                               | Matka remembers the allowed folder                                               |
| Copilot's start of a subagent was dropped                                   | Its hook leaves out its own name                                                                    | The adapter adds it                                                              |
| After a resumption, two parts of the page had the same key                  | The receipt and the button to stop share one ID                                                     | Different keys, on the page and the phone                                        |
| Two links in the list of commands were lower than 24 pixels                 | Missing height                                                                                      | Found by the browser journey, and repaired                                       |
| On a busy computer, `matka launch` could say that the daemon did not answer | The daemon closed a local connection after 2 seconds, also while it was still working on the answer | The limit counts only while the other side is silent. `launches-cli.integration` |
| Each `matka launch status` asked all agents for their models again          | It was handled like a change of what is allowed                                                     | Asked again only after a change. Same test                                       |
| A test of connected agents failed once on a busy computer                   | It counted deliveries. The server sends one again until the machine has it                          | It counts requests. 6 of 6 passed under a load that made 9 of 10 fail            |
| The MCP campaign failed twice                                               | It did not know the new tools, and took the new warning for the older one                           | Its tables hold all tools now                                                    |

## Before you use it

1. **Apply migration `0003`** (and `0002`, if it has not run yet) with `pnpm db:migrate`. It adds one empty table.
2. Update the server first, then the command line. Restart the daemon.
3. Run `matka setup` again for Copilot CLI.
4. For connected agents, add four custom scopes in Clerk: `matka:agents:read`, `matka:agents:start`, `matka:agents:stop` and `matka:commands:run`.
5. Allow it on the machine: `matka launch allow --folder <path>`, with `--sessions` for the list of earlier sessions.

## Undo

- **Stop using it:** `matka launch forbid` on each machine. Agents that run go on.
- **Older code:** the older server ignores the table. If you go back while shared events with subagent details are unsent, the older server can refuse them, and that run may not be sent any further. Let the machine send everything first (`matka transport status`).
- **Table:** `DROP TABLE device_commands;`, then delete the line of `0003` in `drizzle.__drizzle_migrations`. This loses only the record of requests.

## Open

- **Desktop:** the app has only its welcome page, so there is nothing to extend. Use the dashboard.
- **Later (P2):** conversations and results of subagents, which need a consent of their own. Direct control of a subagent and interrupting a turn, once an agent offers a way.
- **Not tested:** macOS, the phone app on a device or an emulator, two real profiles of one agent, and resuming an unseen conversation of Grok, Cursor or Antigravity.
- A Codex session that was started from elsewhere takes no messages or commands until it is resumed in the shared server.
