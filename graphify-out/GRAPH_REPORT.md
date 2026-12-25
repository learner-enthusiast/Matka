# Graph Report - Matka  (2026-12-25)

## Corpus Check
- 374 files · ~226,626 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 10 file(s) not represented in the graph (top: (none) 4, .css 3, .example 2)

## Summary
- 3178 nodes · 7055 edges · 149 communities (134 shown, 15 thin omitted)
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
- server.ts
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
- buildHarness
- uploader.test.ts
- adapters/tsconfig.build.json
- adapters/tsconfig.json
- bootstrap.ts
- ingestion.integration.test.ts
- Session.tsx
- Uploader
- RemoteAnswers
- cloud-lab.ts
- harness.ts
- intervention.model.ts
- ref_node_path
- machine.ts
- Editor
- intervention.service.ts
- ref_node_fs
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
- delivery.ts
- src/types.ts
- auth.test.ts
- web.ts
- panels.tsx
- execute
- bench.ts
- commands/registry.ts
- clerk.test.ts
- trpc.routes.ts
- world-client.ts

## God Nodes (most connected - your core abstractions)
1. `Bench` - 75 edges
2. `until()` - 47 edges
3. `Outbox` - 40 edges
4. `StorageError` - 39 edges
5. `RemoteAnswers` - 36 edges
6. `Claude` - 31 edges
7. `start()` - 31 edges
8. `sleep()` - 27 edges
9. `buildHarness()` - 26 edges
10. `SessionRegistry` - 26 edges

## Surprising Connections (you probably didn't know these)
- `at()` --indirect_call--> `label()`  [INFERRED]
  scripts/agent-probe/lab/hook.ts → packages/protocol/src/v1/device-auth.ts
- `run()` --indirect_call--> `direct()`  [INFERRED]
  apps/cli/test/sessions.test.tsx → scripts/agent-probe/lab/launch.ts
- `receive()` --indirect_call--> `deadline()`  [INFERRED]
  apps/cli/src/local/daemon.ts → apps/web/lib/api.ts
- `journalScenario()` --calls--> `Journal`  [EXTRACTED]
  scripts/gate/src/families/storage.ts → apps/cli/src/remote/journal.ts
- `outboxScenario()` --calls--> `Outbox`  [EXTRACTED]
  scripts/gate/src/families/storage.ts → apps/cli/src/sync/outbox.ts

## Import Cycles
- None detected.

## Communities (149 total, 15 thin omitted)

### Community 0 - "server/package.json"
Cohesion: 0.07
Nodes (55): approvalAudit, pendingInputs, devices, agentEnum, answerChannelEnum, approvalAuditActionEnum, auditActorTypeEnum, deliveryStatusEnum (+47 more)

### Community 1 - "ui/App.tsx"
Cohesion: 0.24
Nodes (16): availableCommands(), findCommand(), machineStatus(), parseLine(), Result, suggestions(), shouldLaunch(), App() (+8 more)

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

### Community 9 - "server.ts"
Cohesion: 0.05
Nodes (49): dependencies, @matka/core@workspace:*, @matka/protocol@workspace:*, @matka/services@workspace:*, @trpc/client@^11, @trpc/server@^11, devDependencies, @types/node@^24 (+41 more)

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
Cohesion: 0.06
Nodes (41): bin, matka, dependencies, ink@8.0.0, @matka/adapters@workspace:*, @matka/core@workspace:*, @matka/protocol@workspace:*, react@19.3.1 (+33 more)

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
Nodes (33): AccountPage(), CenteredPage(), NotConfigured(), pages, Activity(), ActivityPage(), metadata, ActivateDevice() (+25 more)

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
Nodes (19): agent, answered, command, fixtures, formats, frames, hook, mutation (+11 more)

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
Cohesion: 0.15
Nodes (47): Bench, socketListener(), activateOneOfTwo(), asyncRewakeIdle(), asyncRewakeRacesUserInput(), asyncRewakeTimeout(), Claude, collected (+39 more)

### Community 32 - "CLI TypeScript Config"
Cohesion: 0.25
Nodes (7): css, {
  cssToReactNativeRuntime,
}, { execFileSync }, { StyleSheet, cssInterop }, { Text, View }, react-native-css-interop@0.2.7, react-native-css-interop

