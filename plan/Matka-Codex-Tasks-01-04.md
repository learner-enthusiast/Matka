# Matka | Implement Tasks 01–04

Act as the senior TypeScript engineer working in my Matka repository. Implement the foundation, run it, test it, fix problems and document the result. A written implementation plan alone is insufficient.

Read the applicable AGENTS.md files and plan/Matka-Codex-Plan.md, including the shared engineering rules, transport decisions and all four foundation tasks. Look at docs/build-progress.md if present. The single-task prompt inside the plan is an example. For this run I authorize Tasks 01, 02, 03 and 04 in order. Continue through all four without waiting for routine confirmation between them. Stop before Task 05.

Use the attached plan's four-app scope unless my message explicitly requests the five-app variant described at the end of this prompt. The four-app foundation consists of a CLI, Tauri desktop client, Expo React Native mobile client and Node/Hono server. The five-app variant adds a minimal Next.js client and a typed health check. Follow only the selected scope. Keep the plan file unchanged.

## Working agreement

1. Inspect the working directory, Git status and existing changes, repository instructions, manifests, lockfiles, workspace graph, scripts, tests, CI and relevant docs. Identify installed runtimes, package managers, native toolchains, display access and available devices. Never dump environment variables or credentials.
2. Give a brief implementation outline and then start editing. If the workspace is empty, initialize it in place. If it already contains a scaffold, preserve compatible pieces, verify completed work and implement only missing pieces. Avoid nested repositories, destructive resets, unrelated refactors and wholesale template replacement.
3. Use the structure of [Piyush Garg's tRPC monorepo](https://github.com/piyushgarg-dev/trpc-monorepo) as an optional design reference. Write original code. Do not clone it over this project, run its setup scripts, copy its application code or inherit its environment files. Its absence must not block implementation.
4. Use current official docs to verify version-sensitive setup, especially pnpm workspaces, Turborepo, Tauri 2, Expo monorepos and CI prerequisites. Select mutually compatible stable versions. Respect an existing compatible lockfile. Avoid unrelated upgrades, forced peer resolutions and arbitrary dependency overrides. Record the versions actually used and relevant documentation links.
5. Run focused checks as each change lands. Diagnose failures, fix issues you introduce and rerun failed checks. Preserve existing tests. Do not hide failures by weakening checks, accepting empty suites, deleting assertions or blanket exclusions.
6. If a missing native SDK, display, device or network prevents one check, continue all independent work. Record the exact missing prerequisite and a reproducible command to verify later. Distinguish a failed check from one that could not run. Never mark a task fully verified when a required check is outstanding.
7. After each task update docs/build-progress.md with its number, behavior implemented, significant paths, commands run, results, remaining limitations and next task. Keep entries short. Do not edit or discard prior user notes.
8. Stay within the repository and temporary test directories. Install project dependencies with pnpm and Rust dependencies through Cargo. Do not change system packages, developer credentials, global Claude Code or Codex configuration, installed services or real user data. Do not commit, push, create a PR, publish, sign or deploy.

## Quality bar

- Use a private pnpm workspace, Turborepo, ESM and strict TypeScript. Use the @matka scope for internal packages. Set package exports explicitly and declare dependencies in the workspace that imports them. Avoid circular dependencies, imports into another workspace's internals and cross-app imports.
- Enable strict, noUncheckedIndexedAccess, exactOptionalPropertyTypes, noImplicitOverride, noImplicitReturns and noFallthroughCasesInSwitch. Keep Node, Vite, Expo and any framework-specific resolution and JSX settings compatible. Verify effective settings in each workspace, including frameworks that supply their own base config.
- Use unknown with narrowing at untrusted boundaries and Zod for external configuration. Prefer small cohesive modules, typed errors and clear public contracts. Avoid explicit any, unsafe assertions, non-null assertions used as shortcuts, broad lint suppressions and swallowed failures.
- Isolate filesystem, environment and process access at application boundaries. Keep business logic in TypeScript and the Tauri Rust host minimal. Keep the CLI compatible with a future Bun standalone build without requiring Bun for normal workspace checks.
- Do not pull server-only code, secrets or Node built-ins into browser, Tauri frontend or React Native runtime bundles. Use per-app configuration and sanitized examples. Never link the root .env into every package.
- Add only packages with a current consumer. Avoid empty future workspaces, empty exports, fake session data, fake API responses, “coming soon” commands and shared UI abstractions without demonstrated reuse.
- Keep automation deterministic. Use temporary files, isolated ports and test-owned processes. Close servers and watchers in teardown, including failure paths. Avoid network dependencies in unit tests. Keep generated output, credentials and local caches out of version control.

## Task 01 — Create the workspace and runnable clients

### 01A. Workspace and CLI

- Configure pnpm-workspace.yaml, the root private package manifest, turbo.json, .gitignore and .editorconfig. Pin pnpm using packageManager, declare a supported Node LTS version and use it consistently in CI and docs. Keep a single root pnpm-lock.yaml and the desktop application's Cargo.lock. Prevent nested JavaScript lockfiles.
- Create apps/cli with a real executable entry point and package bin named matka. Separate argument handling from process exit and console I/O so it is easy to test. Ensure the built executable works from an unrelated working directory.
- Support --help, --version and unknown commands. Help lists only implemented behavior. Read the version from package metadata and make sure the built artifact can still resolve it. Success exits 0. Unknown commands write a useful message to stderr and return a nonzero status. Test the actual compiled entry point as a child process.
- Verify the workspace graph, installation and CLI before proceeding. Keep the CLI usable without starting any other app.

### 01B. Tauri desktop

- Set up apps/desktop with Tauri 2, React, Vite, TypeScript and a minimal src-tauri Rust application. Use local production assets and matching development URL, scripts and output paths. Set the window title to Matka. Use a consistent development identifier if the final product ID is unavailable and document that assumption.
- Remove starter demos and unnecessary plugins. Use minimal capabilities. Do not expose shell execution, a filesystem bridge, a daemon, tray integration, notifications or remote content.
- Build an accessible welcome screen with the Matka name, a clear heading and a short sentence explaining that tracked sessions appear after pairing. Make it usable in a resized window, with readable contrast and no nonfunctional actions.
- Build the Vite frontend and type-check it. Verify the configured asset directory matches the generated files. Save native compilation and launch evidence separately.

### 01C. Expo mobile

- Set up apps/mobile as one Expo React Native TypeScript project for Android and iOS. Choose versions compatible with the selected Expo SDK. Use native components, safe-area handling and accessible text that accommodates larger font sizes.
- Keep Metro compatible with the pnpm workspace. Avoid global dependency hoisting or forcing every client to the same React version as a shortcut. Check for duplicate incompatible runtime dependencies.
- Match the desktop welcome screen's wording and purpose while respecting mobile layout. Avoid unnecessary navigation libraries, sign-in, permissions, native plugins and fake status indicators.
- Add app-local scripts and verify dependency compatibility, type checking and independent Android and iOS JavaScript and asset exports into distinct output directories. These checks must not require release credentials.

**Task 01 checkpoint** List the actual workspace packages. Verify a clean, reproducible install without deleting existing developer files. Run the CLI cases, frontend build and mobile exports. Record the results and continue to Task 02. Do not start implementing server features during Task 01.

## Task 02 — Make code quality enforceable

- Add reusable TypeScript and ESLint configuration where there are multiple consumers. Keep runtime-specific config local. Configure type-aware ESLint, Prettier and Vitest. Use an Expo-compatible native component test runner where needed. Keep its configuration isolated from Vitest.
- Add focused tests for CLI behavior, the desktop welcome screen and the mobile welcome screen. Assert meaningful visible content, accessible headings and the absence of false connection claims. Avoid snapshot-only tests. Do not require an emulator for portable component tests.
- Expose root scripts named format, format:check, lint, lint:fix, typecheck, test, build and check. Make pnpm check run formatting verification, linting, type checking, tests and portable builds. The check command must not rewrite files. Ensure tests exit without watch mode.
- Configure Turbo dependencies, inputs and outputs to reflect actual artifacts. Keep dev tasks persistent and uncached. Ensure a test using compiled CLI output builds it first. Confirm all intended workspaces participate. A missing script must not silently remove a client from validation.
- Keep native checks separate. Provide pnpm check:desktop:native for Rust formatting verification and Cargo checking against the correct desktop manifest and lockfile. Document the separate command for a full unsigned Tauri compilation. Exclude generated files, including Rust targets, Expo caches, dist and coverage, from source checks.
- Add or extend a concise AGENTS.md with dependency boundaries, root scripts, test requirements, the distinction between portable and native checks, and the instruction to leave real agent configuration untouched.

**Task 02 checkpoint** Run pnpm check twice. Confirm the root command catches an intentional temporary type error separately in desktop and mobile. Use a uniquely named test-only source file in a checked directory for each experiment, verify the expected diagnostic, and remove only that temporary file in a cleanup step. Never alter user code for this test. Rerun the clean checks. Run the Rust checks wherever supported and record what actually ran.

## Task 03 — Add the HTTP server and launch each app

- Create apps/server with Node and Hono. Separate app creation, configuration parsing and the listening entry point. Importing the app for tests must not bind a port or install process-wide signal handlers.
- Validate configuration with Zod. Document a sensible local host and port and fail clearly on invalid values without printing secrets. Allow the test harness to bind an ephemeral port. Keep the default development listener local.
- Expose GET /health with status 200, JSON content type and a small stable payload such as `{"status":"ok"}`. The route must work without a database, login, background worker, environment secrets or agent process. Log only safe metadata.
- Implement clean SIGINT and SIGTERM handling, including a bounded shutdown, duplicate-signal safety and meaningful failures for startup errors. Test the route in process and via a real local HTTP request. Test malformed configuration, a port conflict and graceful exit with no lingering listener.
- Add the server to portable checks. Wire up root commands pnpm dev:cli --help, pnpm dev:desktop, pnpm dev:mobile and pnpm dev:server. Forward arguments correctly. Desktop development must open a real Tauri window. Starting one client must not start the other clients or the server.
- Document per-platform prerequisites, ports, selecting an emulator or phone, restarting and stopping each process. Keep native development explicitly opt-in.

**Task 03 checkpoint** Start and stop the compiled server, request /health and confirm the response. With the server stopped, launch and restart the real desktop window and mobile app on an available emulator or device. Record OS, target and observed screen for each actual launch. If unavailable, report the build evidence and mark native launch unverified. Never present a Vite preview as a Tauri launch or a bundle export as a phone test.

## Task 04 — Establish CI and handoff documentation

Create or extend GitHub Actions for pull requests and pushes to the default branch. Use least-privilege permissions, matching tool versions, frozen pnpm installation, dependency caches keyed to appropriate lockfiles and reasonable job timeouts. Keep the following independent so an unrelated platform failure does not suppress results.

1. **Workspace** — run pnpm check with CLI tests, server tests, desktop component tests, mobile component tests and all portable builds. Verify the package selection.
2. **Desktop** — provision documented Tauri Linux dependencies and Rust tooling, build the frontend, check formatting, run Cargo checks and compile an unsigned desktop application. No signing or publishing.
3. **Mobile** — verify Expo dependency compatibility and export Android and iOS JavaScript and assets into separate directories. Report them as bundle exports. Do not require EAS credentials, store accounts or release builds.

Update README.md with prerequisites, installation from a clean checkout, exact development commands, expected output, checks, troubleshooting and a short workspace map. Keep AGENTS.md and docs/build-progress.md consistent. In docs/architecture/overview.md distinguish implemented features from planned features. Explain the future transport in a few lines.

- The daemon will upload ordinary events via batched HTTPS and submit permission requests immediately.
- Standard mode will share one on-demand outbound WebSocket per device while eligible requests are waiting. The proposed cooldown is 60 seconds after the final waiter resolves.
- PostgreSQL will retain answers for reconciliation. Dashboard clients will use snapshots and SSE. Background phones will receive push notifications.
- These are design notes only. Leave all transport implementation for later tasks.

**Task 04 checkpoint** Validate workflow syntax and job commands, preferably with actionlint where available. Execute the applicable job steps locally. Run a frozen install and final pnpm check, inspect the Git diff for unrelated changes, generated artifacts or secrets, and clean up only resources created during this run. Identify exactly which checks await hosted GitHub Actions or a physical device.

## Optional five-app variant

Apply this section only if my message explicitly requests the five-app variant. It adds the following work inside the same four checkpoints. Keep apps/server as the only HTTP service and retain Hono. The reference repository's Express server and apps/api naming are unnecessary here.

- **01** — also scaffold apps/web with Next.js App Router and strict TypeScript. Render the same accessible, unpaired welcome state. Keep it usable with the API offline. Avoid sign-in or dashboard features. No backend yet.
- **02** — include web tests, type checks and production build in portable checks. Use a small server-only packages/logger with tested metadata filtering when the server becomes its first real consumer in 03. Never send server secrets to client bundles.
- **03** — add packages/services with one health service and packages/trpc with a public, typed health query using that same service. Expose the tRPC handler under /trpc alongside GET /health. Provide a client-safe export for router types and typed client creation. Keep server imports type-only in the client. Add an on-demand web health check with an honest offline state, no API requirement during next build and no database dependency. Verify both endpoints return consistent data. Test a real typed client call and expose pnpm dev:web.
- **04** — include web validation in CI. Add an optional local PostgreSQL Compose service with a health check, local-only binding and documented test credentials supplied via local environment configuration. Validate the Compose definition. Keep all five apps runnable with Postgres stopped. Do not create schema, run migrations or initialize application data. Document that Tasks 17 and 18 will extend this work.

## Stop conditions and final report

Do not implement Task 05 or beyond. Exclude hook probes, agent skills, session tracking, daemon functionality, authentication, Drizzle migrations, real-time transports, transcript collection, real remote approvals, push, supervisor agents and production deployment. Keep the existing plan's later tasks intact.

End with a concise handoff containing the following.

1. The selected scope, what already existed and what you changed.
2. A table for 01–04 with status, evidence and unresolved issues. Distinguish passed, failed and unverified.
3. The final app and package layout, critical files and any significant engineering decisions or deviations.
4. Exact commands to install, launch and verify each app, with actual results and tool versions.
5. Outstanding native or hosted checks, why they could not run and the command that would verify each one.
6. Confirm you stopped before Task 05. Leave changes in the working tree for review.
