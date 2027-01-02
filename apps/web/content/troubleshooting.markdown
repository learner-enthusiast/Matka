Start with `matka-cli doctor`. It checks your agents, the hooks and the daemon, and says what to do.

```prompt
Matka does not work as expected on this machine. Find out why.

1. Read https://matka.arnabsamanta.in/docs/troubleshooting.md first.
2. Run `matka-cli --version`, `matka-cli status`, `matka-cli doctor` and `matka-cli transport status`.
3. Explain in plain words what is wrong, and suggest the smallest fix.
4. Ask me before you change any settings. Do not edit my agents' hooks by hand. Use `matka-cli setup`.

This is what I see:
```

```sh
matka-cli status
matka-cli doctor
matka-cli transport status
```

## Common problems

| What you see                                   | What to do                                                                                                                                                                                                                  |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `matka-cli` crashes with "Cannot find package" | You have version 0.1.0, which is broken. Its command was `matka`. Run `npm install -g matka-cli@latest`                                                                                                                     |
| `matka-cli: command not found`                 | It was probably installed without `-g`, which puts it into the current folder only. Run `npm install -g matka-cli`. If that does not help, npm's global `bin` folder is not on your PATH. `npm prefix -g` shows where it is |
| npm says `EACCES`                              | Install Node with a version manager such as nvm or fnm. Do not use sudo                                                                                                                                                     |
| `/matka` is an unknown command                 | Run `matka-cli setup`, then open a new session                                                                                                                                                                              |
| The agent answers `/matka start` itself        | The hook did not run. In Codex, trust it in `/hooks`                                                                                                                                                                        |
| A session is missing from the list             | Send it a prompt. It appears with its next event                                                                                                                                                                            |
| "The daemon is not running"                    | Run `matka-cli --detach`. It does not start again after a restart                                                                                                                                                           |
| "Run this in your own terminal"                | You are in an agent's shell. Consent has to come from you                                                                                                                                                                   |
| Tracking stopped by itself                     | The session was resumed, or the daemon restarted. Start tracking again                                                                                                                                                      |
| A session does not reach the website           | Check that it is shared, then run `matka-cli transport status`                                                                                                                                                              |

## Still stuck?

[Open an issue](https://github.com/learner-enthusiast/Matka/issues) with the output of `matka-cli doctor`. It contains paths with your user name, so read it before you post it.
