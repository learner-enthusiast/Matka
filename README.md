# Matka

The five-app foundation runs locally. The clients explain where tracked sessions will appear after pairing. People sign in with Clerk and pair machines from the CLI. The CLI can follow single sessions of Claude Code, Codex, Grok Build, Cursor CLI, Copilot CLI, Antigravity CLI and Gemini CLI locally, metadata only. A tracked session can also be shared with your account. The web dashboard and the phone app then show it live, and can answer what its agent asks.

## Start here

Use Node 24 LTS (tested on 24.10.0) with Corepack available. From a clean checkout run `corepack pnpm install --frozen-lockfile`. Use pnpm 10.20.0 as pinned, or prefix pnpm commands with `corepack`. Do not install in individual app directories.

| Directory    | Run from the root                   | Expected result                                                                                                                                                        |
| ------------ | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| apps/cli     | `pnpm dev:cli`                      | Open the interactive command prompt.                                                                                                                                   |
| apps/server  | `pnpm db:up` then `pnpm dev:server` | Postgres must be reachable at `DATABASE_URL`. Hono listens on 127.0.0.1:4000 after `SELECT 1` succeeds. `curl http://127.0.0.1:4000/health` returns `{"status":"ok"}`. |
| apps/web     | `pnpm dev:web`                      | Open http://localhost:3000 for the home page. Check server queries /trpc/health only on demand.                                                                        |
| apps/desktop | `pnpm dev:desktop`                  | Tauri opens Matka with Vite at 127.0.0.1:1420.                                                                                                                         |
| apps/mobile  | `pnpm dev:mobile`                   | Expo Go on your phone. [Set it up](apps/mobile/README.md) first.                                                                                                       |

Run each independently. Stop with Ctrl+C and rerun to restart. Close the native window or phone app too. To exercise offline behavior, keep the server stopped for two launches. The browser button targets the default local server. CORS allows http://localhost:3000 and http://127.0.0.1:3000 by default. The server accepts an IPv4 HOST and decimal PORT (0 selects a free port). Free occupied default ports or use `PORT=4100 pnpm dev:server` for a separate HTTP test.

## Terminal CLI

Run `pnpm dev:cli` from the root. With the built `matka-cli` executable on your path, run `matka-cli` to open the same interface. The header shows the package version, local hostname and operating system.

| Interactive  | Direct                            | Output or action                            |
| ------------ | --------------------------------- | ------------------------------------------- |
| `/help`      | `matka-cli --help`                | Available commands                          |
| `/version`   | `matka-cli --version`             | Package version                             |
| `/login`     | `matka-cli login`                 | Pair this machine                           |
| `/status`    | `matka-cli status`                | Machine, pairing and daemon                 |
| `/logout`    | `matka-cli logout`                | Revoke this machine                         |
| `/sessions`  | `matka-cli sessions`              | Agent sessions on this machine              |
| `/track`     | `matka-cli track <session>`       | Follow one session                          |
| `/untrack`   | `matka-cli untrack <session>`     | Stop and delete its events                  |
| `/events`    | `matka-cli events <session>`      | Events of a tracked session                 |
| `/share`     | `matka-cli share <session>`       | Send one session's metadata to your account |
| `/unshare`   | `matka-cli unshare <session>`     | Stop, and delete what was not sent          |
| `/remote`    | `matka-cli remote <session>`      | Let your account answer this session        |
| `/unremote`  | `matka-cli unremote <session>`    | Stop that                                   |
| `/setup`     | `matka-cli setup [--dry-run]`     | Install hooks and skills                    |
| `/uninstall` | `matka-cli uninstall`             | Remove them                                 |
| `/doctor`    | `matka-cli doctor`                | Check agents, hooks and daemon              |
| `/daemon`    | `matka-cli daemon [status\|stop]` | Receive agent events, check or stop that    |
| `/detach`    | `matka-cli --detach`              | Keep the daemon in the background           |
| `/run`       | `matka-cli run claude`            | Start an agent that needs no terminal       |
| `/resume`    | `matka-cli resume claude <ID>`    | Go on with an earlier session               |
| `/attach`    | `matka-cli attach <run>`          | Open it again                               |
| `/stop`      | `matka-cli stop <run>`            | End it                                      |
| `/logs`      | `matka-cli logs [run]`            | Output that is kept of a run                |
| `/exit`      |                                   | Close the interface                         |

Type `/` to discover commands. Use ↑/↓ to select, Tab to complete, Enter to run and Esc to dismiss. With the menu closed, ↑/↓ recall command history. Edit with ←/→, Home, End, Backspace and Delete. Ctrl+C cancels the current operation or input, and exits at an empty prompt. Ctrl+L clears visible activity.

For development, `pnpm dev:cli --help` and `pnpm dev:cli --version` forward arguments. For scripts, build with `pnpm --filter @matka/cli build`, then use `node apps/cli/dist/main.js status`. With redirected stdin or stdout, a bare invocation prints help. Direct commands write results to stdout and return 0. Invalid commands and arguments write usage errors to stderr and return 1.

## Follow agent sessions locally

Tracking is off until you start it for one session. `matka-cli setup` changes your agents' user settings, so preview it with `matka-cli setup --dry-run`. [Local monitoring](docs/local-monitoring.md) covers setup, use, what is kept and troubleshooting. [Managed runs](docs/managed-runs.md) covers agents that go on without a terminal, and [terminal output](docs/terminal-output.md) how to keep what they print. Installing the CLI from npm also installs tmux for this, if it is missing.

## Share a session

On a paired machine, `matka-cli share <session>` shows what would be sent, and `--yes` starts it. Only metadata is sent, never prompts, commands, file names or output. [Sharing sessions](docs/event-ingestion.md) covers consent, delivery, the API and the tests.

