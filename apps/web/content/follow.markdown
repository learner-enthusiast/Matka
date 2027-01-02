See what each agent is doing, without opening its terminal.

## Choose what to follow

Every session starts untracked. Each step is a choice for one session:

| Command            | What it does                                                           |
| ------------------ | ---------------------------------------------------------------------- |
| `matka-cli track`  | Follows the session on this machine only                               |
| `matka-cli share`  | Sends its state and events to your account                             |
| `matka-cli remote` | Also sends what the agent asks, so that you can [answer](/docs/answer) |

```sh
matka-cli sessions
matka-cli track 4e5c0da3
matka-cli share 4e5c0da3 --yes
```

`matka-cli untrack`, `matka-cli unshare` and `matka-cli unremote` take each step back.

## What the states mean

| State              | Meaning                                                        |
| ------------------ | -------------------------------------------------------------- |
| Working            | A prompt was sent, or a tool started                           |
| Waiting for you    | The agent asked for permission                                 |
| Idle               | The session started, or a turn is complete                     |
| Interrupted        | You stopped the turn                                           |
| Turn failed        | The request to the model failed. Claude Code only              |
| No recent activity | Nothing happened for 30 minutes. The session may still be open |
| Ended              | The agent is done, or its program is gone                      |

## When a session ends

A conversation keeps one entry, however often you resume it. If you track it again or resume it with Matka, sharing goes on by itself. After `unshare`, `untrack` or `logout` it stays off until you share it again.

Events that your account already has stay there when you stop sharing. Events that are still waiting are deleted when you unshare.

If your connection drops, events wait on your machine and arrive later in the right order.
