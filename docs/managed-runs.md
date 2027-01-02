# Managed runs

`matka-cli run` starts Claude Code, Codex, Grok Build, Cursor CLI, Copilot CLI, Antigravity CLI or Gemini CLI so that it goes on when you close the terminal or lose an SSH connection. It is optional. Agents that you start yourself work with Matka as before, and need none of this.

A managed run can also be [started, resumed and stopped from elsewhere](remote-launch.md), if you allow that on the machine.

It needs [tmux](https://github.com/tmux/tmux/wiki) 3.2 or later, which `npm install` [takes care of](#tmux). Tested with tmux 3.4 and 3.8a on Ubuntu, x64. macOS is untested, and Windows is not supported.

## Use

| Command                                    | Effect                                                            |
| ------------------------------------------ | ----------------------------------------------------------------- |
| `matka-cli`                                | The interface. Runs a daemon until you close it, if none runs yet |
| `matka-cli --detach`                       | Keeps the daemon running in the background                        |
| `matka-cli run claude`                     | Starts an agent in this folder and opens it                       |
| `matka-cli run claude --detach "a prompt"` | Starts it without opening it                                      |
| `matka-cli resume claude <session ID>`     | [Goes on](#resume) with an earlier session, with any agent        |
| `matka-cli sessions`                       | Lists sessions, with the run they belong to                       |
| `matka-cli attach <run>`                   | Opens a run again, from any terminal                              |
| `matka-cli stop <run> --yes`               | Ends that agent and nothing else                                  |
| `matka-cli daemon status`                  | The daemon, and how many agents Matka started                     |
| `matka-cli daemon stop`                    | Ends the daemon. Agents go on, unmonitored                        |

- Leave an agent with **Ctrl+B, then D**. If you use tmux yourself, press Ctrl+B twice, then D. Ctrl+B, then `[` scrolls. No other tmux key works.
- The names are `claude`, `codex`, `grok`, `cursor`, `copilot`, `agy` (Antigravity CLI) and `gemini`.
- Everything after the agent's name goes to the agent, except `--detach` directly after it. Put `--` in front if the agent itself needs `--detach`.
- `<run>` is the ID of a run or of its session, whole or its last eight characters.
- When the agent ends, so does its terminal. `matka-cli attach` and `matka-cli run` then exit with the agent's code.
- Nothing survives a restart of the computer, and Matka never starts an agent again by itself.

## Tracking

Starting an agent with Matka is the choice to track its session, on this machine only. Sharing and remote answers stay off until you choose them.

The session is tracked once the agent's own `SessionStart` hook has named the run, so `matka-cli setup` is needed. Until then the list says "session not identified yet". Codex reports its session with the first prompt. Matka never guesses from the folder. A session that you start by hand there stays untracked, and so does an agent that the managed agent starts.

`/clear` and `/resume` inside the agent begin a new session of the same run, which is tracked anew. Codex does not report that the previous one ended, so Matka closes it when the next one starts. For Claude Code, a start that reaches the daemon before the end of the previous session stays untracked. Track it by hand.

## Resume

`matka-cli resume claude <session ID>` and `matka-cli resume codex <session ID>` go on with a conversation that the agent has on this computer. They use the agent's own way to do that, `claude --resume` and `codex resume`, in the folder the conversation belongs to. No copy is made and no text is replayed.

| Command                                 | Where the agent runs                                                                                     |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `matka-cli resume claude <ID>`          | In a managed run, which opens                                                                            |
| `matka-cli resume claude <ID> --detach` | In a managed run in the background                                                                       |
| `matka-cli resume claude <ID> --manual` | In this terminal, without tmux. Ends with it. Needs a running daemon, in a terminal or in the background |

- The ID is the agent's own, in full. `matka-cli sessions` shows only its end. Claude Code and Codex print the whole ID when you leave them.
- This is a choice to track the session. It is tracked once the agent's hook has confirmed that it is this one. Codex does that with the first prompt.
- What was tracked before goes on: the same entry, the same run, the same numbering, with a [mark for the gap](event-ingestion.md#when-it-goes-on). A session that was never tracked begins now. Its earlier conversation is not read.
- `--keep-output` keeps what it prints, as for `matka-cli run`. Without it nothing is kept, even if it was before.
- You can also resume in the agent itself, then type `/matka start` or `$matka start`. The result is the same.

Nothing is started if the ID is unknown, belongs to the other agent or to another settings directory (`CLAUDE_CONFIG_DIR`, `CODEX_HOME`), or if its folder is gone. If the session is open in a managed run, that one is opened instead of a second one. If Claude Code has it open elsewhere, Matka names the process.

Grok Build, Cursor CLI, Copilot CLI and Gemini CLI are resumed the same way, with their own `--resume` and the full ID. For all of them but Copilot CLI, Matka cannot see whether the session is still open in another terminal. It therefore refuses while the session has not ended. If you killed that terminal, the agent never said so, and the message tells you the agent's own command to use.

Antigravity CLI is resumed with its own `--conversation` and the full ID. It says neither that it opened a conversation again nor that it ended. Matka knows the session from its next prompt, and sees within a few seconds when the program is gone, also when you killed it. `/clear` and `/resume` inside it change to another conversation without a word, so that one stays untracked until you choose it. In Grok Build, Cursor CLI and Copilot CLI, another session in the same window is not tracked either, and the first one stays as it was. In Gemini CLI, `/clear` ends the first, and the next one goes on in the same run.

Known limits:

- While Codex's shared local server already runs for another terminal, a new `matka-cli run codex` can stay "session not identified yet", because hooks there have the environment of the first terminal. Track the session by hand. A start [from elsewhere](remote-launch.md#each-agent) avoids this.
- Codex tells nobody that a conversation is open in another terminal while it is idle. A second terminal then shows the same conversation, not a copy.
- Codex runs the hooks of all terminals in one local server, with the environment of the first. Matka therefore recognises a resumed Codex session by its ID. If you use `/resume` in a Codex that you started without Matka while a managed one is running, the hook can name the managed run. Matka then tracks that session as part of it. Untrack it if you do not want that.
- Codex reports the end of a session late, up to 30 minutes after you leave it. Until then it is listed as idle, and a daemon in a terminal does not give way by itself.
- The earlier conversation is not imported into the dashboard. The agents' files are [not a stable interface](terminal-output.md), and Matka sends no prompts or answers. Codex does offer a way to read a conversation (`thread/read`), so an import with its own consent is possible later.

## One daemon

There is one daemon for each Matka directory. It belongs either to a terminal or to the background.

`matka-cli run` needs one in the background. A daemon in a terminal, or in the interface, gives way by itself while nothing is tracked. While something is, `matka-cli run` and `matka-cli --detach` refuse, because tracking and open questions live in that daemon's memory. Untrack first, or stop it.

## How it works

```
matka-cli run ──► private tmux ──► matka managed ──► agent ── hook ──► daemon
              one per run      records the end            names the run
```

- Every run has a tmux server of its own, with a socket in `~/.matka/run/t` (folder 0700). Matka never reads your tmux settings or touches your servers.
- Arguments go to the agent as they are, without a shell. The folder is inherited, because tmux would expand special characters in a path. The agent gets the environment of the terminal that started it.
- `~/.matka/runs.db` holds the ID, agent, times, exit code and session ID of each run. That is kept for a day after it ended, or for 90 days if its session is known, so that `matka-cli resume` can go on in the same run. It does not hold arguments, folders or output. What an agent prints is kept only if you [ask for it](terminal-output.md).
- A killed agent sends no hook. Its launcher saw it end, so the daemon closes the session within about 2 seconds.
- The agent's permissions, sandbox and trust questions are unchanged. You answer them in the agent.

## tmux

`npm install` looks for tmux on your PATH. If it is 3.2 or later, Matka uses it and installs nothing. Otherwise it downloads tmux 3.8a for Linux or macOS, x64 or arm64, from the [tmux project's own builds](https://github.com/tmux/tmux-builds), with the licences. A file whose SHA-256 differs from the one fixed in Matka is refused.

- This copy belongs to Matka. It is in the package's `vendor` folder, or in `~/.matka/tools` if the installation could not write there. It is not on your PATH and needs no administrator rights.
- If that fails, for example offline or with `--ignore-scripts`, the installation still succeeds. The first `matka-cli run` tries again.
- `MATKA_SKIP_TMUX=1` prevents the download during installation.

The macOS files were checked against their SHA-256, but never run.

## Tests

```sh
pnpm --filter @matka/cli test                                # tmux tests are skipped, with a warning, if it is missing
pnpm check:cli:package                                       # packs, installs offline in an empty folder, runs
pnpm --filter @matka/agent-probe lab claude slowManagedRun   # the real agent, also with codex
```

`slowInterface` types into the real interfaces, in a disposable home: a prompt, `/clear`, `/resume`, and work over a real SSH connection that is then killed. It needs an SSH server. If tmux or that is not installed, put a folder that contains `bin/tmux` in `LAB_TMUX`, and one with the server in `LAB_SSH`.

`slowResume` does everything from [Resume](#resume) in the real interfaces, in terminals of their own.

The first suite uses real tmux and a script in place of the agent. `slowManagedRun` uses the real agents in their headless modes.

### By hand

1. `matka-cli run claude`. Answer its questions, send `hello`, then press Ctrl+B and D.
2. `matka-cli sessions` should show the session as tracked, with its run.
3. Close the terminal, open another one, and run `matka-cli attach` with the run's ID. Resize the window.
4. Repeat over SSH, and break the connection instead.
5. Do the same with `matka-cli run codex`.
