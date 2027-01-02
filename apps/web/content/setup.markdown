Pair your machine, connect your agents and follow your first session. This takes a few minutes.

## Set up this machine

```prompt
Set up Matka on this machine.

1. Read https://matka.arnabsamanta.in/docs/setup.md first.
2. Run `matka-cli status`. If this machine is not paired, run `matka-cli login` and keep it running. Show me the link and the code it prints, and wait until I have approved it in my browser.
3. Run `matka-cli setup --dry-run` and summarize which files it would change. Ask me before you go on.
4. Run `matka-cli setup`, then `matka-cli --detach` to start the background daemon.
5. Run `matka-cli doctor` and explain anything that is not in order.

Do not try to share a session or turn on remote answers. Matka only lets me do that in my own terminal.
```

```sh
matka-cli login            # open the link and approve this machine
matka-cli setup --dry-run  # shows every change, writes nothing
matka-cli setup            # connects your agents
matka-cli --detach         # keeps Matka running in the background
```

### What setup changes

It adds hooks to the settings of the agents that you have, and a small `matka` skill to Claude Code and Codex. Earlier versions of changed files are kept in `~/.matka/backups`. The hooks report to Matka on this machine only. They never allow or deny anything by themselves.

> In Codex, open `/hooks`, review the Matka hooks and trust them. Until then Codex skips them.

Agents that are already open may not see new hooks. Close and open them again.

## Follow your first session

Tracking is off until you choose a session. In the agent, type:

| Agent        | Start          | Stop          | State           |
| ------------ | -------------- | ------------- | --------------- |
| Claude Code  | `/matka start` | `/matka stop` | `/matka status` |
| Other agents | `$matka start` | `$matka stop` | `$matka status` |

Or choose it in a terminal. `matka-cli sessions` shows the IDs:

```sh
matka-cli sessions
matka-cli track 4e5c0da3
matka-cli events 4e5c0da3
```

Everything so far stays on this machine.

## Share it with your account

Sharing is your decision, so run this in your own terminal. Without `--yes` it only shows what would be sent.

```sh
matka-cli share 4e5c0da3
matka-cli share 4e5c0da3 --yes
```

The session now appears under [Sessions](/sessions). Next, [answer it from anywhere](/docs/answer).

## Use the menu instead

Run `matka-cli` without anything else for a menu. Commands such as `/track`, `/share` and `/remote` open a list to choose from there.
