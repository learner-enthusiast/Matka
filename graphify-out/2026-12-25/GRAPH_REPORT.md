# Graph Report - Matka  (2026-12-25)

## Corpus Check
- 374 files · ~223,390 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 10 file(s) not represented in the graph (top: (none) 4, .css 3, .example 2)

## Summary
- 3176 nodes · 7047 edges · 157 communities (141 shown, 16 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 308 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `d3e48dab`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- server/package.json
- ui/App.tsx
- migrations.integration.test.ts
- CI Checks Workflow
- Design Tokens and NativeWind Tests
- Mobile Package Dev Dependencies
- connection.ts
- compilerOptions
- Welcome Package Manifest
- tRPC Package Manifest
- Mobile Runtime Dependencies
- Web TypeScript Config
- Docker Compose Postgres
- Expo App Configuration
- Services Package Manifest
- server/package.json
- redaction.ts
- cli/package.json
- Design Tokens Package Manifest
- Mobile Package Scripts
- db/package.json
- AccountPage.tsx
- compilerOptions
- Web Layout and Error Pages
- bootstrap.ts
- protocol.ts
- app.ts
- CLI Build TypeScript Config
- Metro and NativeWind Setup
- Mobile TypeScript Config
- Bench
- CLI TypeScript Config
- device-auth.service.ts
- design-tokens/tsconfig.build.json
- Welcome TypeScript Config
- logger/tsconfig.build.json
- Server TypeScript Config
- Design Tokens TypeScript Config
- cli/tsconfig.json
- v1/device-auth.ts
- Services TypeScript Config
- routes/index.ts
- trpc/tsconfig.build.json
- welcome/tsconfig.build.json
- devDependencies
- Mobile Jest Configuration
- protocol/package.json
- Tauri Build Script
- db/tsconfig.build.json
- NativeWind Type Declarations
- db/tsconfig.json
- Health Service
- Matka Project Root
- health.service.ts
- matka
- lab/codex.ts
- db/src/index.ts
- service.ts
- doctor.ts
- device.model.ts
- core/package.json
- device-auth-request.model.ts
- v1/intervention.ts
- protocol/tsconfig.build.json
- app-error.ts
- protocol/tsconfig.json
- delivery.ts
- v1/dashboard.ts
- core/tsconfig.build.json
- gate/package.json
- core/tsconfig.json
- inspect.ts
- agent-probe/package.json
- launch.ts
- ActivateDevice.tsx
- tracking/index.ts
- lab/dashboard.ts
- agent-probe/tsconfig.build.json
- http-logging.test.ts
- agent-probe/tsconfig.json
- setup.ts
- v1/local.ts
- commands/sessions.ts
- daemon.ts
- ref_vitest
- gate/src/main.ts
- adapters/package.json
- store.ts
- dashboard.test.tsx
- world.ts
- Outbox
- ingestion.ts
- src/intervention.ts
- local.test.ts
- design-tokens/src/index.ts
- sharing.test.tsx
- uploader.test.ts
- adapters/tsconfig.build.json
- adapters/tsconfig.json
- bootstrap.ts
- local/hook.ts
- Session.tsx
- Uploader
- RemoteAnswers
- server.ts
- ref_node_crypto
- intervention.model.ts
- ref_node_path
- machine.ts
- web.ts
- intervention.service.ts
- load.ts
- session.service.ts
- ClaudeHost
- codex-thread.ts
- SessionRegistry
- stack.ts
- Journal
- DevicePrincipal
- Intervention.tsx
- services/src/auth.ts
- Health.tsx
- InterventionBook
- tracking.test.ts
- World
- DeviceSocket
- ingestion.service.ts
- .apply
- people.ts
- gate/tsconfig.json
- signals.ts
- global-error.tsx
- state.ts
- device-socket.test.ts
- auth.test.ts
- family.ts
- panels.tsx
- execute
- storage.ts
- commands/registry.ts
- load.ts
- clerk.test.ts
- server/src/middleware/error.middleware.ts
- src/client.ts
- until
- scripts
- scripts
- errors.test.ts
- trpc/src/middleware/error.middleware.ts
- batch
- openQuestion

## God Nodes (most connected - your core abstractions)
1. `Bench` - 75 edges
2. `until()` - 47 edges
3. `Outbox` - 40 edges
4. `StorageError` - 39 edges
5. `RemoteAnswers` - 36 edges
6. `Claude` - 31 edges
7. `start()` - 31 edges
8. `sleep()` - 27 edges
9. `SessionRegistry` - 26 edges
10. `Store` - 26 edges

## Surprising Connections (you probably didn't know these)
- `Wire` --calls--> `device()`  [EXTRACTED]
  scripts/gate/src/families/wire.ts → apps/server/test/helpers/device.ts
- `wire()` --calls--> `device()`  [EXTRACTED]
  scripts/gate/src/families/wire.ts → apps/server/test/helpers/device.ts
- `run()` --indirect_call--> `direct()`  [INFERRED]
  apps/cli/test/sessions.test.tsx → scripts/agent-probe/lab/launch.ts
- `at()` --indirect_call--> `label()`  [INFERRED]
  scripts/agent-probe/lab/hook.ts → packages/protocol/src/v1/device-auth.ts
- `Wire` --calls--> `until()`  [EXTRACTED]
  scripts/gate/src/families/wire.ts → apps/server/test/helpers/device.ts

## Import Cycles
- None detected.

## Communities (157 total, 16 thin omitted)

### Community 0 - "server/package.json"
Cohesion: 0.07
Nodes (55): approvalAudit, pendingInputs, devices, agentEnum, answerChannelEnum, approvalAuditActionEnum, auditActorTypeEnum, deliveryStatusEnum (+47 more)

### Community 1 - "ui/App.tsx"
Cohesion: 0.21
Nodes (14): availableCommands(), findCommand(), machineStatus(), parseLine(), suggestions(), App(), submit(), Editor (+6 more)

### Community 2 - "migrations.integration.test.ts"
Cohesion: 0.17
Nodes (13): dependencies, drizzle-orm@^0.44.0, pg@^8.16.0, migrationsFolder, runMigrations(), APPLICATION_TABLES, createDisposablePostgres(), databaseUrl() (+5 more)

### Community 3 - "CI Checks Workflow"
Cohesion: 0.06
Nodes (44): dependencies, @matka/design-tokens@workspace:*, @matka/welcome@workspace:*, react@19.3.1, react-dom@19.3.1, devDependencies, jsdom@^27, tailwindcss@^4.1.0 (+36 more)

### Community 4 - "Design Tokens and NativeWind Tests"
Cohesion: 0.05
Nodes (45): database, transport, devDependencies, eslint@^10.17.0, prettier@^3.7.0, turbo@2.11.17, @types/node@^24, typescript@~5.9.3 (+37 more)

### Community 5 - "Mobile Package Dev Dependencies"
Cohesion: 0.06
Nodes (48): dependencies, @clerk/nextjs@^7.15.3, @clerk/ui@^1.48.0, @matka/design-tokens@workspace:*, @matka/protocol@workspace:*, @matka/trpc@workspace:*, @matka/welcome@workspace:*, next@16.5.3 (+40 more)

### Community 6 - "connection.ts"
Cohesion: 0.06
Nodes (36): name, runs-on, steps, timeout-minutes, env, EXPO_NO_TELEMETRY, NEXT_TELEMETRY_DISABLED, jobs (+28 more)

### Community 7 - "compilerOptions"
Cohesion: 0.12
Nodes (15): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+7 more)