### Community 33 - "device-auth.service.ts"
Cohesion: 0.22
Nodes (9): DeviceAuthService, outcome, toDeviceView(), createDeviceCode(), createDeviceToken(), createUserCode(), digestSecret(), digestUserCode() (+1 more)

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
Cohesion: 0.27
Nodes (16): AuthRuntime, createAuthController(), createDeviceController(), createIngestionController(), createInterventionController(), deviceAuth(), rateLimitDevice(), maxBodySize() (+8 more)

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
Nodes (37): isAlive(), Json, sleep(), activateOneOfTwo(), asyncStopHookDoesNotWake(), block, Client, field() (+29 more)

### Community 62 - "db/src/index.ts"
Cohesion: 0.11
Nodes (19): connectDatabase(), ConnectDatabaseConfig, DatabaseHandle, DatabaseLogEvent, DatabaseLogger, MatkaDatabase, poolOptions(), validateRetryConfig() (+11 more)

### Community 63 - "service.ts"
Cohesion: 0.18
Nodes (23): ApiFailure, openBrowser(), activationPage(), cancelled(), createAuthService(), finish(), undo(), guarded() (+15 more)

### Community 64 - "doctor.ts"
Cohesion: 0.13
Nodes (25): remoteLine(), age(), plural(), syncLine(), endpoint(), Endpoint, bad(), Check (+17 more)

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
Cohesion: 0.14
Nodes (12): access, Actor, actors, api, decide, ingest, listing, machine (+4 more)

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
Cohesion: 0.15
Nodes (23): device, enter(), press(), request, session, Activation(), attempt(), decide() (+15 more)

### Community 81 - "tracking/index.ts"
Cohesion: 0.15
Nodes (16): Entry, Verdict, Change, iso(), limits, Options, Run, RunEnd (+8 more)

### Community 82 - "lab/dashboard.ts"
Cohesion: 0.07
Nodes (26): actions(), approve(), args, ask(), Evidence, Journey, journeys, only (+18 more)

### Community 83 - "agent-probe/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 84 - "http-logging.test.ts"
Cohesion: 0.15
Nodes (16): AppOptions, createApp(), createHttpServer(), NodeHandler, withAccessLog(), nodeTrace(), REQUEST_ID_HEADER, requestId (+8 more)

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
Cohesion: 0.09
Nodes (48): connections, remote(), terms(), choose(), daemonClient(), detail(), eligible, exactly() (+40 more)

### Community 89 - "daemon.ts"
Cohesion: 0.09
Nodes (33): exchange(), answer(), bind(), clearStaleSocket(), Daemon, DaemonOptions, head, Hold (+25 more)

### Community 90 - "ref_vitest"
Cohesion: 0.12
Nodes (13): daemonProcess(), fixtures, hook(), isolated(), main, matka(), Payload, payload() (+5 more)

### Community 91 - "gate/src/main.ts"
Cohesion: 0.07
Nodes (29): fingerprint(), Batch, batch(), batchSize, build, children, chosen, goal (+21 more)

### Community 92 - "adapters/package.json"
Cohesion: 0.11
Nodes (22): dependencies, @matka/protocol@workspace:*, zod@^4, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports (+14 more)

### Community 93 - "store.ts"
Cohesion: 0.10
Nodes (19): Config, configSchema, credentialsSchema, origin, Store, assertPrivate(), checkPrivateDirectory(), ensurePrivateDirectory() (+11 more)

### Community 94 - "dashboard.test.tsx"
Cohesion: 0.09
Nodes (23): ask, fetched, machine, now, setup(), shell, summary, Listener (+15 more)

### Community 95 - "world.ts"
Cohesion: 0.07
Nodes (27): CodexOptions, configure(), events, hookToml(), installedHooks(), Transport, Json, ModelRequest (+19 more)

### Community 96 - "Outbox"
Cohesion: 0.16
Nodes (4): Outbox, open(), iso(), outboxScenario()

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

### Community 101 - "buildHarness"
Cohesion: 0.19
Nodes (11): buildHarness(), pair(), review(), start(), Agent, daemon(), fixtures, hook() (+3 more)

### Community 102 - "uploader.test.ts"
Cohesion: 0.10
Nodes (24): Api, ApiError, createApi(), call(), readBounded(), retryAfter(), Credentials, endReasons (+16 more)

