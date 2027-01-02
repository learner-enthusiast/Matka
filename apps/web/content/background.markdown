Start an agent that goes on when you close the terminal or lose your SSH connection.

## Start and come back

```sh
matka-cli run claude             # starts it here and opens it
matka-cli sessions               # lists sessions and their runs
matka-cli attach 7f3a19c2        # opens it again, from any terminal
matka-cli stop 7f3a19c2 --yes    # ends that agent only
```

Leave the agent with **Ctrl+B, then D**. It goes on without you.

Anything after the agent's name goes to the agent. Add `--detach` to start without opening it:

```sh
matka-cli run codex --detach "Fix the failing tests"
```

The names are `claude`, `codex`, `grok`, `cursor`, `copilot`, `agy` and `gemini`.

## Go on with an earlier session

```sh
matka-cli resume claude 4e5c0da3-8a51-4c1e-9d0f-2b7c6e1f0a94
```

This needs the agent's full session ID. Claude Code and Codex print it when you leave them. It is the same conversation, not a copy.

## Keep what it prints

Matka can keep an agent's terminal output. It is off until you choose it for one run.

| Command                                | What it does                          |
| -------------------------------------- | ------------------------------------- |
| `matka-cli run claude --keep-output`   | Keeps the output from the start       |
| `matka-cli logs 7f3a19c2`              | Prints the last 200 lines             |
| `matka-cli logs 7f3a19c2 upload --yes` | Also sends new output to your account |
| `matka-cli logs 7f3a19c2 delete --yes` | Deletes what was kept, and stops      |

Only the output of Claude Code and Codex can be sent to your account. For the others it stays on your machine.

> Matka hides what looks like a password or key before it writes anything, but it cannot recognize every secret.

The local copy is deleted 7 days after the run ends.

## Good to know

Nothing survives a restart of the computer, and Matka never starts an agent again by itself. After a restart, run `matka-cli --detach`.