### Community 8 - "Welcome Package Manifest"
Cohesion: 0.10
Nodes (27): devDependencies, @babel/core@^7.28.0, babel-preset-expo@~58.0.32, jest@^30, jest-expo@~58.0.18, react-dom@19.3.0, @react-native/jest-preset@0.88.2, react-test-renderer@19.3.0 (+19 more)

### Community 9 - "tRPC Package Manifest"
Cohesion: 0.11
Nodes (22): dependencies, @matka/core@workspace:*, @matka/protocol@workspace:*, @matka/services@workspace:*, @trpc/server@^11, devDependencies, @types/node@^24, typescript@~5.9.3 (+14 more)

### Community 10 - "Mobile Runtime Dependencies"
Cohesion: 0.15
Nodes (12): backgroundColor, barStyle, barStyle, expo, androidNavigationBar, androidStatusBar, backgroundColor, name (+4 more)

### Community 12 - "Web TypeScript Config"
Cohesion: 0.10
Nodes (19): POSTGRES_DB, POSTGRES_PASSWORD, POSTGRES_USER, interval, retries, start_period, test, timeout (+11 more)

### Community 13 - "Docker Compose Postgres"
Cohesion: 0.12
Nodes (18): devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports, ./theme.css, @types/node, typescript (+10 more)