### Community 103 - "adapters/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 104 - "adapters/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 105 - "bootstrap.ts"
Cohesion: 0.07
Nodes (33): createAuthRuntime(), attachShutdown(), defaultDeps, listen(), ServerRuntimeDeps, startServer(), createClerkVerifier(), AuthConfig (+25 more)

### Community 106 - "ingestion.integration.test.ts"
Cohesion: 0.24
Nodes (6): at(), bodies, Body, event(), newRun(), statuses

### Community 107 - "Session.tsx"
Cohesion: 0.14
Nodes (35): event(), start(), ActivityView(), useAnswered(), LiveStatus(), useResource(), final, Follow() (+27 more)

### Community 108 - "Uploader"
Cohesion: 0.18
Nodes (3): Sharing, Uploader, begin()

### Community 109 - "RemoteAnswers"
Cohesion: 0.17
Nodes (3): handler(), RemoteAnswers, journalPath()

### Community 110 - "cloud-lab.ts"
Cohesion: 0.18
Nodes (9): [agent, record], api, bridge, installed, Observed, probe, Report, requests (+1 more)

### Community 111 - "harness.ts"
Cohesion: 0.18
Nodes (16): question, at(), connect(), disposableDatabase(), fakeVerifier, machine(), pepper, postgresReady() (+8 more)

### Community 112 - "intervention.model.ts"
Cohesion: 0.07
Nodes (25): before(), Page, Position, position, AuditRow, cancellation, details, fate (+17 more)

### Community 113 - "ref_node_path"
Cohesion: 0.23
Nodes (12): labRoot, until(), matkaTracksOnlyA(), slowCloudSharesOnlyA(), bridge, cloudJourney(), connectOutside(), Session (+4 more)

### Community 114 - "machine.ts"
Cohesion: 0.11
Nodes (18): askInput(), bash(), { createDaemonClient, DaemonError }, FakeThreads, fakeThreads(), fixtures, { handleHook }, machine() (+10 more)

### Community 116 - "intervention.service.ts"
Cohesion: 0.19
Nodes (10): decisionOf(), InterventionService, metadataSchema, reasonOf(), requestOf(), stateOf(), Target, toAuditEntry() (+2 more)

### Community 117 - "ref_node_fs"
Cohesion: 0.06
Nodes (25): cleanups, principal, garbage, journalSteps, outboxSteps, start, Step, trackedRun (+17 more)

### Community 118 - "session.service.ts"
Cohesion: 0.18
Nodes (16): payloadSchema, SessionService, toBody(), toMachine(), toSummary(), toTimeline(), decode(), decodePosition() (+8 more)

### Community 119 - "ClaudeHost"
Cohesion: 0.18
Nodes (5): JsonProcess, ClaudeHost, ClaudeOptions, events, openClaude()

### Community 120 - "codex-thread.ts"
Cohesion: 0.12
Nodes (16): CodexThreads, codexThreads(), connected(), controlSocket(), ownSocket(), RefusedError, responseSchema, SendResult (+8 more)

### Community 122 - "stack.ts"
Cohesion: 0.20
Nodes (7): API, assertFree(), docker(), freePort(), repo, Stack, WEB

### Community 123 - "Journal"
Cohesion: 0.27
Nodes (4): Journal, transaction(), journalScenario(), uuid()

### Community 124 - "DevicePrincipal"
Cohesion: 0.22
Nodes (5): DeviceService, IngestionService, cancelWaiting(), DevicePrincipal, Signals

### Community 125 - "Intervention.tsx"
Cohesion: 0.12
Nodes (30): outcomes, what(), ControlProps, Controls(), Intervention(), Message(), Permission(), Question() (+22 more)

### Community 126 - "services/src/auth.ts"
Cohesion: 0.22
Nodes (6): AuthService, DeviceAuthConfig, HumanPrincipal, HumanVerifier, Principal, RateLimiter

### Community 127 - "Health.tsx"
Cohesion: 0.14
Nodes (7): root, client, Health(), Page(), trpcUrl, config, next

### Community 128 - "InterventionBook"
Cohesion: 0.16
Nodes (3): InterventionBook, approve, shell

