# Matka

**Your agent has a question. Answer from anywhere.**

Coding agents stop and wait for you. Matka brings their questions to your browser and phone, and takes your answer back to the terminal.

[![npm version](https://img.shields.io/npm/v/matka-cli?color=ffb637&labelColor=17171b)](https://www.npmjs.com/package/matka-cli) [![Node 24](https://img.shields.io/badge/node-24-55dde0?labelColor=17171b)](https://nodejs.org)

[Website](https://matka.arnabsamanta.in) · [Docs](https://matka.arnabsamanta.in/docs) · [Downloads](https://matka.arnabsamanta.in/downloads) · [Report a problem](https://github.com/learner-enthusiast/Matka/issues)

![A question from Claude Code, approved from the browser](https://raw.githubusercontent.com/learner-enthusiast/Matka/main/apps/web/app/opengraph-image.png)

## What it does

- **See every agent in one place.** Which one works, which one is done, and which one waits for you, on all your machines.
- **Answer from anywhere.** Approve a command, answer a question or send a message, from the browser or the Android app.
- **Start work from your phone.** Choose a folder that you allowed, an agent and a model. It runs on your own machine.
- **Close the terminal, keep the agent.** `matka-cli run claude` goes on when the window closes or SSH drops.
- **Private by default.** Nothing leaves your machine until you share a session.

## Quick start

You need Node 24 on Linux or macOS. It is tested on Linux. Windows is not supported yet.

### Let your agent do it

Paste this into Claude Code, Codex or another coding agent:

```text
Set up Matka on this machine. Read https://matka.arnabsamanta.in/docs/install.md
and https://matka.arnabsamanta.in/docs/setup.md first, and follow them. Show me
the login link and wait for my approval. Ask me before you change any settings.
```

### Or do it by hand

```sh
npm install -g matka-cli
```

```sh
matka-cli login
```

Open the link and approve this machine. Then connect your agents and keep Matka running in the background:

```sh
matka-cli setup
```

```sh
matka-cli --detach
```

In Codex, also open `/hooks` and trust the Matka hooks.

## Answer your first question

1. In Claude Code, type `/matka start`. In the other agents, type `$matka start`.
2. In a terminal, run `matka-cli` and choose `/share`, then `/remote`. Each shows what you agree to first.
3. Open [your sessions](https://matka.arnabsamanta.in/sessions) in the browser or the [Android app](https://matka.arnabsamanta.in/downloads).

You can still answer in the terminal at any time.

## Supported agents

| Agent           | Follow | Start from elsewhere | Answer from elsewhere    |
| --------------- | :----: | :------------------: | ------------------------ |
| Claude Code     |   ✓    |          ✓           | ✓                        |
| Codex           |   ✓    |          ✓           | Permissions and messages |
| Grok Build      |   ✓    |          ✓           | With `--answers`         |
| Cursor CLI      |   ✓    |          ✓           | With `--answers`         |
| Copilot CLI     |   ✓    |          ✓           | With `--answers`         |
| Antigravity CLI |   ✓    |          ✓           | With `--answers`         |
| Gemini CLI      |   ✓    |          ✓           | With `--answers`         |

The last five ask only the program that started them. `matka-cli run grok --answers` lets Matka start one, so you can approve, deny and send messages from your browser or phone.

## Commands

| Command                                        | What it does                                    |
| ---------------------------------------------- | ----------------------------------------------- |
| `matka-cli`                                    | Opens the menu                                  |
| `matka-cli sessions`                           | Lists the agent sessions on this machine        |
| `matka-cli track <session>`                    | Follows a session, on this machine only         |
| `matka-cli share <session> --yes`              | Sends its state and events to your account      |
| `matka-cli remote <session> --yes`             | Allows answers from the browser and phone       |
| `matka-cli run <agent>`                        | Starts an agent that goes on without a terminal |
| `matka-cli attach <run>`                       | Opens it again                                  |
| `matka-cli launch allow --folder <path> --yes` | Lets your account start agents in that folder   |
| `matka-cli doctor`                             | Finds out what is wrong                         |

[All commands](https://matka.arnabsamanta.in/docs/commands)

## What is sent

Sharing a session sends its state and events. Prompts, commands, file names and output are not sent. With remote answers, what the agent asks and what you answer are sent too. Text that looks like a password or key is hidden, but not every secret can be recognized. [Everything that is sent](https://matka.arnabsamanta.in/docs/privacy)

## Your own server

The website, the API and this program are in [one repository](https://github.com/learner-enthusiast/Matka), with the files to [run them yourself](https://matka.arnabsamanta.in/docs/self-hosting).

```sh
MATKA_SERVER_URL=https://matka-api.example.com matka-cli login
```

## Update or remove

```sh
npm install -g matka-cli@latest
```

To remove it, run `matka-cli logout` and `matka-cli uninstall`, then `npm uninstall -g matka-cli`.

## Licence

[MIT](https://github.com/learner-enthusiast/Matka/blob/main/LICENSE)
