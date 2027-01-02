# Starting and resuming agents from elsewhere

A person can start an agent on their own machine from the dashboard or the phone, go on with an earlier session there, and stop what was started that way. A connected agent can do the same if its owner [permits it](#connected-agents). Everything uses what Matka already had: the daemon's one connection ([device connection](device-connection.md)), a managed run in a tmux of its own ([managed runs](managed-runs.md)), and one history for each conversation. There is no second daemon, socket, scheduler or shell, and nothing runs in a cloud: the agent works on that machine, as that person, and only while the machine is awake.

The plan is in `plan/Matka-Remote-Agent-00` to `06`. What was tested with the real programs is in [agent capabilities](agent-capabilities.md).

## Consent

It is off until the owner turns it on, on the machine itself:

```sh
matka-cli launch allow --folder ~/code/app          # shows what it means, changes nothing
matka-cli launch allow --folder ~/code/app --yes
matka-cli launch allow --folder ~/code/app --answers --yes    # also remote answers and messages
matka-cli launch allow --folder ~/code/app --sessions --yes   # also a list of earlier sessions
matka-cli launch status
matka-cli launch forbid
```

- Only these folders can be named, by an opaque ID. The path stays on the machine. `/`, the home directory and Matka's own directory are refused. A folder is resolved with its links when it is allowed and again right before the start. If it leads elsewhere by then, nothing starts.
- Agreeing to this is also the choice to track and share the sessions that start this way, because nobody could see them otherwise. `--answers` is a further choice.
- `--sessions` lists up to 20 [earlier sessions](#resuming) of each agent in these folders. Without it nothing is listed.
- An agent cannot turn it on: the command refuses inside an agent's shell.
- At most 4 agents that were started this way run at a time, or as many as `--max` says, up to 8.
- `--answers` includes messages at any time, but not [the agent's own commands](native-commands.md).
- It belongs to one pairing. `logout`, a revocation in the dashboard and `launch forbid` end it. Agents that already run go on.

## What a request can say

It is data and never a command line. A request names an agent, its version as the machine offered it, a folder by its ID, and may add a first message, a [model, an effort](#models-and-effort) and the `plan` mode where the agent has one. There is no field for a path, an argument, an environment variable, a program or a key, and no mode that asks less often than the agent's own default.

The machine offers what it can do when it connects and whenever that changes. The server keeps this in memory only. Each request names the version of the policy it was made for, so a change on the machine refuses requests that did not know of it.

## Life of a request

| State                  | What is known                                                                                                                                                      |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `requested`            | Stored. The machine has not confirmed it. It ends after a minute.                                                                                                  |
| `received`             | The machine wrote it down. The server deletes the first message now.                                                                                               |
| `starting`             | The machine is about to start the agent, or has.                                                                                                                   |
| `unconfirmed`          | The agent runs but has not named its session. It may ask something on the machine first.                                                                           |
| `running`              | The agent's own hook named the session. For a resumption it is exactly the one that was asked for. This stays so after the session ends, whose own page says that. |
| `stopped`              | The run that was to be stopped has ended.                                                                                                                          |
| `refused`, `failed`    | Nothing was started, or it ended before it named a session. The reason is given.                                                                                   |
| `expired`, `cancelled` | It never reached the machine and never will.                                                                                                                       |
| `uncertain`            | It may have happened. It is not tried again.                                                                                                                       |

- A machine that is not connected refuses at once. Nothing is started later by surprise.
- A request has a key that its sender chooses. The same key and content give the same receipt. The same key with other content is refused.
- The machine writes a request down before it acts and writes down the run before it starts it. After a crash it looks for that very run. It never starts it again.
- A first message is given to the agent as its own interactive argument, never typed. It counts as given only when the agent's hook reports a prompt. It is visible to programs of the same computer in the list of processes, like any argument.

## Resuming

A resumption names a session of the dashboard, or the agent's own full ID for one that Matka never saw. The machine looks for the agent's own record, in the settings directory the daemon uses, and only inside of an allowed folder. The conversation keeps its ID, its run and its history, with a mark for the time nobody watched. If it was never tracked, its history starts now and nothing earlier is made up. If it is open already, nothing is started.

### Earlier sessions

These are conversations that a person had with an agent on the machine, also ones that Matka never followed. If the owner allowed it with `--sessions`, the machine lists the newest 20 of each agent and looks again every minute. It sends the agent, the conversation's ID, the allowed folder and the time of the last change. It never sends what was said, a title or a path. Subagents and sessions without a person, such as those of `codex exec`, are left out. The server keeps the list in memory while the machine is connected. Connected agents never get it.

Nothing is chosen in advance, because the list moves on while somebody looks at it. One that is not listed can still be named by its full ID.

## Models and effort

A start and a resumption can name a model and an effort, which is how hard the model thinks. Without them the agent takes what it is set to there. People choose the same everywhere, and the machine turns it into the words of the agent:

| Agent           | Model     | Effort `high`                           | Levels come from      | Keeps both as its usual choice |
| --------------- | --------- | --------------------------------------- | --------------------- | ------------------------------ |
| Claude Code     | `--model` | `--effort high`                         | Its list, by model    | No                             |
| Codex           | `--model` | `-c model_reasoning_effort="high"`      | Its list, by model    | No                             |
| Copilot CLI     | `--model` | `--reasoning-effort high`               | Its help              | No                             |
| Grok Build      | `--model` | `--reasoning-effort high`               | Its documentation     | **Yes**, in `config.toml`      |
| Cursor CLI      | `--model` | Another model, `grok-4.7-high`          | The names of its list | **Yes**, in `cli-config.json`  |
| Antigravity CLI | `--model` | Another model, `gemini-4-hydrogen-high` | The names of its list | No                             |
| Gemini CLI      | `--model` | None                                    |                       | No                             |

Cursor and Antigravity have a model of its own for each level. Matka shows them as one model with levels, and such a model cannot be asked for without one. A level that the model does not have is refused before anything is stopped or started. Nothing is replaced by something similar.

A name begins with a letter or digit and a level has only small letters, so neither is ever read as an option. Whether a model exists is known only to the agent. If it ends because of that, the request fails with `ended_early`.

The machine asks each agent for its list after it was allowed, when the agent changes and then every six hours. That starts no session, runs no hook and costs nothing. The list is offered with the agent, for every session on that machine, and is not stored in the database.

- **Claude Code, Codex, Grok Build and Antigravity CLI** list what their sign-in there offers.
- **Copilot CLI, Gemini CLI and Cursor CLI** also list what a plan may not include, and the page says so. Copilot and Gemini tell a plan's models only inside of a session, and would leave an empty one behind each time. Cursor lists models that it refuses when the first message arrives. It then runs on, and says so only in its own terminal.
- **Grok Build and Cursor CLI** have no documented way to use a model once without keeping it. The page says so before the choice.

### `/model` and `/effort`

They work on the dashboard and the phone alike, for every agent. A session whose agent runs has them as two buttons, with what the agent was started with. Where messages can be sent, they can also be typed, such as `/model opus` or `/effort high`. Both ways lead to the same fields, and nothing happens before **Apply**. They are never sent to the agent as text.

No agent has a tested way to change this from outside of its terminal. So it is one request that stops the agent and opens the same conversation again. What the agent does at that moment is cut off, and the page says so first.

- It works for agents that were started or resumed from elsewhere, like stopping. For one that a person started in a terminal, use the agent's own command there, or end it there and resume it.
- The machine checks everything else before it stops the agent. If the conversation could not be opened again, the agent goes on as it was.
- If it was stopped and then could not be started, the request is `failed`, and the session can be resumed.
- Agents that need a first message to name their session need one here too.
- What is shown is what was asked for at the start. Matka does not see a change that somebody makes in the terminal.
- Connected agents can name both for a start or a resumption, but cannot change those of a running session.

## Stopping

Only what was started this way can be stopped from elsewhere, by the request that started it. This also works while a start is `unconfirmed`. The conversation is kept. If it was resumed on the machine since, that is another run and the request is refused. Interrupting a turn is not offered: none of the agents has a documented way to do that from outside of its terminal, and Matka does not press keys.

## Each agent

All seven were started, resumed and stopped by the real server, daemon and program on 2026-12-29, on Linux x64. The record of each is `evidence-remote.json` in [its folder](../scripts/agent-probe/fixtures/).

| Agent           | Version            | Model in the test              | First message                | `plan` mode | Resume one that Matka never saw  |
| --------------- | ------------------ | ------------------------------ | ---------------------------- | ----------- | -------------------------------- |
| Claude Code     | 2.1.358            | Scripted                       | Confirmed by its prompt hook | Yes         | Tested                           |
| Codex           | 0.180.0            | Scripted                       | Needed for a start           | Not offered | Tested                           |
| Copilot CLI     | 1.0.114            | Scripted                       | Needed for a start           | Yes         | Tested                           |
| Gemini CLI      | 0.41.2             | Scripted                       | Confirmed by its prompt hook | Yes         | Tested                           |
| Grok Build      | 2.0.25             | Real, with the owner's sign-in | Confirmed by its prompt hook | Yes         | Not tested, to spare the account |
| Cursor CLI      | 2026.12.15-99da7c2 | Real, with the owner's sign-in | Confirmed as its turn ends   | Yes         | Not tested, to spare the account |
| Antigravity CLI | 1.6.4              | Real, with the owner's sign-in | Needed for a start           | Yes         | Not tested, to spare the account |

- **Codex** is started with `--no-daemon`. In its shared server the hooks have the environment of the terminal that came first, so they could not name the new run. The price is that such a session takes no messages or [commands](native-commands.md) until it is resumed in the shared server.
- **An agent that asks first**, for example whether it may trust a folder, waits for a person at the machine. The state stays `unconfirmed`, and `matka-cli attach` opens it. Matka never answers that question.
- **Antigravity CLI** notes the folder of a conversation only for prompts that were typed into it. For one that was started from elsewhere, Matka remembers the allowed folder. Without either, it is not resumed.

`evidence-models.json` beside it is the record of a start with one model and effort and a change to others in the same conversation, for all seven. With a scripted model it also holds what reached it.

## Connected agents

Nothing here is possible for a [connected agent](mcp/README.md) at first. It needs the scope, an assignment that includes later sessions of that machine, and the machine's own policy.

| Scope                | Tools                                                       |
| -------------------- | ----------------------------------------------------------- |
| `matka:agents:read`  | `list_launch_targets`, `get_session_controls`, `get_launch` |
| `matka:agents:start` | `start_agent`, `resume_session`                             |
| `matka:agents:stop`  | `stop_agent`, only for what this connection started         |

It cannot name a conversation that Matka does not know. Its scope is checked again in the transaction that stores the request.

## Limits

| What                           | Limit                                          |
| ------------------------------ | ---------------------------------------------- |
| Requests                       | 10 a minute for a person, and for a connection |
| Open requests for a machine    | 5                                              |
| Until the machine must confirm | 60 seconds                                     |
| Allowed folders                | 50                                             |
| Agents at a time               | 4, or 1 to 8 with `--max`                      |
| Earlier sessions listed        | 20 for each agent                              |
| Models listed                  | 100 for each agent                             |

Not tested: macOS. Windows is not supported, because there is no tmux.

## If something does not work

| What you see                                | What to do                                                                                                     |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| No connected machine allows starting agents | `matka-cli launch status` on the machine says what is missing                                                  |
| An agent is "not ready"                     | `matka-cli setup`, then `matka-cli doctor`                                                                     |
| It runs but has not named its session       | `matka-cli sessions`, then `matka-cli attach <run>`. It probably asks something                                |
| The model cannot be chosen from a list      | The agent did not answer. Write its name as in `/model`. Asked again after 6 hours or `matka-cli launch allow` |
| It is already open                          | Leave it on the machine first. Two terminals must not write to one conversation                                |
| It may have happened (`uncertain`)          | Look at `matka-cli sessions` before you ask again                                                              |

## Migration

`0003_device_commands` adds one table, `device_commands`. It changes no existing table, column, type or row, so there is nothing to fill in and nothing that can collide. To undo it, run `DROP TABLE device_commands;` and delete its line in `drizzle.__drizzle_migrations`. That only loses the record of requests. It is written for a server that is updated first: an older machine never offers anything, and an older server is never offered anything.
