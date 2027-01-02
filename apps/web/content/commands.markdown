Everything that `matka-cli` can do. Run `matka-cli help` to see the commands of your version.

`<session>` is a session's full ID or the eight characters that `matka-cli sessions` shows. `<run>` is the ID of an agent that Matka started.

## Machine

| Command                      | What it does                                         |
| ---------------------------- | ---------------------------------------------------- |
| `matka-cli`                  | Opens the menu                                       |
| `matka-cli login`            | Pairs this machine with your account                 |
| `matka-cli logout`           | Revokes this machine's access                        |
| `matka-cli status`           | Shows the machine, its pairing and the daemon        |
| `matka-cli setup`            | Connects your agents. `--dry-run` only shows changes |
| `matka-cli uninstall`        | Removes what setup added                             |
| `matka-cli doctor`           | Checks agents, hooks and the daemon                  |
| `matka-cli --detach`         | Keeps the daemon running in the background           |
| `matka-cli daemon status`    | Shows the daemon and how many agents it started      |
| `matka-cli daemon stop`      | Stops the daemon. Agents go on, unmonitored          |
| `matka-cli transport status` | Shows the connection to the server                   |

## Sessions

| Command                        | What it does                                              |
| ------------------------------ | --------------------------------------------------------- |
| `matka-cli sessions`           | Lists the agent sessions on this machine                  |
| `matka-cli track <session>`    | Follows a session, on this machine only                   |
| `matka-cli untrack <session>`  | Stops, and deletes its events here                        |
| `matka-cli events <session>`   | Shows what happened in it                                 |
| `matka-cli share <session>`    | Sends its state and events to your account. Needs `--yes` |
| `matka-cli unshare <session>`  | Stops sending                                             |
| `matka-cli remote <session>`   | Allows answers from elsewhere. Needs `--yes`              |
| `matka-cli unremote <session>` | Turns that off                                            |
| `matka-cli messages <session>` | Reads messages that connected agents left                 |

`matka-cli remote` also takes `--prompts`, for messages at any time, and with it `--commands`, for `/compact` and `/review` in Codex.

## Running agents

| Command                         | What it does                                                      |
| ------------------------------- | ----------------------------------------------------------------- |
| `matka-cli run <agent>`         | Starts an agent that goes on without the terminal                 |
| `matka-cli resume <agent> <ID>` | Goes on with an earlier session                                   |
| `matka-cli attach <run>`        | Opens an agent that Matka started                                 |
| `matka-cli stop <run>`          | Ends it. Needs `--yes`                                            |
| `matka-cli logs <run>`          | Prints what it printed, if you chose to keep that                 |
| `matka-cli launch allow`        | Lets your account start agents here. Needs `--folder` and `--yes` |
| `matka-cli launch status`       | Shows what is allowed                                             |
| `matka-cli launch forbid`       | Ends it                                                           |

`<agent>` is `claude`, `codex`, `grok`, `cursor`, `copilot`, `agy` or `gemini`.

## Settings

| Variable            | What it does                                         |
| ------------------- | ---------------------------------------------------- |
| `MATKA_SERVER_URL`  | Uses your own server, when you run `matka-cli login` |
| `MATKA_HOME`        | Keeps Matka's files somewhere other than `~/.matka`  |
| `MATKA_CLAUDE_PATH` | Names the Claude Code program to use                 |
| `MATKA_CODEX_PATH`  | Names the Codex program to use                       |
| `MATKA_CURSOR_PATH` | Names the Cursor program to use                      |