### Community 14 - "Expo App Configuration"
Cohesion: 0.13
Nodes (18): devDependencies, react@19.3.1, @types/react@^19.3.0, typescript@~5.9.3, exports, react, @types/react, typescript (+10 more)

### Community 15 - "Services Package Manifest"
Cohesion: 0.08
Nodes (36): bin, matka, dependencies, ink@8.0.0, @matka/adapters@workspace:*, @matka/core@workspace:*, @matka/protocol@workspace:*, react@19.3.1 (+28 more)

### Community 16 - "server/package.json"
Cohesion: 0.06
Nodes (45): dependencies, @clerk/backend@^3.41.0, hono@^4, @hono/node-server@^1.19.0, @matka/core@workspace:*, @matka/db@workspace:*, @matka/logger@workspace:*, @matka/protocol@workspace:* (+37 more)

### Community 17 - "redaction.ts"
Cohesion: 0.07
Nodes (36): dependencies, winston@^3.19.0, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports, @types/node (+28 more)

### Community 18 - "cli/package.json"
Cohesion: 0.12
Nodes (16): dependencies, @expo/dom-webview@~58.0.2, expo-splash-screen@~58.0.16, expo-system-ui@~58.0.7, @matka/design-tokens@workspace:*, react@19.3.0, react-native@0.88.2, react-native-reanimated@4.7.1 (+8 more)

### Community 19 - "Design Tokens Package Manifest"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 20 - "Mobile Package Scripts"
Cohesion: 0.09
Nodes (27): dependencies, @matka/core@workspace:*, @matka/db@workspace:*, @matka/protocol@workspace:*, zod@^4, devDependencies, @types/node@^24, typescript@~5.9.3 (+19 more)

### Community 21 - "db/package.json"
Cohesion: 0.07
Nodes (29): rootEnv, packageDir, rootEnv, devDependencies, drizzle-kit@^0.31.0, @types/node@^24, @types/pg@^8.15.0, typescript@~5.9.3 (+21 more)

### Community 22 - "AccountPage.tsx"
Cohesion: 0.11
Nodes (34): AccountPage(), CenteredPage(), NotConfigured(), pages, Activity(), ActivityPage(), metadata, ActivateDevice() (+26 more)

### Community 23 - "compilerOptions"
Cohesion: 0.22
Nodes (8): compilerOptions, jsx, outDir, rewriteRelativeImportExtensions, rootDir, extends, include, ../../tsconfig.base.json

### Community 24 - "Web Layout and Error Pages"
Cohesion: 0.15
Nodes (12): compilerOptions, exactOptionalPropertyTypes, module, noFallthroughCasesInSwitch, noImplicitOverride, noImplicitReturns, noUncheckedIndexedAccess, resolveJsonModule (+4 more)

### Community 25 - "bootstrap.ts"
Cohesion: 0.20
Nodes (8): App(), Welcome(), react-native-safe-area-context@~5.11.1, @testing-library/react-native@^13.3.0, { nativeTheme }, react-native, react-native-safe-area-context, @testing-library/react-native

### Community 26 - "protocol.ts"
Cohesion: 0.10
Nodes (18): agent, answered, command, fixtures, formats, frames, hook, mutation (+10 more)

### Community 27 - "app.ts"
Cohesion: 0.20
Nodes (10): scripts, android, build, compat, dev, ios, lint, lint:fix (+2 more)

