# Matka

The five-app foundation runs locally. The clients explain where tracked sessions will appear after pairing. People sign in with Clerk and pair machines from the CLI. The CLI can follow single Claude Code and Codex sessions locally, metadata only. A tracked session can also be shared with your account. No app shows shared sessions yet.

## Start here

Use Node 24 LTS (tested on 24.10.0) with Corepack available. From a clean checkout run `corepack pnpm install --frozen-lockfile`. Use pnpm 10.20.0 as pinned, or prefix pnpm commands with `corepack`. Do not install in individual app directories.

| Directory    | Run from the root                   | Expected result                                                                                                                                                        |
| ------------ | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| apps/cli     | `pnpm dev:cli`                      | Open the interactive command prompt.                                                                                                                                   |
| apps/server  | `pnpm db:up` then `pnpm dev:server` | Postgres must be reachable at `DATABASE_URL`. Hono listens on 127.0.0.1:4000 after `SELECT 1` succeeds. `curl http://127.0.0.1:4000/health` returns `{"status":"ok"}`. |
| apps/web     | `pnpm dev:web`                      | Open http://localhost:3000 for the welcome screen. Check server queries /trpc/health only on demand.                                                                   |
| apps/desktop | `pnpm dev:desktop`                  | Tauri opens Matka with Vite at 127.0.0.1:1420.                                                                                                                         |
| apps/mobile  | `pnpm dev:mobile`                   | Expo Go on your phone over Wi-Fi. Scan the Metro QR code.                                                                                                              |

Run each independently. Stop with Ctrl+C and rerun to restart. Close the native window or phone app too. To exercise offline behavior, keep the server stopped for two launches. The browser button targets the default local server. CORS allows http://localhost:3000 and http://127.0.0.1:3000 by default. The server accepts an IPv4 HOST and decimal PORT (0 selects a free port). Free occupied default ports or use `PORT=4100 pnpm dev:server` for a separate HTTP test.

## Terminal CLI

Run `pnpm dev:cli` from the root. With the built `matka` executable on your path, run `matka` to open the same interface. The header shows the package version, local hostname and operating system.

| Interactive  | Direct                     | Output or action                            |
| ------------ | -------------------------- | ------------------------------------------- |
| `/help`      | `matka --help`             | Available commands                          |
| `/version`   | `matka --version`          | Package version                             |
| `/login`     | `matka login`              | Pair this machine                           |
| `/status`    | `matka status`             | Machine, pairing and daemon                 |
| `/logout`    | `matka logout`             | Revoke this machine                         |
| `/sessions`  | `matka sessions`           | Agent sessions on this machine              |
| `/track`     | `matka track <session>`    | Follow one session                          |
| `/untrack`   | `matka untrack <session>`  | Stop and delete its events                  |
| `/events`    | `matka events <session>`   | Events of a tracked session                 |
| `/share`     | `matka share <session>`    | Send one session's metadata to your account |
| `/unshare`   | `matka unshare <session>`  | Stop, and delete what was not sent          |
| `/remote`    | `matka remote <session>`   | Let your account answer this session        |
| `/unremote`  | `matka unremote <session>` | Stop that                                   |
| `/setup`     | `matka setup [--dry-run]`  | Install hooks and skills                    |
| `/uninstall` | `matka uninstall`          | Remove them                                 |
| `/doctor`    | `matka doctor`             | Check agents, hooks and daemon              |
|              | `matka daemon`             | Receive agent events until stopped          |
| `/exit`      |                            | Close the interface                         |

Type `/` to discover commands. Use ↑/↓ to select, Tab to complete, Enter to run and Esc to dismiss. With the menu closed, ↑/↓ recall command history. Edit with ←/→, Home, End, Backspace and Delete. Ctrl+C cancels the current operation or input, and exits at an empty prompt. Ctrl+L clears visible activity.

For development, `pnpm dev:cli --help` and `pnpm dev:cli --version` forward arguments. For scripts, build with `pnpm --filter @matka/cli build`, then use `node apps/cli/dist/main.js status`. With redirected stdin or stdout, a bare invocation prints help. Direct commands write results to stdout and return 0. Invalid commands and arguments write usage errors to stderr and return 1.

## Follow agent sessions locally

Tracking is off until you start it for one session. `matka setup` changes your agents' user settings, so preview it with `matka setup --dry-run`. [Local monitoring](docs/local-monitoring.md) covers setup, use, what is kept and troubleshooting.

## Share a session

On a paired machine, `matka share <session>` shows what would be sent, and `--yes` starts it. Only metadata is sent, never prompts, commands, file names or output. [Sharing sessions](docs/event-ingestion.md) covers consent, delivery, the API and the tests.

## Answer an agent from the browser

`matka remote <session>` shows what you agree to, and `--yes` turns it on for one shared session. Its permission requests and questions then appear at http://localhost:3000. [Remote answers](docs/remote-answers.md) covers what each agent supports, delivery and limits. The [test plan](docs/testing/test-plan.md) covers `pnpm test:matka:gate`.

## Sign in and pair a machine

You need a Clerk development application. [Authentication and device pairing](docs/device-authentication.md) lists the variables for `.env` and `apps/web/.env.local`, the API contracts and the security limits.

1. `pnpm db:up`, then `pnpm db:migrate`
2. `pnpm dev:server` and `pnpm dev:web`, each in its own terminal
3. `pnpm dev:cli`, then `/login` (or `pnpm dev:cli login`)
4. Open the printed link, sign in, enter the code and approve the machine
5. Manage machines at http://localhost:3000/devices

Without Clerk keys the apps still build and run. Account pages say that sign-in is not configured, and protected API routes return 503.

## Preview on a phone

1. Install [Expo Go](https://expo.dev/go) for SDK 58 from the Play Store or App Store. Connect the phone and computer to the same trusted Wi-Fi. No Android Studio, emulator or USB connection is required.
2. Run `pnpm dev:mobile` in the repository root. Leave the terminal open. Expo starts in Go mode over the LAN on port 8081. Scan the QR code inside Expo Go on Android or with Camera on iPhone.
3. Check that the dark Matka welcome panel appears with the API stopped. Background the app and reopen it. Press Ctrl+C to stop Metro.

If the phone cannot connect, check local network permissions and Wi-Fi client isolation. Use the current QR code after changing networks. If Metro has stale dependencies run `pnpm dev:mobile --clear`. Expo Go previews the UI using its own native shell. Standalone splash behavior needs a separate native build.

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

Connection pooling, Drizzle initialization and retries live in `packages/db`.

### `@matka/db` tests

- Unit: `pnpm --filter @matka/db test`
- Server unit (mocked DB): `pnpm --filter @matka/server test`
- Integration: run after `pnpm db:up`. Each suite creates and drops its own database, and is skipped when PostgreSQL cannot be reached.

See [architecture](docs/architecture/overview.md), [local monitoring](docs/local-monitoring.md), [sharing sessions](docs/event-ingestion.md), [agent capabilities](docs/agent-capabilities.md), [verification](docs/build-progress.md) and [contributing](AGENTS.md).

## Interface development

[Design system and screenshots](docs/design-system.md) cover the dark-only welcome screens. The root development commands prepare shared dependencies first. For standalone frontend or native build commands on a fresh checkout run `pnpm exec turbo run build --filter=@matka/design-tokens --filter=@matka/welcome` first.