### Community 129 - "tracking.test.ts"
Cohesion: 0.15
Nodes (9): end, observation(), prompt, resumed, send(), started, stop, tool (+1 more)

### Community 132 - "ingestion.service.ts"
Cohesion: 0.23
Nodes (9): Closed, conflict(), isSame(), NewRow, projected, Refusal, Refused, storedDetails() (+1 more)

### Community 133 - ".apply"
Cohesion: 0.29
Nodes (3): keyOf(), uuid(), world()

### Community 134 - "people.ts"
Cohesion: 0.36
Nodes (6): chromiumPath(), clerk(), createPerson(), deletePerson(), launchBrowser(), Person

### Community 135 - "gate/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, jsx, lib, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 136 - "signals.ts"
Cohesion: 0.29
Nodes (3): DeviceNotice, Listener, Topic

### Community 138 - "delivery.ts"
Cohesion: 0.16
Nodes (20): Client, connectSocket(), device(), ask(), run(), Harness, permission, until() (+12 more)

### Community 139 - "src/types.ts"
Cohesion: 0.17
Nodes (14): PollRequest, healthController, Input, createStreamController(), streamLimits, humanAuth(), JsonInput, Connection (+6 more)

### Community 140 - "auth.test.ts"
Cohesion: 0.15
Nodes (13): AuthDeps, cleanups, device, me, pending, Reply, revoked, Seen (+5 more)

### Community 141 - "web.ts"
Cohesion: 0.07
Nodes (34): fast-check, failing, failures, family, [name, seedText, countText, file], passed, [seed, count], started (+26 more)

### Community 142 - "panels.tsx"
Cohesion: 0.27
Nodes (8): Choice, Activity, activityText(), labels, theme, useCommandActivity(), submit(), ink

### Community 143 - "execute"
Cohesion: 0.27
Nodes (9): execute(), localContext(), args, start(), pairingPrinter(), run(), launch(), run() (+1 more)

### Community 144 - "bench.ts"
Cohesion: 0.29
Nodes (7): activatedSessions(), Behavior, Experiment, firstPayloads(), HookRecord, runLab(), sanitize()

### Community 145 - "commands/registry.ts"
Cohesion: 0.22
Nodes (7): AuthService, Pairing, Command, commands, Context, Mode, phases

### Community 147 - "clerk.test.ts"
Cohesion: 0.38
Nodes (6): encode(), instance, now(), other, token(), verifier

### Community 148 - "trpc.routes.ts"
Cohesion: 0.21
Nodes (14): createTrpcController(), classify(), errorHandler(), frameworkCodes, logUnexpected(), notFoundHandler(), responses, allowedOrigin() (+6 more)

### Community 150 - "world-client.ts"
Cohesion: 0.29
Nodes (5): idle(), AgentName, Json, sleep(), until()

## Knowledge Gaps
- **30 isolated node(s):** `./tsconfig.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `./tsconfig.json`, `../../tsconfig.base.json` (+25 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 1221 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **15 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `drizzle-orm` connect `server/package.json` to `device.model.ts`, `migrations.integration.test.ts`, `device-auth-request.model.ts`, `intervention.model.ts`, `db/package.json`, `db/src/index.ts`?**
  _High betweenness centrality (0.033) - this node is a cross-community bridge._
- **What connects `./tsconfig.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json` to the rest of the system?**
  _30 weakly-connected nodes found - possible missing edges._
- **Should `server/package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.0733162830349531 - nodes in this community are weakly interconnected._
- **Why does `react-native` connect `bootstrap.ts` to `CLI TypeScript Config`, `Welcome Package Manifest`, `cli/package.json`?**
  _High betweenness centrality (0.028) - this node is a cross-community bridge._
- **Should `CI Checks Workflow` be split into smaller, more focused modules?**
  _Cohesion score 0.05893719806763285 - nodes in this community are weakly interconnected._
- **Why does `next` connect `Health.tsx` to `Mobile Package Dev Dependencies`, `Session.tsx`, `ActivateDevice.tsx`, `AccountPage.tsx`, `Intervention.tsx`?**
  _High betweenness centrality (0.025) - this node is a cross-community bridge._
- **Should `Design Tokens and NativeWind Tests` be split into smaller, more focused modules?**
  _Cohesion score 0.0467687074829932 - nodes in this community are weakly interconnected._