### Community 28 - "CLI Build TypeScript Config"
Cohesion: 0.20
Nodes (9): compilerOptions, jsx, module, moduleResolution, types, extends, include, ../../tsconfig.base.json (+1 more)

### Community 29 - "Metro and NativeWind Setup"
Cohesion: 0.22
Nodes (8): compilerOptions, jsx, module, moduleResolution, types, extends, include, ../../tsconfig.base.json

### Community 30 - "Mobile TypeScript Config"
Cohesion: 0.29
Nodes (6): { getDefaultConfig }, { withNativeWind }, expo@58.1.5, nativewind@^4.2.1, expo, nativewind

### Community 31 - "Bench"
Cohesion: 0.16
Nodes (45): activatedSessions(), Bench, activateOneOfTwo(), asyncRewakeIdle(), asyncRewakeRacesUserInput(), asyncRewakeTimeout(), Claude, collected (+37 more)

### Community 32 - "CLI TypeScript Config"
Cohesion: 0.25
Nodes (7): css, {
  cssToReactNativeRuntime,
}, { execFileSync }, { StyleSheet, cssInterop }, { Text, View }, react-native-css-interop@0.2.7, react-native-css-interop

### Community 33 - "device-auth.service.ts"
Cohesion: 0.22
Nodes (9): DeviceAuthConfig, DeviceAuthService, outcome, createDeviceCode(), createDeviceToken(), createUserCode(), digestSecret(), digestUserCode() (+1 more)

### Community 34 - "design-tokens/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 35 - "Welcome TypeScript Config"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 36 - "logger/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 37 - "Server TypeScript Config"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 38 - "Design Tokens TypeScript Config"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 39 - "cli/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, allowImportingTsExtensions, jsx, noEmit, extends, include, ../../tsconfig.base.json

### Community 40 - "v1/device-auth.ts"
Cohesion: 0.05
Nodes (46): ApiErrorCode, apiErrorSchema, codePattern, decisionInputSchema, DecisionOutput, decisionOutputSchema, DEVICE_ACTIVATE_PATH, deviceCodeSchema (+38 more)

### Community 41 - "Services TypeScript Config"
Cohesion: 0.29
Nodes (6): compilerOptions, jsx, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 42 - "routes/index.ts"
Cohesion: 0.13
Nodes (36): AppOptions, AuthRuntime, createAuthController(), PollRequest, createDeviceController(), healthController, createIngestionController(), createInterventionController() (+28 more)

### Community 43 - "trpc/tsconfig.build.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 44 - "welcome/tsconfig.build.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 45 - "devDependencies"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 46 - "Mobile Jest Configuration"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 47 - "protocol/package.json"
Cohesion: 0.11
Nodes (20): dependencies, zod@^4, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports, @types/node (+12 more)

### Community 48 - "Tauri Build Script"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 49 - "db/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 50 - "NativeWind Type Declarations"
Cohesion: 0.67
Nodes (3): jest, preset, setupFilesAfterEnv

### Community 51 - "db/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 61 - "lab/codex.ts"
Cohesion: 0.14
Nodes (38): isAlive(), sleep(), socketListener(), activateOneOfTwo(), asyncStopHookDoesNotWake(), block, Client, field() (+30 more)

### Community 62 - "db/src/index.ts"
Cohesion: 0.11
Nodes (19): connectDatabase(), ConnectDatabaseConfig, DatabaseHandle, DatabaseLogEvent, DatabaseLogger, MatkaDatabase, poolOptions(), validateRetryConfig() (+11 more)

### Community 63 - "service.ts"
Cohesion: 0.21
Nodes (21): openBrowser(), activationPage(), cancelled(), createAuthService(), finish(), guarded(), login(), logout() (+13 more)

### Community 64 - "doctor.ts"
Cohesion: 0.14
Nodes (22): remoteLine(), endpoint(), Endpoint, bad(), Check, daemonLine(), diagnose(), good() (+14 more)

### Community 65 - "device.model.ts"
Cohesion: 0.11
Nodes (19): activeCredential(), findActiveCredential(), insertCredential(), isCredentialActive(), isCredentialUnrevoked(), revokeDeviceCredentials(), DeviceRow, findOwnedMachineId() (+11 more)

