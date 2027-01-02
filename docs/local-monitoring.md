# Local monitoring

Matka can follow single sessions of Claude Code, Codex, Grok Build, Cursor CLI, Copilot CLI, Antigravity CLI and Gemini CLI on your machine. You choose each session yourself. Everything stays in the memory of a program that you start and stop. Matka can also [start agents itself](managed-runs.md), which then go on without a terminal. Nothing leaves the machine unless you also [share a session](event-ingestion.md) with your account. Answering an agent from the browser is a [third choice](remote-answers.md).

Tested on Linux with Claude Code 2.1.358, codex-cli 0.180.0 and [the versions of the others](agent-capabilities.md#other-agents). macOS is untested, and Windows is not supported yet. See [agent capabilities](agent-capabilities.md) for the evidence.

## Try it

```sh
pnpm --filter "@matka/cli..." build
node apps/cli/dist/main.js setup --dry-run   # shows every planned change, writes nothing
node apps/cli/dist/main.js setup
node apps/cli/dist/main.js daemon            # keep this running, or use --detach
```

Below, `matka-cli` stands for `node apps/cli/dist/main.js`. Setup refuses to run through `pnpm dev:cli`, because agents need a built program that stays where it is. If you move the repository or change your Node version, build and run `matka-cli setup` again.

**Codex only:** open `/hooks` in Codex, review the ten Matka hooks and trust them. Until then Codex skips them. Matka cannot do this for you or see whether you did.

**Claude Code, Grok Build, Cursor CLI, Antigravity CLI and Gemini CLI:** hooks run once you have trusted the folder.

**Agents that are already open** may not see new hooks. Close and open them again after setup.

## Track a session

| Where                   | Command                                                                                 |
| ----------------------- | --------------------------------------------------------------------------------------- |
| Inside Claude Code      | `/matka start`, `/matka stop`, `/matka status`                                          |
| Inside the others       | `$matka start`, `$matka stop`, `$matka status`                                          |
| Any terminal            | `matka-cli sessions`, then `matka-cli track <session>` or `matka-cli untrack <session>` |
| Interactive `matka-cli` | `/track`, `/untrack` and `/events` open a list to choose from                           |

Inside a session, the command must be the whole prompt. Matka answers it without a model call. Quotations, pasted text and requests in your own words do nothing. If you select the skill through `/skills` in Codex, add `start` yourself. How that looks on screen is untested.

`<session>` is the full session ID or the eight characters that `matka-cli sessions` shows, with the agent in front if needed, such as `claude:`, `grok:` or `agy:`. Matka calls Antigravity CLI `agy`, like its program. If several sessions match, nothing changes. Matka never picks one by folder or by recent use, and there is no option to track everything.

`matka-cli events <session>` prints up to 200 of the latest events, one per line: sequence number, time, event. `matka-cli status` shows your pairing and the daemon separately, so either can fail without hiding the other.

## What is kept

For a tracked session, the daemon keeps the last 500 events: the time, the kind of event, and the tool's name. MCP tools appear only as `mcp`. Prompts, commands, output, file names, paths and transcripts never leave the hook.

For other sessions, the daemon knows the agent, the session ID, a status and the time of the last event. This is how it can offer them for tracking. Folder names are dropped unless you start it with `matka-cli daemon --project-names`. They then appear in lists, never in events.

- Untracking deletes the session's events at once, and ends sharing.
- A resumed conversation is untracked until you choose it again. Then its earlier events are still there, and it goes on in the same history. A forked one is a new conversation. [`matka-cli resume`](managed-runs.md#resume) is such a choice.
- Restarting the daemon forgets everything, including what was tracked. Only two things are in a file, `~/.matka/outbox.db`: events of shared sessions that were not yet delivered, and which dashboard entry belongs to which session.
- Untracked sessions are forgotten after 12 hours of silence, tracked ones after 24, and ended untracked ones after 10 minutes. At most 200 sessions are remembered and 32 tracked.

### Status

| Status             | Based on                                                                                                                                     |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| idle               | The session started, or a turn completed                                                                                                     |
| working            | A prompt was sent or a tool started                                                                                                          |
| waiting for you    | The agent asked for permission. Lasts until its next event, so it also covers a long approved command                                        |
| interrupted        | You stopped the turn                                                                                                                         |
| turn failed        | The model request failed. Claude Code only                                                                                                   |
| ended              | The agent said so. A killed agent cannot, unless Matka started it. Antigravity CLI never says it, so Matka looks whether its program is gone |
| unknown            | Matka has only seen the session, not a change                                                                                                |
| no recent activity | Added after 30 minutes of silence. The session may still be open. From outside, it can be tracked again after its next prompt                |

## What setup changes

| Agent       | Hooks                                    | Skill                             |
| ----------- | ---------------------------------------- | --------------------------------- |
| Claude Code | `hooks` in `~/.claude/settings.json`     | `~/.claude/skills/matka/SKILL.md` |
| Codex       | `~/.codex/hooks.json`                    | `~/.agents/skills/matka/`         |
| Grok Build  | `~/.grok/hooks/matka.json`               | None                              |
| Cursor CLI  | `~/.cursor/hooks.json`                   | None                              |
| Copilot CLI | `~/.copilot/hooks/matka.json`            | None                              |
| Antigravity | `matka` in `~/.gemini/config/hooks.json` | None                              |
| Gemini CLI  | `hooks` in `~/.gemini/settings.json`     | None                              |

For Antigravity, setup also sets `title` in `~/.gemini/antigravity-cli/settings.json`, or `statusLine` if you have a title of your own. The command there writes nothing and tells Matka when Antigravity [waits for you](agent-capabilities.md#agents-that-do-not-say-that-they-ask). What you have there is never replaced, and `matka-cli doctor` says which of the two is used.

`CLAUDE_CONFIG_DIR` and `CODEX_HOME` are respected. Use `--agent claude`, or another name, for one of them. Agents older than the tested version are skipped.

Matka uses the first `claude` and `codex` on your PATH, like your shell. `MATKA_CLAUDE_PATH` or `MATKA_CODEX_PATH` names another one, as an absolute path. `matka-cli doctor` lists the ones that it does not use.

Cursor CLI can switch itself to Grok Build. `cursor-agent` then opens Grok Build, and Matka does not start it as Cursor. `matka-cli doctor` says so. If Cursor is still installed, name its own program with `MATKA_CURSOR_PATH`.

The hooks are installed for all sessions, but only report to a running daemon, and tracking stays off until you start it. Each hook call takes about 0.1 seconds. Codex shows its approval prompt only after the hook has finished, so that delay applies there too. Matka's hooks never allow or deny anything.

Setup merges into existing files, writes all changes or none, and stops if a file is malformed, changed meanwhile, or if you already have a skill called `matka`. Earlier versions of your settings go to `~/.matka/backups`. They are private to you, but may contain whatever your settings contain, so delete them when you no longer need them.

`matka-cli uninstall` removes only what Matka added and leaves anything that you edited. Run it before you delete Matka.

## How it works

```
agent ── hook process ──► Unix socket ──► daemon ◄── matka CLI
         keeps metadata    0600 in 0700    memory only
```

| Part                                | Role                                                                    |
| ----------------------------------- | ----------------------------------------------------------------------- |
| `packages/protocol/src/v1/local.ts` | Schemas for requests, answers and events. There is no field for content |
| `packages/adapters`                 | Turns each agent's hook payloads into those events                      |
| `packages/core/src/tracking`        | Which sessions exist, their status and who is tracked. No I/O           |
| `apps/cli/src/local`                | Socket, daemon, client and `matka-cli hook`                             |
| `apps/cli/src/setup`                | Setup, uninstall and doctor                                             |

- The socket is `~/.matka/run/daemon.sock`, or under `MATKA_HOME`. It does not depend on other variables, because hooks inherit the agent's environment.
- Requests are JSON lines of at most 16 KiB, with a version and an ID. The daemon serves 64 connections at once and closes idle ones after 2 seconds.
- One daemon runs per directory. A socket left by a crash is replaced only if it is really a socket, belongs to you and refuses connections.
- `matka-cli hook` always exits 0 and prints nothing, unless you typed a Matka command. It gives up after 1.7 seconds. With [remote answers](remote-answers.md), it waits for an answer to that session's questions and prints it.
- Sequence numbers are decimal strings, because PostgreSQL's `bigint` does not fit in a JSON number.

### Limits of consent

Claude Code activates only on an event that a prompt scheduled by the model did not trigger. Codex has no such signal: any program running as you, including a second Codex client, can submit `$matka start`. `matka-cli track` refuses to run in a shell that belongs to an agent. That prevents accidents, not a determined program running as you. Tracking grants no control over a session, and `matka-cli sessions` always shows what is tracked.

## Problems

For the connection to the server, see [its states](device-connection.md).

Start with `matka-cli doctor`. It checks the agents, the hooks, the skill and the daemon.

| Symptom                                     | What to do                                                                |
| ------------------------------------------- | ------------------------------------------------------------------------- |
| `/matka` is an unknown command              | Run `matka-cli setup`, then open a new session                            |
| The agent answers `/matka start` itself     | The hook did not run. In Codex, trust it in `/hooks`                      |
| A session is missing from the list          | It appears with its next event after the daemon started. Send it a prompt |
| "Something holds its socket"                | Stop that daemon and start it again                                       |
| "The path to the daemon socket is too long" | Set `MATKA_HOME` to a shorter path, then run `matka-cli setup` again      |
| Tracking stopped by itself                  | The session was resumed, or the daemon restarted. Start tracking again    |

## Tests

`pnpm --filter @matka/cli test` runs everything in temporary homes, including a smoke test with the built CLI, a real daemon and payloads captured from both agents. It needs no agent, account, database or network, and proves only Matka's side.

The real agents are covered by the lab, which runs `matka-cli setup` and a daemon in a disposable home:

```sh
pnpm --filter @matka/agent-probe lab claude matkaTracksOnlyA
pnpm --filter @matka/agent-probe lab codex matkaTracksOnlyA matkaSetupNeedsReview
```

### By hand

The lab cannot use the agents' terminal interfaces or review Codex hooks. To check those, after `matka-cli setup` and with the daemon running:

1. In Codex, open `/hooks`, review the Matka hooks and trust them.
2. Open two sessions of the same agent in one folder and send `hello` in both. `matka-cli sessions` should list both as not tracked.
3. In the first, type `/matka start` (Codex: `$matka start`). It should confirm at once, without an answer from the model.
4. Send a prompt in both. `matka-cli events` should work for the first session and refuse the second.
5. Type `/matka stop`. `matka-cli events` should now refuse both.
6. Stop the daemon with Ctrl+C. Both sessions should go on without messages from Matka.
