# Matka build progress

## 01 · Clients

- Empty workspace apart from two prompts, renamed throughout by request. Git metadata inaccessible. Node 24.10.0, pnpm 10.20.0. Initial pnpm install used a temporary writable store after read-only cache errors. pnpm -r list --depth -1, build and test passed for apps/cli (three compiled cases outside the project).
- Clean temporary pnpm install --offline --frozen-lockfile, pnpm -r typecheck and pnpm -r list --depth -1 passed for @matka/{cli,desktop,mobile,web}. Vite 8.4.5 produced src-tauri/../dist/index.html. Next 16.5.3 built a static page offline from the API.
- Expo compatibility initially flagged patch versions. An iOS export overlapped dependency replacement and failed. After install, mobile compat, expo-modules-autolinking verify and mobile build passed (Android and iOS Hermes exports). React DOM pinned locally for the Expo CLI peer. Cargo.lock generated. Native checks follow in 02, launches in 03.

## 02 · Quality

- Added shared TS and ESLint configs, Prettier, scripts/workspaces.mjs, Turbo tasks, CLI and welcome tests and AGENTS.md. Fixed a JSON import attribute and serialized Next build after type checking and lint to avoid a generated types race.
- pnpm check passed twice (16/16 each), then independently rejected disposable desktop, mobile and web files with TS2322. Removed probes and passed twice again. No persistent servers.
- Ubuntu 24.04, WebKitGTK 2.52.6. Installed Rust 1.86 below dependency minimum, used temporary Rust 1.100.1. pnpm check:desktop:native and cargo build --locked passed. Next 03.

## 03 · Health and independent launches

- Added apps/server and packages/{logger,services,trpc}. pnpm exec turbo run lint typecheck test build passed 30/30 including malformed configuration, log filtering, real typed client and HTTP equality, port conflict, SIGINT and SIGTERM on compiled ephemeral listeners.
- pnpm dev:cli --help and --version worked. pnpm dev:web in Chrome at 360px displayed the welcome page and offline result without the API. pnpm dev:server, curl /health and the same button then returned ok and online. Stopped test processes.
- Ubuntu 24.04 X11, unsigned pnpm --filter @matka/desktop compile passed after setting CI=true instead of numeric 1. Verified the release window twice by process ID and OCR with API stopped. Both showed Welcome to Matka and the pairing text.
- pnpm dev:mobile --offline started Metro. adb devices empty, emulator -accel-check missing /dev/kvm and no iOS simulator on Linux. Device launch and restart unverified. Run pnpm dev:mobile on a compatible device and repeat offline from the API. Next 04.

## 04 · CI and handoff

- Added independent Workspace, Desktop and Mobile exports jobs, README, docs/architecture/overview.md and optional local Compose profile. actionlint 1.7.12, docker compose --env-file .env.example --profile local config -q (Compose 2.32.4), pnpm install --frozen-lockfile and pnpm check passed (30/30). No Postgres started.
- Repeated desktop build, pnpm check:desktop:native, unsigned compile, mobile compat and both platform exports successfully. No mobile native binary built. Device checks remain open as in 03.
- User authorized push after initial inspection. Initialized main and verified empty origin. Hosted CI pending push, check with gh run list --workflow checks.yml. Next planned task 05 remains outside this foundation.
- Fresh temporary checkout equivalent passed all 30 tasks without cache. After authorization, pushed foundation 6b9d5fc with the supplied 04A brief. All three [GitHub jobs](https://github.com/learner-enthusiast/Matka/actions/runs/51262935657) passed.

## 04A · Dark interface

- Added packages/design-tokens, packages/welcome and dark startup settings for all three clients. Tailwind 4.3.5 on DOM, NativeWind 4.2.7 and Tailwind 3.4.19 on mobile. Fixed isolated Metro resolution by declaring the interop runtime. Fixed Jest JSX selection and compiled native utilities in the component test.
- Frozen install, pnpm check (37/37), actionlint, Expo compat, both exports, pnpm check:desktop:native and unsigned Tauri compile passed locally. Hosted results above cover 01–04 only. Separate commits 8cdd8a8 and 6b7d2af appeared during editing. Remote main advanced to 6b7d2af during the SDK update.
- [Screenshots and platform checks](design-system.md) include real Ubuntu X11 Tauri launches at 380×480 and 1024×700 with light and dark GTK themes. Chrome at 390×844 and 1440×900 verified production styles, simulated preferences, reduced motion, keyboard, pressed, checking, network error, retry, 404 and back, and 200% text. Verified dark pre-hydration CSS with JavaScript off. OS startup flash and mobile launch, resume and splash remain unverified for the reasons in 03. Stopped before 05.
- Phone-first follow-up. Updated apps/mobile for [Expo Go SDK 58](https://expo.dev/go), React Native 0.88.2 and mobile TypeScript 6.0.3. pnpm dev:mobile starts Expo Go over LAN. Verified SDK 58 manifests and HTTP 200 development bundles for Android and iOS. Physical display and native splash remain unverified.
- [Run 51264555641](https://github.com/learner-enthusiast/Matka/actions/runs/51264555641) failed all jobs at frozen install on 6b7d2af, pushed while the lockfile was updating. Refreshed pnpm-lock.yaml and declared the CSS import for TS6. Local frozen install, mobile compat, autolinking verification and pnpm check (37/37) passed.

## Database infrastructure (@matka/db)

- Added packages/db with connectDatabase (pg Pool, Drizzle, SELECT 1 probe, bounded retries, injectable sleep and pool factory for tests). Server startup loads root .env, validates DATABASE_URL with Zod, connects before HTTP listen and closes the pool during graceful shutdown. Root compose.yaml uses Postgres 17, restart unless-stopped, localhost 5432, named volume matka_postgres_data and pg_isready healthcheck. Scripts db:up, db:down and db:logs use profile local.
- pnpm install --no-frozen-lockfile (new @matka/db deps), pnpm install --frozen-lockfile, format:check, pnpm check (41/41 Turbo tasks) passed. docker compose --env-file .env --profile local config -q passed.
- pnpm db:up failed: 127.0.0.1:5432 already in use by another listener; matka-postgres-1 did not bind. pg_isready on 127.0.0.1:5432 reported accepting connections, but DATABASE_URL matka credentials failed integration probe, so PostgreSQL integration tests skipped. CI workspace job still passes without a database (unit and mocked tests only).
- Limitations: no Drizzle schema, migrations or drizzle-kit config yet; integration tests require a disposable Postgres matching .env; free port 5432 or adjust DATABASE_URL before db:up.
