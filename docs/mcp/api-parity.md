# MCP and the API

Every procedure of the dashboard's API with its MCP tool, or the reason why there is none. Both call the same service. `apps/server/test/parity.test.ts` fails when a procedure or a tool is missing here.

| Mark        | Meaning                                                 |
| ----------- | ------------------------------------------------------- |
| Tool        | Connected agents can do this with the scope             |
| Human-only  | It would let an agent widen or hide its own access      |
| Not offered | Not needed by an agent. Can be added without a redesign |

## Procedures

| Procedure                 | Service method                | MCP                                                                                                                                                                                                      |
| ------------------------- | ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `health`                  | `health`                      | Not offered. It is public                                                                                                                                                                                |
| `deviceAuth.lookup`       | `DeviceAuthService.lookup`    | Human-only. Pairing gives a machine its credential                                                                                                                                                       |
| `deviceAuth.approve`      | `DeviceAuthService.approve`   | Human-only                                                                                                                                                                                               |
| `deviceAuth.deny`         | `DeviceAuthService.deny`      | Human-only                                                                                                                                                                                               |
| `devices.list`            | `DeviceService.list`          | Tools `list_devices`, `get_device`                                                                                                                                                                       |
| `devices.revoke`          | `DeviceService.revoke`        | Human-only. It ends sharing for everyone                                                                                                                                                                 |
| `sessions.list`           | `SessionService.list`         | Tool `list_sessions`                                                                                                                                                                                     |
| `sessions.get`            | `SessionService.get`          | Tool `get_session`                                                                                                                                                                                       |
| `sessions.events`         | `SessionService.events`       | Tool `list_session_events`                                                                                                                                                                               |
| `sessions.subagents`      | `SessionService.subagents`    | Tool `list_subagents`                                                                                                                                                                                    |
| `launches.targets`        | `LaunchService.targets`       | Tool `list_launch_targets`, only machines whose later sessions are assigned                                                                                                                              |
| `launches.controls`       | `LaunchService.controls`      | Tool `get_session_controls`. It names only what the connection started itself                                                                                                                            |
| `launches.list`           | `LaunchService.list`          | Not offered. `get_launch` answers for each request                                                                                                                                                       |
| `launches.get`            | `LaunchService.get`           | Tool `get_launch`, only its own requests                                                                                                                                                                 |
| `launches.request`        | `LaunchService.request`       | Tools `start_agent`, `resume_session`, `stop_agent`. A model and an effort can be named. Changing those of a running session, earlier sessions and conversations that Matka does not know are human-only |
| `launches.cancel`         | `LaunchService.cancel`        | Not offered. A request expires after a minute                                                                                                                                                            |
| `sessions.activity`       | `SessionService.activity`     | Not offered. `list_session_events` says the same of each assigned session                                                                                                                                |
| `sessions.terminal`       | `TerminalService.read`        | Tool `get_session_log`, as words without colors. Its scope is chosen on purpose, because output may contain secrets that were not recognized                                                             |
| `sessions.removeTerminal` | `TerminalService.remove`      | Human-only. It deletes for good                                                                                                                                                                          |
| `sessions.logSettings`    | `TerminalService.settings`    | Not offered                                                                                                                                                                                              |
| `sessions.setLogSettings` | `TerminalService.setSettings` | Human-only. It is a person's consent                                                                                                                                                                     |
| `interventions.list`      | `InterventionService.list`    | Tool `list_pending_inputs`, open ones only                                                                                                                                                               |
| `interventions.get`       | `InterventionService.get`     | Tool `get_pending_input`                                                                                                                                                                                 |
| `interventions.decide`    | `InterventionService.decide`  | Tools `reply_to_input`, `send_prompt`, `run_command`, `approve_input`, `deny_input`, each with its own scope                                                                                             |
| `interventions.audit`     | `InterventionService.audit`   | Not offered. It names everything the account ever decided                                                                                                                                                |
| `connections.list`        | `McpConnectionService.list`   | Human-only. An agent sees itself with `get_connection`                                                                                                                                                   |
| `connections.create`      | `McpConnectionService.create` | Human-only                                                                                                                                                                                               |
| `connections.update`      | `McpConnectionService.update` | Human-only                                                                                                                                                                                               |
| `connections.revoke`      | `McpConnectionService.revoke` | Human-only                                                                                                                                                                                               |
| `connections.audit`       | `McpConnectionService.audit`  | Human-only                                                                                                                                                                                               |
| `messages.list`           | `MessageService.list`         | Tools `list_messages`, `get_message_status`                                                                                                                                                              |
| `messages.consent`        | `MessageService.consent`      | In `get_session_summary` as `acceptsMessages`                                                                                                                                                            |
| `messages.setConsent`     | `MessageService.setConsent`   | Human-only. An agent must not open a mailbox for itself                                                                                                                                                  |

