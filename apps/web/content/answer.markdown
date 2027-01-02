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

Only Claude Code and Codex can be answered from elsewhere. You can still [follow and start](/docs/agents) the others.

| From your browser or phone | Claude Code                   | Codex                        |
| -------------------------- | ----------------------------- | ---------------------------- |
| Approve or deny            | Yes                           | Yes                          |
| Answer a question          | Yes                           | No, only in its terminal     |
| Send a message             | While it works                | At any time                  |
| How long it waits for you  | 9½ minutes, then the terminal | 2 minutes, then the terminal |

Some requests can only be denied from elsewhere: very long commands, connected (MCP) tools and tools that Matka does not know. For a file change you see the paths, not the content.

## Send messages at any time

With `--prompts` you can also steer an agent that asked nothing:

```sh
matka-cli remote 4e5c0da3 --prompts --yes
```

- Claude Code gets the message after its next tool, or as its turn ends. If it is idle, the message waits for up to an hour.
- Codex gets it at once, and starts a turn if it is idle.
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
