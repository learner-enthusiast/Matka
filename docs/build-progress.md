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

## Database schemas and migrations (@matka/db)

- Implemented all 15 tables with Drizzle pg-core modules (`packages/db/src/schema/*`), relations, typed JSONB helpers, and initial migration `packages/db/drizzle/0000_lush_zombie.sql`. `connectDatabase` passes `{ schema }` to Drizzle; exports include `runMigrations`, `schema` namespace and `MatkaDatabase`.
- Added `drizzle.config.ts`, package scripts `db:generate` / `db:migrate` / `db:studio`, root delegates, and [docs/database-schema.md](database-schema.md) with ERD and identity glossary.
- Tests: `schema.test.ts`, `migrations.integration.test.ts` (disposable DB via `MATKA_TEST_DATABASE_URL` or admin `DATABASE_URL`), Vitest setup loads root `.env`. Verified on disposable Postgres 17 at `127.0.0.1:5433` (18/18 tests in @matka/db when `MATKA_TEST_DATABASE_URL` set). Default CI/workspace run skips integration when admin probe fails; unit tests always run.
- `pnpm db:up` still conflicts if `127.0.0.1:5432` is owned by another Postgres with different credentials. Use Matka Compose or set `MATKA_TEST_DATABASE_URL` for migration integration tests.
- `pnpm check` passed (41/41 Turbo tasks) after schema work. Migration integration: 18/18 @matka/db tests with `MATKA_TEST_DATABASE_URL` on disposable Postgres 17; default check skips integration when admin probe fails (9 skipped).

## Interactive terminal CLI