## Answer an agent from the browser

`matka-cli remote <session>` shows what you agree to, and `--yes` turns it on for one shared session. With `--prompts` you can also send the session messages that it did not ask for. Its permission requests and questions then appear at http://localhost:3000. [Remote answers](docs/remote-answers.md) covers what each agent supports, delivery and limits. The [test plan](docs/testing/test-plan.md) covers `pnpm test:matka:gate`.

## Connect another agent

`matka-cli launch allow --folder <path>` shows what it means to start agents on this machine from the dashboard, and `--yes` allows it. `/model` and `/effort` choose the agent's model and how hard it thinks, on the dashboard and the phone alike, also while it runs. With `--sessions` you can pick up earlier conversations from a list. [Remote launch](docs/remote-launch.md) covers consent, each agent and limits, [native commands](docs/native-commands.md) what `/compact`, `/review` and `/btw` can do from elsewhere, and [subagents](docs/subagents.md) what you see of them.

An agent such as Claude Code or Codex can follow your sessions through MCP, and answer or leave messages if you allow it. [Connected agents](docs/mcp/README.md) covers the Clerk settings, setup, permissions and limits. It is off until `MATKA_MCP_URL` is set.

## Sign in and pair a machine

You need a Clerk development application. [Authentication and device pairing](docs/device-authentication.md) lists the variables for `.env` and `apps/web/.env.local`, the API contracts and the security limits.

1. `pnpm db:up`, then `pnpm db:migrate`
2. `pnpm dev:server` and `pnpm dev:web`, each in its own terminal
3. `pnpm dev:cli`, then `/login` (or `pnpm dev:cli login`)
4. Open the printed link, sign in, enter the code and approve the machine
5. Manage machines at http://localhost:3000/devices

Without Clerk keys the apps still build and run. Account pages say that sign-in is not configured, and protected API routes return 503.

## Use it on a phone

The [phone app](apps/mobile/README.md) shows shared sessions and answers questions. It runs in [Expo Go](https://expo.dev/go) for SDK 58 through `pnpm dev:mobile`, once a Clerk key, `MATKA_NATIVE_CLIENTS=true` and a way to reach the server are set. Without them it opens and says what is missing. It does not send notifications yet.

If the phone cannot connect to Metro, check local network permissions and Wi-Fi client isolation. Use the current QR code after changing networks. If Metro has stale dependencies run `pnpm dev:mobile --clear`.

## Requirements and checks

- Desktop uses Rust 1.100.1 with rustfmt and the [Tauri 2 platform prerequisites](https://v2.tauri.app/start/prerequisites/). Ubuntu 24.04 needs WebKitGTK 4.1 and the packages in .github/workflows/checks.yml. Use Xcode command line tools on macOS or MSVC C++ build tools and WebView2 on Windows. A graphical session is required. The development identifier is dev.matka.desktop pending a final product ID.
- `pnpm check` verifies script coverage, effective strict settings, formatting, typed ESLint, tests and portable builds. `pnpm build` includes Next production output, Vite assets, CLI and server compilation and both Metro exports. Try `./apps/cli/dist/main.js --version` on Unix.
- `pnpm check:desktop:native` verifies Rust. `pnpm --filter @matka/desktop compile` builds an unsigned release executable without packaging. Use a boolean CI value if set.
- `pnpm --filter @matka/mobile compat` checks versions. `pnpm --filter @matka/mobile android` and `pnpm --filter @matka/mobile ios` export JavaScript and assets to separate apps/mobile/dist directories. Device execution requires separate testing.

## PostgreSQL (local development)

The API requires PostgreSQL. Clients still work without the database when the server is stopped.

1. Copy `.env.example` to `.env` at the repository root (or add the `POSTGRES_*` and `DATABASE_URL` variables to an existing `.env`).
2. `pnpm db:up` — starts Postgres 17 on `127.0.0.1:5432` with profile `local`, a named volume and `pg_isready` health checks.
3. `pnpm dev:server` — loads `.env`, connects through `@matka/db` (retries with backoff), then listens for HTTP.

Other database commands: `pnpm db:migrate` (apply Drizzle migrations), `pnpm db:generate` (regenerate SQL after schema edits), `pnpm db:studio`, `pnpm db:logs`, `pnpm db:down` (does not remove the named volume). Schema reference: [docs/database-schema.md](docs/database-schema.md). `docker compose --env-file .env --profile local config -q` validates Compose.

`pnpm queue:up` and `pnpm dev:worker` start Redis and the [worker](docs/terminal-output.md#run-the-queue-and-the-worker). Production needs both. A development server works without them if `REDIS_URL` is not set.

Connection pooling, Drizzle initialization and retries live in `packages/db`.

### `@matka/db` tests

- Unit: `pnpm --filter @matka/db test`
- Server unit (mocked DB): `pnpm --filter @matka/server test`
- Integration: run after `pnpm db:up`. Each suite creates and drops its own database, and is skipped when PostgreSQL cannot be reached.

See [architecture](docs/architecture/overview.md), [local monitoring](docs/local-monitoring.md), [the connection of a machine](docs/device-connection.md), [sharing sessions](docs/event-ingestion.md), [agent capabilities](docs/agent-capabilities.md), [verification](docs/build-progress.md) and [contributing](AGENTS.md).

## Interface development

[Design system and screenshots](docs/design-system.md) cover the dark-only welcome screens. The root development commands prepare shared dependencies first. For standalone frontend or native build commands on a fresh checkout run `pnpm exec turbo run build --filter=@matka/design-tokens --filter=@matka/welcome` first.

## Licence

[MIT](https://github.com/learner-enthusiast/Matka/blob/main/LICENSE)