### Community 66 - "core/package.json"
Cohesion: 0.11
Nodes (21): dependencies, @matka/protocol@workspace:*, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports, ./tracking (+13 more)

### Community 67 - "device-auth-request.model.ts"
Cohesion: 0.14
Nodes (6): acceptPoll(), DeviceAuthRequestRow, insertAuthRequest(), seconds(), insertIntervention(), deviceAuthRequests

### Community 68 - "v1/intervention.ts"
Cohesion: 0.05
Nodes (36): AgentQuestion, agentQuestionSchema, CancelReason, cancelReasonSchema, DeviceFrame, deviceFrameSchema, INTERVENTION_VERSION, InterventionDecision (+28 more)

### Community 69 - "protocol/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 70 - "app-error.ts"
Cohesion: 0.47
Nodes (5): AppError, AppErrorOptions, toAppError(), ErrorCode, errorMessages

### Community 71 - "protocol/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 72 - "delivery.ts"
Cohesion: 0.10
Nodes (18): Client, device(), ask(), run(), Harness, permission, question, access (+10 more)

### Community 73 - "v1/dashboard.ts"
Cohesion: 0.05
Nodes (37): ACTIVITY_PATH, AuditEntry, auditEntrySchema, auditListInputSchema, auditPageSchema, cursor, DecideInput, decideInputSchema (+29 more)

### Community 74 - "core/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 75 - "gate/package.json"
Cohesion: 0.07
Nodes (37): axe-core, esbuild, playwright-core, devDependencies, axe-core@^4, @clerk/backend@^3.41.0, esbuild@^0.28.2, fast-check@^4 (+29 more)

### Community 76 - "core/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 77 - "inspect.ts"
Cohesion: 0.06
Nodes (44): agent(), hooks(), main, quote(), report, root, [target, wait = "0"], commands (+36 more)

### Community 78 - "agent-probe/package.json"
Cohesion: 0.10
Nodes (24): dependencies, zod@^4, devDependencies, @types/node@^24, @types/ws@^8.18.2, typescript@~5.9.3, vitest@^4.0.0, ws@^8.23.4 (+16 more)

### Community 79 - "launch.ts"
Cohesion: 0.10
Nodes (20): run(), binary, Command, direct(), events, failed, file, isolated() (+12 more)

### Community 80 - "ActivateDevice.tsx"
Cohesion: 0.14
Nodes (24): device, enter(), press(), request, session, Activation(), attempt(), decide() (+16 more)

### Community 81 - "tracking/index.ts"
Cohesion: 0.15
Nodes (16): Entry, Verdict, Change, iso(), limits, Options, Run, RunEnd (+8 more)

### Community 82 - "lab/dashboard.ts"
Cohesion: 0.08
Nodes (21): approve(), args, Evidence, Journey, journeys, only, pair(), press() (+13 more)

### Community 83 - "agent-probe/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 84 - "http-logging.test.ts"
Cohesion: 0.19
Nodes (12): createHttpServer(), NodeHandler, withAccessLog(), nodeTrace(), REQUEST_ID_HEADER, requestId, RequestTrace, startTrace() (+4 more)

### Community 85 - "agent-probe/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 86 - "setup.ts"
Cohesion: 0.09
Nodes (45): backupLine(), doctor(), nextSteps, runDaemon(), setup(), SetupOptions, uninstall(), defaultDirectory() (+37 more)

### Community 87 - "v1/local.ts"
Cohesion: 0.05
Nodes (37): AgentStatus, change, ControlAction, controlActionSchema, Destination, destinationSchema, envelope, HookName (+29 more)

### Community 88 - "commands/sessions.ts"
Cohesion: 0.11
Nodes (38): Result, connections, remote(), terms(), choose(), daemonClient(), detail(), eligible (+30 more)

### Community 89 - "daemon.ts"
Cohesion: 0.17
Nodes (20): exchange(), answer(), bind(), clearStaleSocket(), DaemonOptions, head, Hold, inode() (+12 more)