## Tools

All tools need an active connection and return only what is assigned to it. An unknown session and one that is not assigned give the same `NOT_FOUND`.

| Tool                   | Scope                   | Limits                                                                                         |
| ---------------------- | ----------------------- | ---------------------------------------------------------------------------------------------- |
| `get_connection`       | `matka:connection:read` | Its own only. Always present                                                                   |
| `list_devices`         | `matka:devices:read`    | Assigned machines, and those of assigned sessions                                              |
| `get_device`           | `matka:devices:read`    | One of them                                                                                    |
| `list_sessions`        | `matka:sessions:read`   | 1 to 100 in a page, 25 by default                                                              |
| `get_session`          | `matka:sessions:read`   |                                                                                                |
| `get_session_summary`  | `matka:sessions:read`   | Counts and state. No model writes a summary                                                    |
| `list_session_events`  | `matka:events:read`     | 1 to 100 in a page. Kinds and times, no content                                                |
| `get_session_log`      | `matka:logs:read`       | 1 to 8 stored pieces and 20,000 characters at once. Only of runs whose output the owner keeps  |
| `list_pending_inputs`  | `matka:inputs:read`     | Open ones. Secrets were hidden on the machine                                                  |
| `get_pending_input`    | `matka:inputs:read`     |                                                                                                |
| `reply_to_input`       | `matka:inputs:reply`    | Needs the session's ID as well. First answer wins                                              |
| `send_prompt`          | `matka:prompts:send`    | Any time, where the owner allowed it. 4,000 characters. Each `promptInputId` takes one message |
| `approve_input`        | `matka:inputs:approve`  | As above. Refused when part of the request was hidden, so a person decides                     |
| `deny_input`           | `matka:inputs:deny`     | As above                                                                                       |
| `escalate_to_human`    | `matka:inputs:escalate` | Recorded once for each request and connection                                                  |
| `list_subagents`       | `matka:events:read`     | 200 at most. Kinds, times and who started whom, as far as the agent says so. No content        |
| `list_launch_targets`  | `matka:agents:read`     | Machines whose later sessions are assigned. Folder names, never paths                          |
| `get_session_controls` | `matka:agents:read`     | Of an assigned session                                                                         |
| `get_launch`           | `matka:agents:read`     | Only what this connection asked for                                                            |
| `start_agent`          | `matka:agents:start`    | What the machine's own policy allows. 10 a minute, 5 open for a machine. Each key counts once  |
| `resume_session`       | `matka:agents:start`    | As above, for an assigned session that has ended                                               |
| `stop_agent`           | `matka:agents:stop`     | Only agents that this connection started                                                       |
| `run_command`          | `matka:commands:run`    | Only `/compact` and `/review` of Codex, where the owner allowed it, while it is idle           |
| `list_messages`        | `matka:messages:read`   | Changes nothing                                                                                |
| `get_message_status`   | `matka:messages:read`   |                                                                                                |
| `receive_messages`     | `matka:messages:read`   | 5 at once, each once, never those it sent itself                                               |
| `send_message`         | `matka:messages:write`  | 4,000 characters, 20 waiting for a session, 1 minute to 7 days. Needs the owner's consent      |

Tools that change something share a limit of 30 calls a minute for each connection. All requests together: 240 a minute, 8 at once, 64 KiB each.

## Left out

| What                                            | Why                                                                                                                                                   |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Everything under `/v1`                          | For machines, with their own credential. An OAuth token does not work there                                                                           |
| Turning on remote answers, tracking and sharing | Only at the machine                                                                                                                                   |
| Waking an idle Claude Code session              | Its only way in tells the model to distrust the text. `send_prompt` waits until the session works again. See [capabilities](../agent-capabilities.md) |
