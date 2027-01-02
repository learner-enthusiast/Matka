# Matka

Follow your coding agents from the terminal, and answer them from the browser or your phone.

```sh
npm install -g matka-cli
matka login
```

`matka login` prints a link. Open it, sign in and approve this machine. Run `matka` for the menu, or `matka help` for all commands.

Needs Node 24 on Linux or macOS. Background runs use tmux, which is added if it is missing.

To use your own server, set its address before you log in:

```sh
MATKA_SERVER_URL=https://matka-api.example.com matka login
```

Source and documentation: [github.com/learner-enthusiast/Matka](https://github.com/learner-enthusiast/Matka)