### Community 90 - "ref_vitest"
Cohesion: 0.08
Nodes (22): Body, ClientFailure, createDaemonClient(), DaemonClient, Options, daemon(), daemonProcess(), fixtures (+14 more)

### Community 91 - "gate/src/main.ts"
Cohesion: 0.08
Nodes (25): fingerprint(), Batch, batchSize, build, children, chosen, goal, idsFile (+17 more)

### Community 92 - "adapters/package.json"
Cohesion: 0.11
Nodes (22): dependencies, @matka/protocol@workspace:*, zod@^4, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports (+14 more)

### Community 93 - "store.ts"
Cohesion: 0.10
Nodes (20): Config, configSchema, credentialsSchema, origin, Store, assertPrivate(), checkPrivateDirectory(), StorageError (+12 more)

### Community 94 - "dashboard.test.tsx"
Cohesion: 0.11
Nodes (20): ask, fetched, machine, now, setup(), shell, summary, Listener (+12 more)

### Community 95 - "world.ts"
Cohesion: 0.07
Nodes (24): CodexOptions, configure(), events, hookToml(), Transport, untrustedHooksAreSkipped(), Json, ModelRequest (+16 more)

### Community 96 - "Outbox"
Cohesion: 0.17
Nodes (3): Outbox, open(), outboxScenario()

### Community 97 - "ingestion.ts"
Cohesion: 0.06
Nodes (30): EndRunRequest, endRunRequestSchema, EndRunResponse, endRunResponseSchema, follows(), INGEST_VERSION, ingestHttpStatus, IngestRequest (+22 more)

### Community 98 - "src/intervention.ts"
Cohesion: 0.07
Nodes (49): Adapter, blockPrompt(), Capabilities, common, createNormalizer(), HookRegistration, Ignored, Meaning (+41 more)

### Community 99 - "local.test.ts"
Cohesion: 0.20
Nodes (7): agentSessionIdSchema, localRequestSchema, localResponseSchema, localResults, sequenceSchema, sessionEventSchema, observe

### Community 100 - "design-tokens/src/index.ts"
Cohesion: 0.33
Nodes (7): colors, motion, nativeTheme, panelWidth, radii, typeSize, unit

### Community 101 - "sharing.test.tsx"
Cohesion: 0.20
Nodes (12): Daemon, server(), api(), delivered(), events(), observe(), opened, pair() (+4 more)

### Community 102 - "uploader.test.ts"
Cohesion: 0.10
Nodes (24): Api, ApiError, ApiFailure, createApi(), call(), readBounded(), retryAfter(), Credentials (+16 more)

### Community 103 - "adapters/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 104 - "adapters/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 105 - "bootstrap.ts"
Cohesion: 0.07
Nodes (28): createAuthRuntime(), attachShutdown(), defaultDeps, listen(), ServerRuntimeDeps, startServer(), createClerkVerifier(), AuthConfig (+20 more)

### Community 106 - "local/hook.ts"
Cohesion: 0.36
Nodes (8): describe(), handleHook(), HookOptions, HookOutput, problem(), readInput(), runHook(), withToolKey()

### Community 107 - "Session.tsx"
Cohesion: 0.10
Nodes (51): event(), start(), ActivityView(), outcomes, what(), useAnswered(), LiveStatus(), useResource() (+43 more)

### Community 108 - "Uploader"
Cohesion: 0.20
Nodes (3): Sharing, Uploader, begin()

### Community 110 - "server.ts"
Cohesion: 0.23
Nodes (11): HumanServices, TrpcContext, humanProcedure, publicProcedure, codeProcedure, deviceAuthRouter, deviceRouter, interventionRouter (+3 more)

### Community 111 - "ref_node_crypto"
Cohesion: 0.06
Nodes (41): at(), buildHarness(), pair(), review(), start(), connect(), disposableDatabase(), fakeVerifier (+33 more)

### Community 112 - "intervention.model.ts"
Cohesion: 0.07
Nodes (25): before(), Page, Position, position, AuditRow, cancellation, details, fate (+17 more)

