Approve a command, answer a question or send a message, from the browser or your phone.

It is off until you turn it on for one session that you already [share](/docs/follow).

## Turn it on

Run this in your own terminal. Matka refuses it inside an agent's shell. Without `--yes` it shows what you agree to and changes nothing.

```sh
matka-cli remote 4e5c0da3
matka-cli remote 4e5c0da3 --yes
```

Questions now appear in your account, and in the [phone app](/docs/phone) while it is open. You can still answer in the terminal, and the first answer counts. Claude Code shows its own prompt the whole time. Codex shows it after two minutes.

## What you can do

| From your browser or phone | Claude Code                   | Codex                        | The other five            |
| -------------------------- | ----------------------------- | ---------------------------- | ------------------------- |
| Approve or deny            | Yes                           | Yes                          | Yes, if Matka starts them |
| Answer a question          | Yes                           | Yes, in its plan mode        | Yes, if Matka starts them |
| Send a message             | While it works                | At any time                  | At any time               |
| How long it waits for you  | 9½ minutes, then the terminal | 2 minutes, then the terminal | Until somebody answers    |

Codex asks questions of its own only in plan mode, and you can answer them from elsewhere only if you opened Codex yourself, not in one that was started from the dashboard. Otherwise it writes them as text and ends its turn, so send it a message. Gemini asks questions only in a folder that you trusted in Gemini itself.

Some requests can only be denied from elsewhere: very long commands, connected (MCP) tools and tools that Matka does not know. For a file change you see the paths, not the content.

## Grok Build, Cursor, Copilot, Antigravity and Gemini

These agents ask only the program that started them, so let Matka start them:

```sh
matka-cli run grok --answers
```

Use `cursor`, `copilot`, `agy` or `gemini` in the same way. Then share the session and turn on remote answers as above. Agents that you [start from elsewhere](/docs/start-agents) work like this by themselves once the machine allows `--answers`.

You see a simple screen of Matka's instead of the agent's own. Type your messages there, and answer with `y` or `n`. Ctrl+C stops a turn, and pressing it twice ends the agent. `--answers` also works with `matka-cli resume`. Cursor can go on like this only with sessions that began this way.

- An approval counts for that one time. Lasting permissions are set in the agent itself.
- The agent's own settings still decide what it asks. Cursor asks nothing if you set it to run everything.
- If an agent does not accept the model or the plan mode that you chose, it does not start.

## Send messages at any time

With `--prompts` you can also steer an agent that asked nothing:

```sh
matka-cli remote 4e5c0da3 --prompts --yes
```

- Claude Code gets the message after its next tool, or as its turn ends. If it is idle, the message waits for up to an hour.
- Codex gets it at once, and starts a turn if it is idle.
- The others get it once their turn is over.
- A message never approves anything.

For Codex, `--commands` also allows `/compact` and `/review` from elsewhere.

## What the page tells you

| State                          | Meaning                                                   |
| ------------------------------ | --------------------------------------------------------- |
| Saved. Waiting for the machine | Your answer is stored, and the machine is not reached yet |
| The machine has it             | Matka there is passing it on                              |
| Passed to the agent            | The agent got it                                          |
| It did not reach               | The session had moved on                                  |

"Passed" does not mean that the agent did it. The events of the session show what happened next.

## Turn it off

```sh
matka-cli unremote 4e5c0da3
```

It also ends with the session, and when Matka stops on that machine.
