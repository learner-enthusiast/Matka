# The agents' own commands

An agent's own commands, such as `/compact`, belong to its terminal. Matka can run two of them from the dashboard, the phone or a connected agent, both in Codex. For all others the page says that they work only in the terminal. It never replaces one with a prompt, a second session, an API call or a key press.

`/model` and `/effort` are different: they are Matka's own words for a new start of the same conversation, and work for every agent that was started from elsewhere. See [models and effort](remote-launch.md#models-and-effort).

## What can run

| Agent           | From elsewhere        | Side question (`/btw`)                            | Why not more                                                              |
| --------------- | --------------------- | ------------------------------------------------- | ------------------------------------------------------------------------- |
| Codex           | `/compact`, `/review` | Terminal only: `/side`, also `/btw`               | Its shared local server has typed calls for these two                     |
| Claude Code     | None                  | Terminal only: `/btw`                             | No way into an open terminal session is documented. `/btw` was seen there |
| Grok Build      | None                  | Terminal only: `/btw`, as documented              | None is documented                                                        |
| Copilot CLI     | None                  | Terminal only: `/ask`, also `/btw`, as documented | None is documented                                                        |
| Antigravity CLI | None                  | Terminal only: `/btw`, as documented              | None is documented                                                        |
| Gemini CLI      | None                  | None is documented                                | None is documented                                                        |
| Cursor CLI      | None                  | Unknown                                           | Its maker's page about commands leads to another product now              |

Tested with Codex 0.180.0 on Linux x64, with a scripted model: [the record](../scripts/agent-probe/fixtures/codex/evidence-commands.json). That version and later ones are accepted. An older Codex is refused.

`/btw` of Claude Code 2.1.358 was typed in its own terminal by the lab. It made one call of the model, showed its answer and left the conversation as it was. Its hooks report neither the question nor the answer. Only the end of an unnamed helper is seen, which Matka [counts apart](subagents.md#helpers).

## Allow it

```sh
matka-cli remote 4e5c0da3 --prompts --commands         # shows what it means
matka-cli remote 4e5c0da3 --prompts --commands --yes
```

This is a choice of its own for one shared session, in addition to [messages](remote-answers.md#messages-at-any-time). The policy for starting agents, `matka-cli launch allow --answers`, includes messages but not commands.

## Use it

Type `/` in **Send a message**. The list shows the commands of this agent. One that cannot run says why. Choosing one does nothing yet: the page names the command, the session and the machine, and asks. `/compact` cannot be undone. `/review` uses the model and writes into the conversation.

Text that starts with a slash is never taken for a command by itself. **Send as plain text** passes on exactly that text. A connected agent uses `run_command` and needs the scope `matka:commands:run`.

## How it works

- The request holds the name of a command from a fixed list, never text or arguments. The server, the machine and the adapter each check it.
- It takes the place of a message, `promptInputId`. So it has the same path, locks, record and single delivery as [an answer](remote-answers.md#how-it-works). Whoever repeats a request runs nothing twice.
- The daemon calls `thread/compact/start` or `review/start` of Codex's shared local server, for exactly this conversation, and only while it is loaded and idle. Otherwise it waits like a message.
- "Passed to the agent" means that Codex started it. Whether it succeeded is in the terminal.
- If the connection breaks at that moment, the state is uncertain and it is not repeated.

## Limits

- A Codex session that was [started from elsewhere](remote-launch.md) has a server of its own, so it takes neither commands nor messages. Resume it on the machine with `codex resume` to change that.
- `/review` makes Codex open an internal worker. No hook reports it, so it is not in the list of subagents.
- Skills and commands of your own are not listed. Matka does not read them.
- The list in `packages/client/src/commands.ts` was compared with the makers' pages on 2026-12-29. It is for finding a command and is not complete.