### Community 113 - "ref_node_path"
Cohesion: 0.19
Nodes (15): labRoot, until(), matkaTracksOnlyA(), slowCloudSharesOnlyA(), bridge, cloudJourney(), connectOutside(), Session (+7 more)

### Community 114 - "machine.ts"
Cohesion: 0.09
Nodes (24): RemoteOptions, askInput(), bash(), { createDaemonClient, DaemonError }, FakeThreads, fakeThreads(), fixtures, { handleHook } (+16 more)

### Community 115 - "web.ts"
Cohesion: 0.14
Nodes (12): api, protocol, state, answer, bytes, layout, second, status (+4 more)

### Community 116 - "intervention.service.ts"
Cohesion: 0.20
Nodes (12): decisionOf(), InterventionService, metadataSchema, reasonOf(), requestOf(), stateOf(), Target, toAuditEntry() (+4 more)

### Community 117 - "load.ts"
Cohesion: 0.20
Nodes (10): docker(), startPostgres(), chosen, Defect, defects, only, results, root (+2 more)

### Community 118 - "session.service.ts"
Cohesion: 0.19
Nodes (15): payloadSchema, SessionService, toBody(), toSummary(), toTimeline(), decode(), decodePosition(), decodeSequence() (+7 more)

### Community 119 - "ClaudeHost"
Cohesion: 0.11
Nodes (13): Behavior, Experiment, firstPayloads(), HookRecord, Json, JsonProcess, runLab(), sanitize() (+5 more)

### Community 120 - "codex-thread.ts"
Cohesion: 0.15
Nodes (14): CodexThreads, codexThreads(), connected(), controlSocket(), ownSocket(), RefusedError, responseSchema, SendResult (+6 more)

### Community 122 - "stack.ts"
Cohesion: 0.25
Nodes (4): assertFree(), docker(), freePort(), Stack

### Community 123 - "Journal"
Cohesion: 0.22
Nodes (3): Journal, transaction(), journalScenario()

### Community 124 - "DevicePrincipal"
Cohesion: 0.23
Nodes (3): DeviceService, toDeviceView(), Signals

### Community 125 - "Intervention.tsx"
Cohesion: 0.26
Nodes (15): ControlProps, Controls(), Intervention(), Message(), Permission(), Question(), Questions(), TextArea() (+7 more)

### Community 126 - "services/src/auth.ts"
Cohesion: 0.18
Nodes (7): AuthService, HumanPrincipal, HumanVerifier, Principal, RateLimiter, DeviceNotice, Listener

### Community 127 - "Health.tsx"
Cohesion: 0.17
Nodes (5): root, client, Health(), Page(), trpcUrl

### Community 128 - "InterventionBook"
Cohesion: 0.16
Nodes (3): InterventionBook, approve, shell

### Community 129 - "tracking.test.ts"
Cohesion: 0.15
Nodes (9): end, observation(), prompt, resumed, send(), started, stop, tool (+1 more)

### Community 131 - "DeviceSocket"
Cohesion: 0.26
Nodes (3): COOLDOWN_MS, DeviceSocket, SocketDeps

### Community 132 - "ingestion.service.ts"
Cohesion: 0.19
Nodes (11): Closed, conflict(), IngestionService, isSame(), NewRow, projected, Refusal, Refused (+3 more)

### Community 133 - ".apply"
Cohesion: 0.29
Nodes (3): keyOf(), uuid(), world()

### Community 134 - "people.ts"
Cohesion: 0.36
Nodes (7): chromiumPath(), clerk(), createPerson(), deletePerson(), launchBrowser(), Person, WEB

### Community 135 - "gate/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, jsx, lib, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 138 - "state.ts"
Cohesion: 0.17
Nodes (17): connectSocket(), until(), events, ModelQuestion, ModelSession, people, requests, run() (+9 more)

### Community 139 - "device-socket.test.ts"
Cohesion: 0.18
Nodes (12): humanAuth(), attachDeviceSocket(), connect(), upgrade(), Connection, Services, socketLimits, bearerToken() (+4 more)

