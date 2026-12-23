# Matka

The five-app foundation runs locally. The clients explain where tracked sessions will appear after pairing. There is no agent integration or log collection yet.

## Start here

Use Node 24 LTS (tested on 24.10.0) with Corepack available. From a clean checkout run `corepack pnpm install --frozen-lockfile`. Use pnpm 10.20.0 as pinned, or prefix pnpm commands with `corepack`. Do not install in individual app directories.

| Directory    | Run from the root                                 | Expected result                                                                                                       |
| ------------ | ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| apps/cli     | `pnpm dev:cli --help` or `pnpm dev:cli --version` | Usage or 0.1.0 and exit. Unknown commands exit 1.                                                                     |
| apps/server  | `pnpm dev:server`                                 | Node and Hono listen on 127.0.0.1:4000. `curl http://127.0.0.1:4000/health` returns `{"status":"ok"}`.                |
| apps/web     | `pnpm dev:web`                                    | Open http://127.0.0.1:3000 for the welcome screen. Check server queries /trpc/health only on demand.                  |
| apps/desktop | `pnpm dev:desktop`                                | Tauri opens Matka with Vite at 127.0.0.1:1420.                                                                        |
| apps/mobile  | `pnpm dev:mobile`                                 | Metro on 8081. Press a for Android, i for iOS or scan the QR code on the same network with SDK 55 compatible Expo Go. |

Run each independently. Stop with Ctrl+C and rerun to restart. Close the native window or phone app too. To exercise offline behavior, keep the server stopped for two launches. The browser button targets the default local server. Use the exact web origin above for CORS. The server accepts an IPv4 HOST and decimal PORT (0 selects a free port). Free occupied default ports or use `PORT=4100 pnpm dev:server` for a separate HTTP test.

## Requirements and checks

- Desktop uses Rust 1.100.1 with rustfmt and the [Tauri 2 platform prerequisites](https://v2.tauri.app/start/prerequisites/). Ubuntu 24.04 needs WebKitGTK 4.1 and the packages in .github/workflows/checks.yml. Use Xcode command line tools on macOS or MSVC C++ build tools and WebView2 on Windows. A graphical session is required. The development identifier is dev.matka.desktop pending a final product ID.
- Start an Android Studio virtual device with acceleration enabled or connect a test phone. Check `adb devices`. Use Xcode Simulator on macOS for iOS. Match the Expo Go SDK to the project. If Metro has stale dependencies run `pnpm dev:mobile --clear`.
- `pnpm check` verifies script coverage, effective strict settings, formatting, typed ESLint, tests and portable builds. `pnpm build` includes Next production output, Vite assets, CLI and server compilation and both Metro exports. Try `./apps/cli/dist/main.js --version` on Unix.
- `pnpm check:desktop:native` verifies Rust. `pnpm --filter @matka/desktop compile` builds an unsigned release executable without packaging. Use a boolean CI value if set.
- `pnpm --filter @matka/mobile compat` checks versions. `pnpm --filter @matka/mobile android` and `pnpm --filter @matka/mobile ios` export JavaScript and assets to separate apps/mobile/dist directories. Device execution requires separate testing.

## Optional disposable PostgreSQL

All apps work with Docker stopped. For a local test only, copy .env.example to an unused root .env and replace the disposable password. The example user and database are matka_test. Run `docker compose --profile local config -q`, then `docker compose --profile local up -d --wait postgres` to listen on 127.0.0.1:5432. Stop with `docker compose --profile local down`. No application schema or migrations exist.

See [architecture](docs/architecture/overview.md), [verification](docs/build-progress.md) and [contributing](AGENTS.md).
