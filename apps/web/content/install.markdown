Matka is one program, installed with npm.

## What you need

- Linux or macOS. It is tested on Linux, and macOS should work but is not tested. Windows is not supported yet.
- [Node.js 24](https://nodejs.org/en/download).
- At least one [supported agent](/docs/agents).

Background runs use tmux. If it is missing, Matka adds its own copy and leaves your system alone.

## Install

```prompt
Install the Matka command line on this machine.

1. Read https://matka.arnabsamanta.in/docs/install.md first.
2. Check that `node --version` is 24. If it is not, tell me and ask how I want to install Node 24. Do not change my Node version by yourself.
3. Run `npm install -g matka-cli`. If npm lacks permission, do not use sudo. Explain the choices and ask me.
4. Run `matka-cli --version` and `matka-cli doctor`, and tell me what they say about my agents.
```

```sh
npm install -g matka-cli
matka-cli --version
```

> The `-g` matters. Without it, npm installs Matka into the current folder only, and your shell does not find the `matka-cli` command.

## Update

```sh
npm install -g matka-cli@latest
matka-cli setup
```

Run `matka-cli setup` again after an update, because the hooks may have changed. In Codex, review them again with `/hooks`.

[Downloads](/downloads) lists every version.

## Remove

`matka-cli uninstall` takes out only what Matka added to your agents' settings, and keeps anything that you edited. Run it before you remove the program.

```sh
matka-cli logout
matka-cli uninstall
npm uninstall -g matka-cli
```
