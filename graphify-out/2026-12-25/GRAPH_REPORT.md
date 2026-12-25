# Graph Report - Matka  (2026-12-25)

## Corpus Check
- 272 files · ~125,359 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 10 file(s) not represented in the graph (top: (none) 4, .css 3, .example 2)

## Summary
- 2082 nodes · 4256 edges · 105 communities (94 shown, 11 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 231 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `8ebf11b6`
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
- ref_matka_protocol
- compilerOptions
- Web Layout and Error Pages
- bootstrap.ts
- server.ts
- app.ts
- CLI Build TypeScript Config
- Metro and NativeWind Setup
- Mobile TypeScript Config
- claude.ts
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
- relations.ts
- db/src/index.ts
- service.ts
- ref_vitest
- device.model.ts
- core/package.json
- device-auth-request.model.ts
- ref_node_path
- protocol/tsconfig.build.json
- app-error.ts
- protocol/tsconfig.json
- schema/index.ts
- scripts
- core/tsconfig.build.json
- connection.test.ts
- core/tsconfig.json
- inspect.ts
- agent-probe/package.json
- launch.ts
- ref_node_fs
- SessionRegistry
- manual.ts
- agent-probe/tsconfig.build.json
- label
- agent-probe/tsconfig.json
- setup.ts
- v1/local.ts
- commands/sessions.ts
- daemon.ts
- setup.test.ts
- doctor.ts
- adapters/package.json
- store.ts
- auth.test.ts
- commands/local.ts
- panels.tsx
- commands/registry.ts
- execute
- local.test.ts
- design-tokens/src/index.ts
- contracts.test.ts
- auth/api.ts
- adapters/tsconfig.build.json
- adapters/tsconfig.json

## God Nodes (most connected - your core abstractions)
1. `Bench` - 65 edges
2. `Claude` - 35 edges
3. `until()` - 34 edges
4. `StorageError` - 31 edges
5. `start()` - 30 edges
6. `sleep()` - 26 edges
7. `SessionRegistry` - 22 edges
8. `scripts` - 21 edges
9. `finish()` - 20 edges
10. `drizzle-orm` - 20 edges

## Surprising Connections (you probably didn't know these)
- `run()` --indirect_call--> `direct()`  [INFERRED]
  apps/cli/test/sessions.test.tsx → scripts/agent-probe/lab/launch.ts
- `observation()` --indirect_call--> `now()`  [INFERRED]
  packages/core/test/tracking.test.ts → apps/server/test/clerk.test.ts
- `at()` --indirect_call--> `label()`  [INFERRED]
  scripts/agent-probe/lab/hook.ts → packages/protocol/src/v1/device-auth.ts
- `undo()` --indirect_call--> `token()`  [INFERRED]
  apps/cli/src/auth/service.ts → apps/server/test/clerk.test.ts
- `run()` --calls--> `execute()`  [EXTRACTED]
  apps/cli/test/setup.test.ts → apps/cli/src/commands/registry.ts

## Import Cycles
- None detected.

## Communities (105 total, 11 thin omitted)

### Community 0 - "server/package.json"
Cohesion: 0.11
Nodes (29): approvalAudit, agentEnum, answerChannelEnum, approvalAuditActionEnum, auditActorTypeEnum, deliveryStatusEnum, deviceAuthStatusEnum, inputKindEnum (+21 more)

### Community 1 - "ui/App.tsx"
Cohesion: 0.20
Nodes (16): availableCommands(), findCommand(), machineStatus(), parseLine(), suggestions(), App(), submit(), Editor (+8 more)

### Community 2 - "migrations.integration.test.ts"
Cohesion: 0.22
Nodes (10): migrationsFolder, runMigrations(), APPLICATION_TABLES, createDisposablePostgres(), databaseUrl(), DisposablePostgres, migrateDisposable(), postgresAdminUrl() (+2 more)

### Community 3 - "CI Checks Workflow"
Cohesion: 0.06
Nodes (44): dependencies, @matka/design-tokens@workspace:*, @matka/welcome@workspace:*, react@19.3.1, react-dom@19.3.1, devDependencies, jsdom@^27, tailwindcss@^4.1.0 (+36 more)

### Community 4 - "Design Tokens and NativeWind Tests"
Cohesion: 0.05
Nodes (44): database, transport, devDependencies, eslint@^10.17.0, prettier@^3.7.0, turbo@2.11.17, @types/node@^24, typescript@~5.9.3 (+36 more)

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
Cohesion: 0.08
Nodes (30): dependencies, @matka/core@workspace:*, @matka/protocol@workspace:*, @matka/services@workspace:*, @trpc/client@^11, @trpc/server@^11, devDependencies, @types/node@^24 (+22 more)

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
Cohesion: 0.07
Nodes (37): bin, matka, dependencies, ink@8.0.0, @matka/adapters@workspace:*, @matka/core@workspace:*, @matka/protocol@workspace:*, react@19.3.1 (+29 more)

### Community 16 - "server/package.json"
Cohesion: 0.06
Nodes (41): dependencies, @clerk/backend@^3.41.0, hono@^4, @hono/node-server@^1.19.0, @matka/core@workspace:*, @matka/db@workspace:*, @matka/logger@workspace:*, @matka/protocol@workspace:* (+33 more)

### Community 17 - "redaction.ts"
Cohesion: 0.07
Nodes (35): dependencies, winston@^3.19.0, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports, @types/node (+27 more)

### Community 18 - "cli/package.json"
Cohesion: 0.12
Nodes (16): dependencies, @expo/dom-webview@~58.0.2, expo-splash-screen@~58.0.16, expo-system-ui@~58.0.7, @matka/design-tokens@workspace:*, react@19.3.0, react-native@0.88.2, react-native-reanimated@4.7.1 (+8 more)

### Community 19 - "Design Tokens Package Manifest"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 20 - "Mobile Package Scripts"
Cohesion: 0.10
Nodes (25): dependencies, @matka/core@workspace:*, @matka/db@workspace:*, @matka/protocol@workspace:*, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0 (+17 more)

### Community 21 - "db/package.json"
Cohesion: 0.13
Nodes (19): dependencies, drizzle-orm@^0.44.0, pg@^8.16.0, devDependencies, drizzle-kit@^0.31.0, @types/node@^24, @types/pg@^8.15.0, typescript@~5.9.3 (+11 more)

### Community 22 - "ref_matka_protocol"
Cohesion: 0.05
Nodes (55): root, device, enter(), press(), request, session, AccountPage(), CenteredPage() (+47 more)

### Community 23 - "compilerOptions"
Cohesion: 0.22
Nodes (8): compilerOptions, jsx, outDir, rewriteRelativeImportExtensions, rootDir, extends, include, ../../tsconfig.base.json

### Community 24 - "Web Layout and Error Pages"
Cohesion: 0.15
Nodes (12): compilerOptions, exactOptionalPropertyTypes, module, noFallthroughCasesInSwitch, noImplicitOverride, noImplicitReturns, noUncheckedIndexedAccess, resolveJsonModule (+4 more)

### Community 25 - "bootstrap.ts"
Cohesion: 0.20
Nodes (8): App(), Welcome(), react-native-safe-area-context@~5.11.1, @testing-library/react-native@^13.3.0, { nativeTheme }, react-native, react-native-safe-area-context, @testing-library/react-native

### Community 26 - "server.ts"
Cohesion: 0.13
Nodes (15): MatkaClient, HumanServices, TrpcContext, humanProcedure, publicProcedure, codes, mapErrors, toTrpcError() (+7 more)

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

### Community 31 - "claude.ts"
Cohesion: 0.06
Nodes (105): activatedSessions(), Behavior, Bench, Experiment, firstPayloads(), HookRecord, isAlive(), Json (+97 more)

### Community 32 - "CLI TypeScript Config"
Cohesion: 0.25
Nodes (7): css, {
  cssToReactNativeRuntime,
}, { execFileSync }, { StyleSheet, cssInterop }, { Text, View }, react-native-css-interop@0.2.7, react-native-css-interop

### Community 33 - "device-auth.service.ts"
Cohesion: 0.05
Nodes (42): agent(), Adapter, blockPrompt(), common, createNormalizer(), HookRegistration, Ignored, Meaning (+34 more)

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
Cohesion: 0.06
Nodes (33): ApiErrorCode, apiErrorSchema, codePattern, decisionInputSchema, DecisionOutput, decisionOutputSchema, DEVICE_ACTIVATE_PATH, deviceCodeSchema (+25 more)

### Community 41 - "Services TypeScript Config"
Cohesion: 0.29
Nodes (6): compilerOptions, jsx, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 42 - "routes/index.ts"
Cohesion: 0.05
Nodes (70): AppOptions, createApp(), AuthRuntime, createAuthRuntime(), attachShutdown(), defaultDeps, listen(), ServerRuntimeDeps (+62 more)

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

### Community 61 - "relations.ts"
Cohesion: 0.10
Nodes (23): pendingInputs, deviceAuthRequests, notificationDeliveries, notifications, pushTokens, notificationPreferences, userPreferences, approvalAuditRelations (+15 more)

### Community 62 - "db/src/index.ts"
Cohesion: 0.22
Nodes (11): connectDatabase(), ConnectDatabaseConfig, DatabaseHandle, DatabaseLogEvent, MatkaDatabase, poolOptions(), validateRetryConfig(), models (+3 more)

### Community 63 - "service.ts"
Cohesion: 0.18
Nodes (23): openBrowser(), activationPage(), cancelled(), createAuthService(), finish(), undo(), guarded(), login() (+15 more)

### Community 64 - "ref_vitest"
Cohesion: 0.11
Nodes (19): at(), buildHarness(), pair(), review(), start(), connect(), disposableDatabase(), fakeVerifier (+11 more)

### Community 65 - "device.model.ts"
Cohesion: 0.17
Nodes (14): activeCredential(), findActiveCredential(), insertCredential(), isCredentialUnrevoked(), revokeDeviceCredentials(), findOwnedMachineId(), lockOwnedDevice(), markDeviceRevoked() (+6 more)

### Community 66 - "core/package.json"
Cohesion: 0.11
Nodes (21): dependencies, @matka/protocol@workspace:*, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports, ./tracking (+13 more)

### Community 67 - "device-auth-request.model.ts"
Cohesion: 0.16
Nodes (4): acceptPoll(), DeviceAuthRequestRow, insertAuthRequest(), seconds()

### Community 68 - "ref_node_path"
Cohesion: 0.28
Nodes (4): rootEnv, packageDir, rootEnv, rootEnv

### Community 69 - "protocol/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 70 - "app-error.ts"
Cohesion: 0.47
Nodes (5): AppError, AppErrorOptions, toAppError(), ErrorCode, errorMessages

### Community 71 - "protocol/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 72 - "schema/index.ts"
Cohesion: 0.47
Nodes (4): devices, users, schema, drizzle-orm

### Community 73 - "scripts"
Cohesion: 0.22
Nodes (9): scripts, build, db:generate, db:migrate, db:studio, lint, lint:fix, test (+1 more)

### Community 74 - "core/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 75 - "connection.test.ts"
Cohesion: 0.29
Nodes (4): DatabaseLogger, createMockPool(), MockClient, MockPool

### Community 76 - "core/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 77 - "inspect.ts"
Cohesion: 0.09
Nodes (29): commands, Control, parseControl(), Agent, agents, claude, codex, codexTurn (+21 more)

### Community 78 - "agent-probe/package.json"
Cohesion: 0.11
Nodes (20): dependencies, zod@^4, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, @types/node, typescript (+12 more)

### Community 79 - "launch.ts"
Cohesion: 0.12
Nodes (16): run(), binary, Command, direct(), events, failed, file, isolated() (+8 more)

### Community 80 - "ref_node_fs"
Cohesion: 0.11
Nodes (12): Behavior, file, [lab = "", label = ""], payload, fixture(), fixtures, Payload, main (+4 more)

### Community 81 - "SessionRegistry"
Cohesion: 0.07
Nodes (25): encode(), instance, now(), other, token(), verifier, Change, iso() (+17 more)

### Community 82 - "manual.ts"
Cohesion: 0.28
Nodes (7): hooks(), main, quote(), report, root, [target, wait = "0"], eventNames()

### Community 83 - "agent-probe/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 85 - "agent-probe/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 86 - "setup.ts"
Cohesion: 0.13
Nodes (33): StorageError, compareVersions(), configured(), detect(), findBinary(), hooksFor(), locations(), quote() (+25 more)

### Community 87 - "v1/local.ts"
Cohesion: 0.06
Nodes (34): AgentKind, agentKindSchema, AgentStatus, agentStatusSchema, change, ControlAction, controlActionSchema, envelope (+26 more)

### Community 88 - "commands/sessions.ts"
Cohesion: 0.12
Nodes (29): choose(), daemonClient(), detail(), eligible, exactly(), failures, insideAgent(), Kind (+21 more)

### Community 89 - "daemon.ts"
Cohesion: 0.12
Nodes (25): Body, ClientFailure, exchange(), Options, answer(), bind(), clearStaleSocket(), Daemon (+17 more)

### Community 90 - "setup.test.ts"
Cohesion: 0.13
Nodes (14): daemonProcess(), fixtures, hook(), isolated(), main, matka(), Payload, payload() (+6 more)

### Community 91 - "doctor.ts"
Cohesion: 0.14
Nodes (21): endpoint(), InstalledHook, bad(), Check, daemonLine(), diagnose(), good(), versionNote() (+13 more)

### Community 92 - "adapters/package.json"
Cohesion: 0.11
Nodes (22): dependencies, @matka/protocol@workspace:*, zod@^4, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports (+14 more)

### Community 93 - "store.ts"
Cohesion: 0.17
Nodes (10): Config, configSchema, Credentials, credentialsSchema, origin, Store, assertPrivate(), checkPrivateDirectory() (+2 more)

### Community 94 - "auth.test.ts"
Cohesion: 0.15
Nodes (13): AuthDeps, cleanups, device, me, pending, Reply, revoked, Seen (+5 more)

### Community 95 - "commands/local.ts"
Cohesion: 0.32
Nodes (11): backupLine(), doctor(), nextSteps, runDaemon(), setup(), SetupOptions, uninstall(), guarded() (+3 more)

### Community 96 - "panels.tsx"
Cohesion: 0.24
Nodes (9): Choice, Command, Activity, activityText(), labels, theme, useCommandActivity(), submit() (+1 more)

### Community 97 - "commands/registry.ts"
Cohesion: 0.23
Nodes (8): AuthService, Pairing, commands, Context, Mode, DaemonClient, SetupEnvironment, phases

### Community 98 - "execute"
Cohesion: 0.31
Nodes (8): execute(), localContext(), args, start(), pairingPrinter(), run(), shouldLaunch(), launch()

### Community 99 - "local.test.ts"
Cohesion: 0.20
Nodes (7): agentSessionIdSchema, localRequestSchema, localResponseSchema, localResults, sequenceSchema, sessionEventSchema, observe

### Community 100 - "design-tokens/src/index.ts"
Cohesion: 0.33
Nodes (7): colors, motion, nativeTheme, panelWidth, radii, typeSize, unit

### Community 101 - "contracts.test.ts"
Cohesion: 0.25
Nodes (7): formatUserCode(), isLoopbackHost(), normalizeUserCode(), parseTrustedOrigin(), pollResponseSchema, startRequestSchema, startResponseSchema

### Community 102 - "auth/api.ts"
Cohesion: 0.36
Nodes (6): Api, ApiError, ApiFailure, createApi(), call(), readBounded()

### Community 103 - "adapters/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 104 - "adapters/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

## Knowledge Gaps
- **29 isolated node(s):** `./tsconfig.json`, `../../tsconfig.base.json`, `./tsconfig.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json` (+24 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 776 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **11 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `ref_matka_protocol` to `Mobile Package Dev Dependencies`?**
  _High betweenness centrality (0.041) - this node is a cross-community bridge._
- **What connects `./tsconfig.json`, `../../tsconfig.base.json`, `./tsconfig.json` to the rest of the system?**
  _29 weakly-connected nodes found - possible missing edges._
- **Should `server/package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.11428571428571428 - nodes in this community are weakly interconnected._
- **Why does `react-native` connect `bootstrap.ts` to `CLI TypeScript Config`, `Welcome Package Manifest`, `cli/package.json`?**
  _High betweenness centrality (0.018) - this node is a cross-community bridge._
- **Should `CI Checks Workflow` be split into smaller, more focused modules?**
  _Cohesion score 0.05893719806763285 - nodes in this community are weakly interconnected._
- **Should `Design Tokens and NativeWind Tests` be split into smaller, more focused modules?**
  _Cohesion score 0.047872340425531915 - nodes in this community are weakly interconnected._
- **Should `Mobile Package Dev Dependencies` be split into smaller, more focused modules?**
  _Cohesion score 0.055272108843537414 - nodes in this community are weakly interconnected._