### Community 140 - "auth.test.ts"
Cohesion: 0.15
Nodes (13): AuthDeps, cleanups, device, me, pending, Reply, revoked, Seen (+5 more)

### Community 141 - "family.ts"
Cohesion: 0.17
Nodes (13): fast-check, failing, failures, family, [name, seedText, countText, file], passed, [seed, count], started (+5 more)

### Community 142 - "panels.tsx"
Cohesion: 0.19
Nodes (10): Command, Activity, ActivityLog(), activityText(), ChoiceList(), CommandMenu(), labels, theme (+2 more)

### Community 143 - "execute"
Cohesion: 0.24
Nodes (10): execute(), localContext(), args, start(), pairingPrinter(), run(), shouldLaunch(), launch() (+2 more)

### Community 144 - "storage.ts"
Cohesion: 0.17
Nodes (11): garbage, iso(), journalSteps, outboxSteps, Server, start, Step, storage (+3 more)

### Community 145 - "commands/registry.ts"
Cohesion: 0.27
Nodes (6): AuthService, Pairing, Choice, commands, Context, Mode

### Community 146 - "load.ts"
Cohesion: 0.18
Nodes (6): limits, out, report, root, seconds, times

### Community 147 - "clerk.test.ts"
Cohesion: 0.32
Nodes (7): undo(), encode(), instance, now(), other, token(), verifier

### Community 148 - "server/src/middleware/error.middleware.ts"
Cohesion: 0.36
Nodes (7): createApp(), classify(), errorHandler(), frameworkCodes, logUnexpected(), notFoundHandler(), responses

### Community 149 - "src/client.ts"
Cohesion: 0.25
Nodes (4): @trpc/client@^11, MatkaClient, AppRouter, @trpc/client

### Community 150 - "until"
Cohesion: 0.25
Nodes (7): actions(), idle(), runOf(), runs(), settled(), sleep(), until()

### Community 151 - "scripts"
Cohesion: 0.29
Nodes (7): scripts, build, dev, lint, lint:fix, test, typecheck

### Community 152 - "scripts"
Cohesion: 0.33
Nodes (6): scripts, build, lint, lint:fix, test, typecheck

### Community 154 - "trpc/src/middleware/error.middleware.ts"
Cohesion: 0.67
Nodes (3): codes, mapErrors, toTrpcError()

### Community 155 - "batch"
Cohesion: 0.50
Nodes (4): batch(), lane(), save(), seedOf()

### Community 156 - "openQuestion"
Cohesion: 0.67
Nodes (3): ask(), openQuestion(), questions()

## Knowledge Gaps
- **30 isolated node(s):** `./tsconfig.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `./tsconfig.json`, `../../tsconfig.base.json` (+25 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 1223 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **16 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `drizzle-orm` connect `server/package.json` to `device.model.ts`, `migrations.integration.test.ts`, `device-auth-request.model.ts`, `intervention.model.ts`, `db/package.json`, `db/src/index.ts`?**
  _High betweenness centrality (0.041) - this node is a cross-community bridge._
- **What connects `./tsconfig.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json` to the rest of the system?**
  _30 weakly-connected nodes found - possible missing edges._
- **Should `server/package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.0733162830349531 - nodes in this community are weakly interconnected._
- **Why does `next` connect `AccountPage.tsx` to `Mobile Package Dev Dependencies`, `Session.tsx`, `ActivateDevice.tsx`, `Intervention.tsx`, `Health.tsx`?**
  _High betweenness centrality (0.033) - this node is a cross-community bridge._
- **Should `CI Checks Workflow` be split into smaller, more focused modules?**
  _Cohesion score 0.05893719806763285 - nodes in this community are weakly interconnected._
- **Why does `Outbox` connect `Outbox` to `uploader.test.ts`, `Uploader`, `storage.ts`, `commands/sessions.ts`, `ref_vitest`, `store.ts`?**
  _High betweenness centrality (0.023) - this node is a cross-community bridge._
- **Should `Design Tokens and NativeWind Tests` be split into smaller, more focused modules?**
  _Cohesion score 0.0467687074829932 - nodes in this community are weakly interconnected._