- Added a lazy-loaded Ink 8.0.0 interface with React 19.3.1, Node 24.10.0, TypeScript 5.9.3 and pnpm 10.20.0. Reviewed the [official Ink documentation](https://github.com/vadimdemedes/ink) and checked release peer and engine requirements. CLI dependency installation and the root `pnpm install --frozen-lockfile` succeeded.
- Direct and slash commands use the same registry. Status reports the local hostname and operating system. The editor retains up to 50 recognized, argument-free commands in process memory. It masks arguments and unrecognized input, and moves completed results to terminal scrollback as new commands run.
- Ran `pnpm dev:cli`, `pnpm dev:cli --help`, `pnpm dev:cli --version` and the executable at `apps/cli/dist/main.js`. In a live Linux terminal, exercised slash discovery, selection, Tab, Enter, history, cancelling a draft, clearing activity, Ctrl+C and /exit. Checked a 36-column NO_COLOR session. Compared terminal settings before and after exit. A separate Linux PTY check resized from 90 to 32 columns and confirmed restored terminal attributes after SIGINT (130) and SIGTERM (143).
- All 10 CLI tests passed, including original compiled-process tests, redirected I/O, registry validation and Ink keyboard tests. A deferred test handler exercised in-flight cancellation and late completion. Verified a Linux standalone binary with Bun 1.3.9 using `bun build --compile apps/cli/src/main.ts`, direct version output and an interactive status command from outside the workspace.
- Ran `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` and `pnpm check` successfully. Initial workspace formatting and lint runs encountered concurrent database edits and passed on rerun. The workspace test run skipped 12 PostgreSQL integration cases. macOS and Windows terminal behavior remains unverified.
- `pnpm check:desktop:native` and `pnpm --filter @matka/desktop compile` stop at Rust version checks. The installed rustc is 1.86.0 and the locked native dependencies require a newer compiler. The portable desktop build passed.
- Graphify 0.9.108 rejected `graphify update . --code-only`. Its code-only operation, `graphify update .`, regenerated the graph with 916 nodes and 1,281 edges. The installed extractor skipped SQL syntax because its optional SQL parser is absent.

## Authentication and device pairing

- Added Clerk sign-in to the web app, verified tRPC procedures, `/v1` pairing and device endpoints, the approval and Devices pages, and CLI `login`, `status` and `logout` in the shared registry. New package @matka/protocol. Added @clerk/nextjs 7.15.3, @clerk/ui 1.48.0 and @clerk/backend 3.41.0. The existing tables were sufficient, so there is no migration. Details are in [device authentication](device-authentication.md).
- **Automated, without Clerk's service.** Token verification runs Clerk's backend SDK against locally signed tokens. Pairing, races, ownership and the compiled CLI run against disposable PostgreSQL 17 databases with a fake identity verifier that only tests can inject. These suites are skipped when PostgreSQL is unreachable, as in the current CI workflow.
- **Live, against a Clerk development instance on 2026-12-25.** Headless Chromium signed in with a password and Clerk's emailed-code step, using a `+clerk_test` address. It approved and denied pairings, listed and revoked a machine, signed out, and was sent to `/devices` when given hostile return URLs. Direct `matka-cli login` and `/login` in a pseudo-terminal both paired and verified. Revoked access was rejected. Repeated against the production web build. The test user and database were deleted afterwards.
- The live run found two defects that the automated tests had missed. With Clerk's middleware, `next dev -H 127.0.0.1` proxied to itself and every page returned 500, so the dev server now uses `localhost`. The Devices page also requested data before Clerk had activated a new session, so it now waits, with a regression test.
- Unverified: GitHub and Google sign-in, sign-up, production Clerk keys, HTTPS deployment, `--open`, and CLI storage on macOS and Windows.

## Backend architecture refactor

- Split the server, services and tRPC packages into routes, middleware, controllers, services and models. Added @matka/core for application errors, Winston 3.19.0 behind @matka/logger, and Morgan 1.12.1 on the Node listener. Rules and examples are in [backend architecture](backend-architecture.md), and AGENTS.md makes them mandatory.
- Recorded 36 snapshots of statuses, headers and bodies before the refactor. They pass unmodified afterwards. The only addition to responses is the `X-Request-Id` header, which the snapshots leave out.
- Log lines now carry a timestamp, level and service. Tests that compared whole lines compare the parsed record instead. This is a change for anything that parses the server's stdout.
- SHA-256 checksums of the schema modules, migrations, journal, snapshots, connection, migration runner and Drizzle configuration are identical before and after. No migration was generated or run against the configured database.
- `pnpm install --frozen-lockfile --offline` and an uncached `pnpm check` passed (51/51 tasks, 203 tests, 121 of them in the server, with PostgreSQL 17 reachable). The compiled server was started against the local database, answered requests with one correlated record each, and exited with code 0 on SIGTERM. No built client bundle contains Winston or Morgan.
- Not repeated: the live Clerk walkthrough. `pnpm check:desktop:native` still needs a newer Rust compiler. The CI workflow has no PostgreSQL, so integration tests, including the contract snapshots, are skipped there.

## 05–09 · Agent hook capabilities

- 05: Added scripts/agent-probe, a development-only workspace with a neutral hook, sanitized fixtures and tests. It is not part of the shipped CLI. **Fixture tests:** 53, covering malformed, oversized, mismatched and missing-session input, a stdin that never closes, concurrent processes and two sessions in one directory. They test only our code.
- 06–09: **Live experiments** with the installed Claude Code 2.1.358 (37) and codex-cli 0.180.0 (32) on Linux, through their headless protocols, with a scripted local model and no account. They ran in disposable namespaces, or with a temporary home where the agents' own sandboxes were tested. Results and decisions are in [agent capabilities](agent-capabilities.md).
- Both agents give every session its own ID, also in a shared directory, and let a hook consume an exact control command without a model call. Hooks reached a local socket with sandboxing on, while Codex's sandbox blocked the model's shell.
- A waiting PermissionRequest hook leaves the prompt visible in Claude Code but holds it back in Codex. Exit code 2 denies in Codex only. Matka's hook must answer at once and stay neutral.
- UserPromptSubmit cannot prove that a person typed the text. A prompt scheduled by the model looked identical in Claude Code. The capability document has the resulting activation rules.
- Remote permission replies and idle wake-up stay disabled. Metadata monitoring needs neither.
- The final uncached `pnpm check` passed (55/55 tasks), as did `pnpm install --frozen-lockfile --offline`. `pnpm check:desktop:native` still needs a newer Rust compiler.
- The live run found a defect that the first fixtures would have hidden: the probe rejected every real payload because a Zod 4 schema treated an absent field as an error. Fixed, and the fixtures now come from captured payloads.
- Unverified: everything that exists only in the terminal interfaces, the block on sockets by Claude Code's sandbox (it could not start on this machine), macOS and Windows. The [terminal checklist](agent-capabilities.md#terminal-checklist) has the manual steps. No real agent settings were changed and nothing was installed. Stopped before 10.

## 10–16 · Local daemon and per-session tracking

- 10–12: Local schemas in @matka/protocol, new package @matka/adapters, and pure tracking rules in `@matka/core/tracking`. The database, server and authentication are unchanged.
- 13–14: `matka-cli daemon`, `matka-cli hook`, `sessions`, `track`, `untrack`, `events`, and the daemon in `status`. Interactive mode has a session picker in which nothing is preselected. `track --current` was left out: the only reliable source for the current session is the hook, and an ID in an agent's shell would let the model opt in.
- 15: `setup`, `uninstall` and `doctor`. **Not run against the real home directory**, only in disposable ones.
- 16, **automated without agents:** CLI tests in temporary homes, including the compiled CLI with a separate daemon and captured payloads of both agents. Two sessions shared a directory, and only the activated one was tracked. The interactive picker was also driven once in a real pseudo-terminal.
- 16, **live on Linux:** the same scenario with the real Claude Code 2.1.358 and codex-cli 0.180.0, headless, with a scripted model and no account. The default lab was repeated (33 experiments each, none failed), but not its slow and direct experiments. Codex skips the hooks that setup writes until a person reviews them, so its tracking scenario used the same commands as managed policy in the namespace.
- The live run also confirmed Claude Code's PostToolUseFailure and StopFailure, which were only documented before.
- The protocol tests found that a sequence check threw on malformed text instead of rejecting it. Fixed. The first full check failed because a test that starts ten processes hit Vitest's 5-second limit on a busy machine. It now starts some of them together and has a 20-second limit.
- Unverified: the agents' terminal interfaces, tracking after a real `/hooks` review in Codex, and macOS. Windows is not supported yet. The [manual steps](local-monitoring.md#by-hand) cover the first two. Stopped before 17.
- The final uncached `pnpm check` passed (59/59 tasks, 344 tests, with PostgreSQL reachable), as did `pnpm install --frozen-lockfile --offline`. `pnpm check:desktop:native` was not run. It still needs a newer Rust compiler.

## Part 01 · Authenticated HTTP ingestion and durable session logs

- Contract: strict, versioned schemas in `@matka/protocol` (`POST /v1/events`, `POST /v1/runs/end`). Each shared run has its own ID and a gapless sequence. Tool names are reduced to groups. Unsupported signals are explicit `capabilities` in @matka/adapters.
- Server: ingestion through route, controller, service and models, one transaction per batch, with ownership, duplicates, gaps, conflicts and revocation checked under locks. Revoking or pairing again ends a machine's runs. SHA-256 checksums of all schema modules and migrations are unchanged.
- CLI: `share` and `unshare`, a private SQLite outbox and one uploader in the daemon. Sharing is off until chosen for one tracked session. `status` and `doctor` show delivery. Details and limits are in [sharing sessions](event-ingestion.md).
- **Automated, simulated agents:** 18 server integration tests on PostgreSQL 17, and 5 tests with the compiled CLI, separate hook and daemon processes, SQLite, HTTP on localhost and PostgreSQL. They cover lost answers, an outage, a server restart, a killed daemon, `unshare`, logout, a change of account and revocation. Hook payloads were captured earlier, and the Clerk identity is a test double.
- **Live agents:** Claude Code 2.1.358 and codex-cli 0.180.0 on Linux, headless, each with two concurrent sessions in one directory that read, wrote and ran a test. Hooks seen by the lab, the local journal, the requests and the rows agreed: 17 rows for Claude Code, 19 for Codex, none for the session that was not shared. The model's answers and the Clerk identity were simulated. Codex ran the installed hooks as managed policy.
- Found on the way: the outbox accepted a session ID that the contract refuses, which would have stopped delivery for every run. The daemon never produces one, but the outbox now refuses it at the start. Requests on one local connection are now answered strictly in order, because sharing is the first asynchronous one.
- The uncached `pnpm check` passed (59/59 tasks, 422 tests with PostgreSQL reachable). One adapter test is skipped by design, because it applies to Claude Code only. `pnpm install --frozen-lockfile --offline` passed. `pnpm check:desktop:native` was not run. It still needs a newer Rust compiler.
- Unverified: a real Clerk sign-in followed by sharing, the agents' terminal interfaces, a real power failure, macOS and Windows. CI has no PostgreSQL, so the integration suites are skipped there. Nothing was set up in the real home directory. Stopped before Part 02.

## Part 02 · Dashboard, remote answers and verification

- Built: the signed-in dashboard with live updates, answers from the dashboard to Claude Code and Codex, and one connection per machine while something can be answered. It is off until chosen for one shared session. See [remote answers](remote-answers.md). The database schema is unchanged.
- **Automated, simulated agents:** 12,064 distinct scenarios passed in 12,241 attempts (seed 20261225), every family above its minimum. All 12 planted defects were noticed, and the load limits were met. The uncached `pnpm check` passed (61/61 tasks, 510 tests, one skipped by design).
- **Live agents:** 40 of 40 journeys with Claude Code 2.1.358 and codex-cli 0.180.0, three logical machines and two people signed in with Clerk. The model was a script, so **no model-backed session was run**. See [live evidence](testing/live-evidence.md).
- Eight defects were found and repaired, each with a test. The last three appeared only in the final runs: a race that turned remote answers off, a page that used up the server's request limit, and a question given up after a lost reply. See the [journal](testing/failure-journal.md).
- Not supported by the agents, and shown as such: answering Codex's own questions, and messages to an idle Claude Code session.
- Unverified: real models, the agents' terminal interfaces, screen readers, two physical computers, macOS and Windows. The security review was not independent. CI has no PostgreSQL, so integration tests are skipped there.
- The conditions of the [release gate](testing/results.md#release-gate) are met, except for one decision of the owner: whether a scripted model is enough. Stopped before mobile development.

## Part 03 · Phone app

- Prerequisite: the conditions of the [release gate](testing/results.md#release-gate) were met. The scripted model was taken as accepted, because the owner asked for this part after that question.
- Built: `apps/mobile` with sign-in, inbox, questions, sessions, session, devices and account. New package `packages/client` holds reading, the stream and the words, moved out of the dashboard, which now imports them. See the [README](../apps/mobile/README.md) and the [decisions](design/mobile-ux.md).
- Server: `MATKA_NATIVE_CLIENTS`, off by default, admits the app's sign-in tokens. "Last seen" now also counts shared events and questions, which it had not since Part 01. No table, migration or API contract changed.
- **Automated, simulated server and Clerk:** 46 tests of the app and 7 of the shared package.
- **Live, on an Android 15 emulator:** 25 of 25 journeys with Claude Code 2.1.358, codex-cli 0.180.0, three logical machines and two people signed in with Clerk on the phone. Real commands were approved and denied from the app. The model was a script. See [mobile evidence](testing/mobile-evidence.md).
- Repeated on the final code, because server and dashboard changed: `pnpm check` uncached (65/65 tasks, 568 tests), 40 of 40 dashboard journeys, load, 12 of 12 planted defects and the campaign with 12,064 distinct scenarios. See [results](testing/results.md).
- Five defects were found and repaired. See the [journal](testing/failure-journal.md#part-03-phone-app).
- The work was interrupted when the computer ran out of memory, and continued a day later. No source file was damaged.
- Unverified: a physical phone, a real network with HTTPS, iOS beyond its JavaScript, TalkBack and VoiceOver, real models. Known gap: answers from the phone are stored with `answered_via = web`. No notifications, as planned. Stopped after this part.

## 44A–45D · Connected agents (MCP)

- Built: `/mcp` with 17 tools in `packages/mcp`, a Clerk OAuth client for each connection, assignments, mailboxes, answers and escalation by agents, the page Connected agents, and `matka-cli messages`. It is off until `MATKA_MCP_URL` is set. See [connected agents](mcp/README.md).
- Database: migration `0001` adds five tables and two enums, approved by the owner. Nothing that existed was changed. It ran only on disposable databases.
- **Automated:** 12,070 distinct MCP scenarios and 12,064 of the core campaign, both without failure on the final source. `pnpm check` uncached (69/69 tasks, 633 tests), load, and 23 of 23 planted defects.
- **Live agents:** 28 of 28 journeys with Claude Code 2.1.358 and codex-cli 0.180.0 as callers and as sessions. The model was a script, and in this run the lab handed out the tokens. 40 of 40 dashboard journeys with real Clerk accounts.
- Five defects were found and repaired, each with a test. The worst was a deadlock that lost an agent's answer. See the [journal](testing/failure-journal.md#connected-agents-mcp).
- **Live sign-in:** 29 of 29 journeys with both agents signed in through the real Clerk development instance, after the owner added the 11 custom scopes. This includes a refused sign-in, and revoking one agent while the other goes on.
- Left out: `get_session_log`, because no transcripts are stored (24–26), and proof of which session is calling.
- Unverified: renewing a token after a day, Clerk's production instance, real models, the agents' terminal interfaces, two physical computers, macOS and Windows. The phone lab was not repeated after the app got a sentence for escalated requests.

## Extension · Audit and plan

- Read all extension documents and compared them with the code. The [audit](architecture/extension-audit.md) lists what is reused, twelve conflicts and their resolution. The master plan has E01–E23.
- Database: no migration is needed. Each use of an existing table was tried on a disposable PostgreSQL 17.
- Baseline, uncached: 69 of 69 tasks, 636 tests passed, 1 skipped by design. `format:check` fails for five new plan files of the owner. `check:desktop:native` fails, because `wry` needs Rust 1.92 and this machine has 1.86.
- Nothing of the extension was built in this step.

## E01–E04 · Managed runs

- Built: `matka-cli run`, `attach`, `stop`, `--detach`, `daemon status` and `daemon stop`, a private tmux for each run, and live activity in the interface, which now runs a daemon while it is open. See [managed runs](managed-runs.md). Agents started by hand work as before. No server, transport or PostgreSQL change. New on the machine: `~/.matka/runs.db`.
- **Automated, real tmux 3.4, a script as the agent:** 18 tests of runs, ownership and terminals, among them hostile arguments and folder names, starts at the same time, a lost terminal, and a foreign tmux server that must survive. They are skipped with a warning where tmux is missing, as in CI.
- **Live agents, real tmux:** Claude Code 2.1.358 and codex-cli 0.180.0, headless with a scripted model. The session of the run was tracked. One started by hand in the same folder, and one started by the managed agent, were not. Codex's interface opened. Claude Code's exits in the lab, because its first start needs a network. Evidence: `evidence-managed.json` of each agent.
- Repeated, since the hook and the opening of the outbox changed: `matkaTracksOnlyA` equals the recorded evidence for both agents, and the cloud lab stored 17 and 19 rows as before.
- Uncached: 69 of 69 tasks, 655 tests passed, 1 skipped by design. `pnpm check:cli:package` passed. `format:check` still fails for five plan files of the owner. The campaigns and dashboard journeys were not repeated.
- Four defects were found and repaired: the interface kept reading the terminal while an agent had it, a run could be missing from the list for a moment, sessions of killed runs stayed open, and an agent that failed at once was reported as started.
- E04 was completed afterwards, as the owner asked: `npm install` keeps a usable tmux and otherwise adds tmux 3.8a from the tmux project, checked against fixed SHA-256 values. Tested by installing the package without tmux, offline, and with it.
- Tested afterwards on request: typing in both real interfaces, `/clear`, `/resume`, and a real SSH connection that was killed (`slowInterface`). One defect: Codex does not report the end of a session at `/clear`, so the next one stayed untracked. Repaired, with tests.
- Unverified: macOS. Stopped after E04.

## E05–E08 · Terminal output

- Built: `matka-cli run --keep-output` and `matka-cli logs` with a cleaned copy on the machine, durable batches with two confirmations, Redis in Compose, `packages/queue`, `apps/worker`, a gateway without a socket, and reading, settings, deletion and expiry through tRPC. See [terminal output](terminal-output.md). Hooks, the HTTP upload and approvals work as before.
- Database: no migration. A batch and its receipt are one row in `transcript_entries`.
- **Not connected:** no machine can send output yet. `matka-cli logs <run> upload` says so. The real connection is E11–E13. Web and phone have no screen for it.
- **Automated, real Redis 7.4 and PostgreSQL 17:** 16 tests of the whole path, 9 of the queue and 6 of the worker's configuration. They include both lost confirmations, a worker killed after the commit and as a process, outages of both services, a full queue, forged and foreign batches, consent withdrawn on the way, and a machine's store that delivers everything over a connection that loses, delays and repeats messages. That connection is simulated.
- By hand on the disposable Redis: 20 of 20 waiting jobs survived `docker kill`, and a full Redis refused new batches and lost none.
- Eight guards were broken on purpose. The tests noticed seven at once, and the eighth after one was added.
- **Live agents:** Claude Code 2.1.358 and codex-cli 0.180.0, two runs each with a scripted model. The output of the chosen run was kept with its token hidden, the other was not, and the hooks of both arrived (`slowKeptOutput`). The cloud lab stored 17 and 19 rows as before.
- The families storage, api, state and delivery of the core campaign: 1,442 distinct scenarios, no failure. The full campaigns and the dashboard and phone journeys were not repeated.
- Uncached, with real tmux, Redis and PostgreSQL: 77 of 77 tasks, 725 tests passed, 1 skipped by design. Packaging passed offline and online. `format:check` still fails for five plan files of the owner. `check:desktop:native` was not repeated.
- Defects found and repaired, each with a test: without Redis at the start, a request waited without an end. A refused batch that was sent again took up space in the queue for a day.
- CI has no Redis or PostgreSQL, so those tests are skipped there. Unverified: macOS, several gateway processes, a power failure. Stopped after E08.

## E09–E13 · One connection for each machine

- Built: one outgoing WebSocket for as long as a paired daemon runs, with or without sessions, for events, terminal output, questions, answers and confirmations. The credential is checked before 101. Queues for submitting and delivering commands, and a relay that repeats what a machine has not confirmed. `matka-cli transport status`. See [the connection of a machine](device-connection.md).
- Database: no migration. The answer in `pending_inputs` is the command and its outbox entry in one row.
- The daemon makes no HTTP request any more. Pairing, `matka-cli messages`, people and connected agents still use HTTP. The old routes and the old socket contract stay for older machines. **A new daemon needs a new server.**
- Production now requires `REDIS_URL` and a worker. A development server without it stores everything itself.
- **Automated, real TLS with an own authority, PostgreSQL 17 and Redis 7.4:** 11 tests of the connection, 8 of commands and the whole path, 16 of the daemon's side against a scripted server. They cover fifteen kinds of refused requests, a wrong name and a foreign authority, 0 to several sessions on one connection, foreign machines, replaced connections, missing receipts, outages of Redis, a dead worker, a silent server and output that floods the connection.
- The families state, storage, api and delivery of the core campaign: 1,087 distinct scenarios, no failure.
- **Load, simulated machines, no TLS:** 1 to 1,000 at once on one computer. 1,000 connected in 1.4 s and all returned 1.6 s after a common break. Idle, they caused no database query. Numbers are in the document.
- **Live agents:** Claude Code 2.1.358 and codex-cli 0.180.0 with a scripted model. The cloud lab stored 17 and 19 rows as before, now over two connections, one before and one after an outage, and HTTP saw nothing but the pairing.
- Defects found and repaired, each with a test: the end of consent could overtake the reason why a question closed. After an outage, `matka-cli remote` failed until the next attempt instead of trying at once. An empty `REDIS_URL` ended the server with an unclear error.
- Behavior that changed: after an outage a question is offered on the dashboard only once the daemon has reconnected, up to 60 seconds later. The agent asks by itself meanwhile.

## Workers and machines at scale, and messages at any time (part of E15)

Asked for by the owner between E13 and E14.

- Built: `matka-cli remote <session> --prompts`, a message box on the page and in the phone app, and `send_prompt` for connected agents with its own scope `matka:prompts:send`. See [remote answers](remote-answers.md#messages-at-any-time). No migration: the place for a message is a row of `pending_inputs`.
- Nothing is typed into a terminal. Claude Code gets a message through its hook, and Codex through its shared local server.
- **Workers in containers:** 13 of 13 checks with `apps/worker/Dockerfile`, real Redis and PostgreSQL, among them killed workers, a killed Redis and a killed PostgreSQL.
- **Live agents:** new experiments of the agent lab, listed in [agent capabilities](agent-capabilities.md#messages-to-a-working-session).
- **Fleet:** 2 environments, 4 people, 20 machines and 200 sessions of the real agents with a scripted model, while workers, connections, the server, Redis and PostgreSQL were killed one after the other. 3,650 of 3,650 hooks and 40,000 of 40,000 printed lines were stored once. 497 of 497 texts reached exactly their session once. One request failed with a 500 at the moment PostgreSQL was killed, which is now a 503. From an answer to its receipt: median 393 ms, 95% within 20.2 s and 39 s at most, during outages on an overloaded laptop. A small run without outages: median 90 ms.
- Six defects were found and repaired. See the [journal](testing/failure-journal.md#one-connection-workers-and-messages-at-any-time).

## Real models, expiry and injection

Asked for by the owner between E13 and E14.

- **Real models:** `scripts/gate/lab/real.ts` runs the owner's own Claude Code (Sonnet) and Codex, signed in as they are, on three logical machines of two people, with PostgreSQL, Redis and two worker containers. Pairing goes through the real CLI. The first run had 12 sessions, two of each agent per folder: 79 checks passed and 2 failed. One failure was a mistake in the lab. The other was real: Codex chose the mailbox tool where it should have steered. After the repair, the MCP and expiry parts passed again, 15 of 15.
- Every agent followed a change of plan in the middle of its work, 12 of 12, and a message while it was idle, 12 of 12. All 377 hooks were stored exactly once. No session did the work of another one in the same folder.
- Real agents connected over MCP looked at a waiting command and approved it, steered another agent, could not read a foreign session, and lost access with an expired token or a revoked connection. Claude Code repeated to its person what Matka says about the revoked connection. Codex only says that it has no tools.
- **Expiry:** machines renew their access by themselves. See [when access runs out](device-authentication.md#when-access-runs-out). No migration: a machine may have two credentials for a moment.
- **SQL injection:** none was found. `injection.integration.test.ts` sends ten attacks through the dashboard's API, pairing, hooks, bearer tokens and MCP, reads every statement that PostgreSQL gets, and finds the attacks only among the values. Another test refuses new code that writes a value into a statement.
- **Afterwards, on 2026-12-26:** all 77 tasks of lint, types, tests and builds without a cache, the browser lab 40 of 40 with real Clerk accounts, Redis and two worker containers, and the campaigns: 925 core scenarios, and 488 for MCP, counted per run after the two expectations were corrected or in batches that they did not affect. `format:check` still names five of the owner's own files in `plan/`.
- Not tested: a real renewal by Clerk while a page is open for hours, and machines that are really separate computers.

## E14–E18 · Remote control, MCP and interfaces

- Built: pages and the phone app keep one WebSocket (`/v1/live`) and no longer an SSE stream. A single-use ticket opens it, so no token is ever in an address. It carries only IDs, whether machines are connected, and terminal output of the sessions that are being watched. PostgreSQL announces every change in its transaction with `NOTIFY`. After a break, everything is read again and output continues from its last position. See [how pages stay current](remote-answers.md#how-pages-stay-current).
- Terminal output on the page and the phone as cleaned text, with a pause and a filter. Machines say whether they are connected. Activity shows questions and answers, or the events of all machines or one. The terminal interface shows what arrives from the account and when the server last gave a sign.
- MCP has the scope `matka:logs:read` and the tool `get_session_log`. **Both new scopes (`matka:prompts:send`, `matka:logs:read`) must be added in Clerk, and existing connections do not have them.**
- **Typing into a terminal stays unsupported.** The needed proof, that the prompt is empty and nobody else types, cannot be given with tmux. Messages go through Claude Code's hooks and Codex's local server only. See [agent capabilities](agent-capabilities.md).
- No migration. Nothing was added to the desktop app, which is still only a welcome page.
- **Browser lab, real Clerk, Claude Code 2.1.358 and codex-cli 0.180.0 with a scripted model, Redis and two worker containers:** 43 of 43 journeys. The run before had three failures, all mistakes in the lab.
- **Agent lab:** passed for both agents, over two connections, one before and one after an outage.
- Afterwards a link to a machine's activity was found to open the wrong view, because the page read the browser's address before it had changed. The server reads it now.
- **Phone lab, Android 15 emulator, real Clerk accounts and agents:** 28 of 28 journeys in one run, three of them new: a message that no agent asked for, following a run's output, and the activity of a machine. Earlier runs had stopped the app when output was opened, and showed that it did not follow the output to its end. Both are repaired. The first repair of the second one was a guess and did not help. See [mobile evidence](testing/mobile-evidence.md).
- **A real nginx with TLS:** a daemon and a page connect through it, stay for 75 quiet seconds, and return after it was killed. See [running it](device-connection.md#running-it).
- Repeated for both agents after the last change to the outbox: the cloud lab, with 17 and 19 rows and none of the other session.
- Two rules of the owner were not followed until now: events and output that could not be delivered for 7 days were deleted. They now wait without a limit.
- Unverified: a physical phone, iOS, a screen reader, and a server on the internet. Stopped after E18.

## E19–E23 · Verification of the extension

Finished on 2026-12-28. The full report is in [managed sessions](verification/managed-sessions-extension.md).

- **E19, E20 passed.** Extension: **12,129 distinct scenarios passed** in 59 batches, with 12,177 attempts and 0 failures. Seed 20261231. The core and MCP campaigns passed on the same source, with 12,084 and 12,087 scenarios. 29 of 29 planted defects were noticed.
- **E21 passed on this computer.** 43 browser and 28 phone journeys, and the agent lab for both agents. The agents are real and the model is a script, except for the run with real models on 2026-12-26.
- **E22 passed.** 1 to 1,000 machines, a flooded queue with a killed worker, 15 quiet minutes, and the package. Months of uptime are not claimed.
- **E23 partial.** Everything that can be tried here passes. **Not ready for production:** a server on the internet, two physical computers, macOS, iOS and a physical phone were not tried, and nobody independent has reviewed the security.
- Attempts that failed on the way are in the [journal](testing/failure-journal.md). They led to four repairs of the product: a hook's event could be lost when the disk stood still, a command could be sent twice, a person's command gave up too early, and one MCP tool used another error code.
- No migration. Nothing was pushed, published or deployed.
- **Afterwards on 2026-12-28**, because the owner asked: the worker containers (13 of 13), nginx (7 of 7), the browser lab with Redis and two worker containers (43 of 43), and connected agents with the two new scopes and tokens of the real Clerk (31 of 31). One check of the containers was out of date and was corrected. Only labs and checks changed, not the product.

## Session resume

Asked for in `plan/Matka-Session-Resume-Extension.md`, built on 2026-12-28 on top of E01–E23.

- **Built:** `matka-cli resume claude|codex <session ID>`, in a managed run, in the background (`--detach`) or in the terminal itself (`--manual`). It uses the agents' own resume and nothing else. Resuming in the agent and then typing `/matka start` or `$matka start` leads to the same result. See [resume](managed-runs.md#resume).
- **A conversation keeps one run.** Before, each resumption made a new entry in the dashboard. Now its ID, start and numbering stay, and `tracking.resumed` marks the gap. This also holds after a restart of the daemon and without a connection. See [when it goes on](event-ingestion.md#when-it-goes-on).
- Entries of older versions are never merged or guessed. If there are several, a person chooses.
- What was asked, answered or sent before the end cannot reach what came after it. Remote answers, messages of other agents and terminal upload each need a new choice. The permission for messages is kept on the server and would have come back by itself. That was found while reviewing the change, and the marker now switches it off.
- **No migration**, neither in PostgreSQL nor in the local files. `runs.db` now keeps a run for 90 days if its session is known.
- **Not built:** importing the earlier conversation. Matka sends no prompts or answers, so this needs a decision of its own.
- **Real agents, scripted model (`slowResume`):** Claude Code 2.1.358 and codex-cli 0.180.0 passed: the agent's own command, by hand with a daemon in a terminal, in the background, and in a terminal.
- **Cloud lab:** both agents, with PostgreSQL. Two resumptions with a restart of the daemon between them stay one session, with 25 and 27 rows numbered without a gap, and none of the other session.
- **Browser lab, one journey and what it needs (4 of 4):** real Clerk accounts, the real dashboard and Claude Code.
- **MCP lab with a test identity instead of Clerk:** 30 of 30, one journey new: no message and no permission outlives a restart of the daemon. Two runs before failed after the restart of the server. The lab restarts it in the same process, which still counted the agent's 30 changes per minute. The lab now waits for that minute.
- **Tests:** 241 of the command line, 0 skipped with tmux, and 358 of the server with PostgreSQL and Redis. The agents in these are scripts. One older test of the server expected a receipt within 60 ms and failed once on a busy computer. It now checks only that nothing is sent after the report.
- No paid model was called. The large campaigns of E19 were not repeated. Only the families that this touches were run again: state and storage, runs, messages and delivery over MCP, with about 1,500 scenarios and 0 failures.
- Unverified: `matka-cli resume` on macOS.

## MA01–MA03 · Common contract for more agents

Asked for in `plan/Matka-Multi-Agent-06-Codex-Prompts.md`, prompt 1, built on 2026-12-28 on top of session resume. No new agent is supported yet.

- **MA01, what is installed:** Claude Code 2.1.358, codex-cli 0.180.0, Cursor CLI, two copies of Copilot CLI, Antigravity CLI and Gemini CLI. Grok Build is not. `lab/inventory.ts` asks each one in an empty home without network, and records what hooks send. See [other agents](agent-capabilities.md#other-agents) and the [record](../scripts/agent-probe/fixtures/capabilities.json).
- Copilot CLI and Gemini CLI ran real hooks for the start and the prompt. Cursor CLI and Antigravity CLI run none without a sign-in. No tool, end of a turn or resumption was seen in any of them.
- **MA02, one description per agent:** each adapter now says how its agent is found, started and resumed, where its hooks and skill belong, and how its hooks behave. The command line no longer asks "is it Codex" for these. Commands, texts and installed files stay the same for Claude Code and Codex.
- `sessionAgentSchema` names seven agents that the server can store and show. `agentKindSchema` still has the two that work. Remote answers are refused for the other five.
- **MA03, setup and hooks:** settings with one entry per hook, with another key or with a version can be merged, repeated and removed, as documented for the new agents. A program counts by its real file, not only by its name. Different versions of a new agent are left to the person. `MATKA_CLAUDE_PATH` and `MATKA_CODEX_PATH` choose one.
- **A hook that another agent runs is ignored.** Copilot, Cursor and Grok Build can read hooks written for Claude Code, and Copilot's payloads look the same. Without this, their sessions could have appeared as Claude Code's.
- Resume is unchanged: the same run, history and row. Nothing in the local files changed.
- **Migration `0002_more_agents.sql`:** five `ALTER TYPE "agent" ADD VALUE`. It changes no row, column or older value. A test applies it to a database with sessions and compares them. **It ran only on disposable databases, not on the owner's.** PostgreSQL cannot remove a value again, but an unused one does no harm, and older servers keep working. Apply it before a new agent is shared: database, server, pages and apps, then the command line.
- **Real agents, scripted model:** `slowResume` and `slowManagedRun` passed for both. Codex's `slowResume` failed once while the Claude Code lab ran next to it: a key press did not reach the hook review. It passed alone. Codex ignores keys while it starts, and the lab now presses again. Messages to a working agent had no recorded evidence until now, so `steerAfterTool` and `secondClientSteersRunningTurn` were recorded.
- **Cloud lab, both agents, with PostgreSQL:** two resumptions stay one session, with 25 and 27 rows as before, and none of the other session.
- **Tests:** 260 of the command line and 359 of the server, with PostgreSQL, Redis and tmux. Build, lint and types: 59 of 59 tasks. The agents in these are scripts.
- No paid model was called, nothing was installed, and no real settings were changed. The browser, phone and MCP labs and the large campaigns were not repeated.
- **Blocked for the next stages:** Grok Build has to be installed, and Cursor CLI and Antigravity CLI need a sign-in or a stand-in for their server. macOS and Windows are Unverified.

## MA04–MA16 · Five more agents

Prompts 2 to 5 of the same plan, built on 2026-12-28. The full report is in [more agents](verification/more-agents.md).

- **Partial, and usable on Linux:** Grok Build 2.0.25, Cursor CLI 2026.12.15, Antigravity CLI 1.6.4, Copilot CLI 1.0.114 and Gemini CLI 0.41.2. Matka finds, starts, resumes, tracks and shares them. Nothing can be answered or sent from elsewhere, because no safe way was found, and their output stays on the computer.
- **Antigravity CLI** was blocked until its owner completed the first page themselves. It has no hook for the end of a session, so the hook names the program that runs it, and the daemon looks whether that is gone.
- **Waiting for permission** is now shown for Cursor CLI (shell commands) and Antigravity CLI too, although neither has a hook for it. See [how](agent-capabilities.md#agents-that-do-not-say-that-they-ask). The new event `permission.answered` needs no migration, but the server must be updated before the command line.
- Grok Build was installed and signed in at the owner's request. Cursor CLI, Grok Build and Antigravity CLI ran with the owner's sign-in and real models, with a few tiny prompts. Copilot CLI and Gemini CLI ran with a scripted model and no account.
- Claude Code and Codex keep their commands, texts and remote control.
- **Tests and labs** are listed in the report, with what was not tried, such as macOS and Windows. All five went through a real server and database.
- **Migration `0002_more_agents.sql` has still not run on the owner's database.** The new agents can be shared only after that.
- A campaign of its own covers all seven agents, and thousands of real processes of Copilot CLI and Gemini CLI ran with a scripted model. What broke is in the [journal](testing/failure-journal.md#five-more-agents-used-like-a-person-would-2026-12-28).
- The large campaigns of E19 were not repeated. Nothing was committed, pushed, published or deployed.

## RA01–RA06 · Remote agents

Asked for in `plan/Matka-Remote-Agent-06-Codex-Prompts.md`, built on 2026-12-29 on top of session resume and the seven agents. The report is in [remote agents](verification/remote-agents.md).

- **Prompt 0, baseline:** all checks passed before the first change. Reused: the daemon's one connection, managed runs, one run for each conversation, and the path of an answer for commands. Missing were a consent for starting agents and a durable record of requests.
- **RA01 and RA02:** start, resume and stop for all seven agents, each with the real program. See [remote launch](remote-launch.md).
- **RA03:** `/compact` and `/review` of Codex. `/btw` stays in the terminal for every agent, because none offers a way to it from outside. See [native commands](native-commands.md).
- **RA04:** subagents of Claude Code, Codex and Copilot CLI, only as far as the agent names them. See [subagents](subagents.md).
- **Models and earlier sessions:** a model and an effort can be chosen for a start, and changed in a running session with `/model` and `/effort`, from what each agent offers on that machine. Earlier sessions are listed if the owner allows it. Both on the dashboard and the phone.
- **RA05:** dashboard, phone app and eight MCP tools with four new scopes that nobody has by default. The desktop app has no such pages.
- **Migration `0003_device_commands.sql`:** approved by the owner before it was written. One new table, nothing to fill in, nothing that can collide. **It ran only on disposable databases, not on the owner's.**
- tmux 3.8a was installed for the owner's user at their request. No dependency was added.
- **Models:** Grok Build, Cursor CLI and Antigravity CLI used the owner's sign-in with a few one-line prompts. The other four used a scripted model.
- **Open:** `matka-cli run codex` beside another Codex can still stay unidentified. Nothing was published or deployed.

## Deployment, releases and the home page

Asked for by the owner on 2027-01-02.

- `deploy/` holds the images, the Compose project and `deploy.sh` for a server. `.github/workflows/deploy.yml` runs it over Tailscale after the checks of a push to `main`. Its SSH key may run only that script. Backend and website are replaced without an interruption: see `deploy/README.md`.
- `.github/workflows/release.yml` runs after a deployment that works. A new version in `apps/cli/package.json` goes to npm as `matka-cli`, and a new one in `apps/mobile/app.json` becomes a GitHub release with a signed APK and a bundle for Google Play. https://matka.arnabsamanta.in/downloads lists both.
- The guides of the website are in `apps/web/content`. They end in `.markdown`, because `deploy.sh` skips commits that change only `.md` files.
- `matka-cli` 0.1.0 was published by hand and does not start: packages inside it named `zod`, and npm then left an empty folder. `cli-package.mjs --online` shows this, and was not run before. 0.1.1 fixes it.
- The published CLI pairs with the owner's server by default (`defaultServer` in `scripts/cli-package.mjs`). In the repository it is still this computer.
- The web app opens with a public home page, animated with GSAP 3.15.1. Log in and Sign up open Clerk's dialog. Without motion, everything is shown at once.
- **Answers for all agents (`matka-cli` 0.2.0):** Grok Build, Cursor CLI, Copilot CLI, Antigravity CLI and Gemini CLI can be approved, denied, sent messages and resumed from elsewhere when Matka hosts them over the Agent Client Protocol. Checked with all five programs in `scripts/agent-probe/lab/hosted.ts`, Gemini with a scripted model. Their own questions could not be answered from elsewhere until 0.3.0.
- **Questions of all agents (`matka-cli` 0.3.0):** every agent's own questions can be answered from elsewhere. Grok, Copilot and Antigravity ask their host. Cursor and Gemini have no such way, so Matka gives them a tool for it. Codex is followed in its shared local server while a turn runs. Checked with all six programs, Gemini and Codex with a scripted model.
