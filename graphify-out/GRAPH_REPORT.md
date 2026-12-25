# Graph Report - Matka  (2026-12-25)

## Corpus Check
- 238 files · ~103,733 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 10 file(s) not represented in the graph (top: (none) 4, .css 3, .example 2)

## Summary
- 1730 nodes · 3383 edges · 87 communities (77 shown, 10 thin omitted)
- Extraction: 94% EXTRACTED · 6% INFERRED · 0% AMBIGUOUS · INFERRED: 199 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `96033571`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- server/package.json
- server/tsconfig.build.json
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
- events.ts
- manual.ts
- agent-probe/tsconfig.build.json
- hook.ts
- agent-probe/tsconfig.json
- pg

## God Nodes (most connected - your core abstractions)
1. `Bench` - 59 edges
2. `Claude` - 34 edges
3. `until()` - 30 edges
4. `start()` - 28 edges
5. `sleep()` - 26 edges
6. `scripts` - 21 edges
7. `drizzle-orm` - 20 edges
8. `finish()` - 20 edges
9. `hono` - 19 edges
10. `Store` - 17 edges

## Surprising Connections (you probably didn't know these)
- `at()` --indirect_call--> `label()`  [INFERRED]
  scripts/agent-probe/lab/hook.ts → packages/protocol/src/v1/device-auth.ts
- `undo()` --indirect_call--> `token()`  [INFERRED]
  apps/cli/src/auth/service.ts → apps/server/test/clerk.test.ts
- `submit()` --calls--> `activityText()`  [EXTRACTED]
  apps/cli/src/ui/use-command-activity.ts → apps/cli/src/ui/panels.tsx
- `createApp()` --indirect_call--> `notFoundHandler()`  [INFERRED]
  apps/server/src/app.ts → apps/server/src/middleware/error.middleware.ts
- `buildHarness()` --calls--> `createApp()`  [EXTRACTED]
  apps/server/test/helpers/harness.ts → apps/server/src/app.ts

## Import Cycles
- None detected.

## Communities (87 total, 10 thin omitted)

### Community 0 - "server/package.json"
Cohesion: 0.12
Nodes (28): approvalAudit, agentEnum, answerChannelEnum, approvalAuditActionEnum, auditActorTypeEnum, deliveryStatusEnum, inputKindEnum, notificationChannelEnum (+20 more)

### Community 1 - "server/tsconfig.build.json"
Cohesion: 0.09
Nodes (37): AuthService, Pairing, availableCommands(), Command, commands, Context, execute(), findCommand() (+29 more)

### Community 2 - "migrations.integration.test.ts"
Cohesion: 0.21
Nodes (10): migrationsFolder, runMigrations(), APPLICATION_TABLES, connectDisposable(), createDisposablePostgres(), databaseUrl(), DisposablePostgres, migrateDisposable() (+2 more)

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
Nodes (34): bin, matka, dependencies, ink@8.0.0, @matka/protocol@workspace:*, react@19.3.1, zod@^4, devDependencies (+26 more)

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
Cohesion: 0.15
Nodes (16): devDependencies, drizzle-kit@^0.31.0, @types/node@^24, @types/pg@^8.15.0, typescript@~5.9.3, vitest@^4.0.0, exports, ./testing (+8 more)

### Community 22 - "ref_matka_protocol"
Cohesion: 0.05
Nodes (56): root, code(), device, enter(), press(), request, session, AccountPage() (+48 more)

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
Cohesion: 0.07
Nodes (100): activatedSessions(), Behavior, Bench, Experiment, firstPayloads(), HookRecord, isAlive(), Json (+92 more)

### Community 32 - "CLI TypeScript Config"
Cohesion: 0.25
Nodes (7): css, {
  cssToReactNativeRuntime,
}, { execFileSync }, { StyleSheet, cssInterop }, { Text, View }, react-native-css-interop@0.2.7, react-native-css-interop

### Community 33 - "device-auth.service.ts"
Cohesion: 0.09
Nodes (17): AuthService, DeviceAuthConfig, DeviceAuthService, outcome, DeviceService, toDeviceView(), DevicePrincipal, HumanPrincipal (+9 more)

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
Nodes (40): ApiErrorCode, apiErrorSchema, codePattern, decisionInputSchema, DecisionOutput, decisionOutputSchema, DEVICE_ACTIVATE_PATH, deviceCodeSchema (+32 more)

### Community 41 - "Services TypeScript Config"
Cohesion: 0.29
Nodes (6): compilerOptions, jsx, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 42 - "routes/index.ts"
Cohesion: 0.06
Nodes (65): AppOptions, createApp(), AuthRuntime, createAuthRuntime(), attachShutdown(), defaultDeps, listen(), ServerRuntimeDeps (+57 more)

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
Nodes (23): pendingInputs, deviceCredentials, notificationDeliveries, notifications, pushTokens, notificationPreferences, userPreferences, approvalAuditRelations (+15 more)

### Community 62 - "db/src/index.ts"
Cohesion: 0.26
Nodes (10): connectDatabase(), ConnectDatabaseConfig, DatabaseHandle, DatabaseLogEvent, DatabaseLogger, MatkaDatabase, poolOptions(), validateRetryConfig() (+2 more)

### Community 63 - "service.ts"
Cohesion: 0.06
Nodes (49): Api, ApiError, ApiFailure, createApi(), call(), readBounded(), openBrowser(), activationPage() (+41 more)

### Community 64 - "ref_vitest"
Cohesion: 0.06
Nodes (36): baseEnv, encode(), instance, now(), other, token(), verifier, auth (+28 more)

### Community 65 - "device.model.ts"
Cohesion: 0.17
Nodes (14): activeCredential(), findActiveCredential(), insertCredential(), isCredentialUnrevoked(), revokeDeviceCredentials(), DeviceRow, findOwnedMachineId(), lockOwnedDevice() (+6 more)

### Community 66 - "core/package.json"
Cohesion: 0.13
Nodes (17): devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports, @types/node, typescript, vitest (+9 more)

### Community 67 - "device-auth-request.model.ts"
Cohesion: 0.15
Nodes (5): acceptPoll(), DeviceAuthRequestRow, insertAuthRequest(), seconds(), deviceAuthRequests

### Community 68 - "ref_node_path"
Cohesion: 0.24
Nodes (5): rootEnv, rootEnv, packageDir, rootEnv, rootEnv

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
Cohesion: 0.40
Nodes (5): devices, deviceAuthStatusEnum, users, schema, drizzle-orm

### Community 73 - "scripts"
Cohesion: 0.22
Nodes (9): scripts, build, db:generate, db:migrate, db:studio, lint, lint:fix, test (+1 more)

### Community 74 - "core/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 75 - "connection.test.ts"
Cohesion: 0.33
Nodes (3): createMockPool(), MockClient, MockPool

### Community 76 - "core/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 77 - "inspect.ts"
Cohesion: 0.15
Nodes (17): agents, reportable, schemaFor(), Expected, identity, inspect(), MAX_INPUT_BYTES, Rejection (+9 more)

### Community 78 - "agent-probe/package.json"
Cohesion: 0.11
Nodes (20): dependencies, zod@^4, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, @types/node, typescript (+12 more)

### Community 79 - "launch.ts"
Cohesion: 0.12
Nodes (15): binary, Command, direct(), events, failed, file, isolated(), node (+7 more)

### Community 80 - "ref_node_fs"
Cohesion: 0.16
Nodes (8): fixture(), fixtures, Payload, main, manual, neutral, stop(), projects

### Community 81 - "events.ts"
Cohesion: 0.15
Nodes (12): commands, Control, parseControl(), Agent, claude, codex, codexTurn, flag (+4 more)

### Community 82 - "manual.ts"
Cohesion: 0.28
Nodes (7): hooks(), main, quote(), report, root, [target, wait = "0"], eventNames()

### Community 83 - "agent-probe/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 84 - "hook.ts"
Cohesion: 0.29
Nodes (6): label(), at(), Behavior, file, [lab = "", label = ""], payload

### Community 85 - "agent-probe/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 86 - "pg"
Cohesion: 0.50
Nodes (4): dependencies, drizzle-orm@^0.44.0, pg@^8.16.0, pg

## Knowledge Gaps
- **27 isolated node(s):** `../../tsconfig.base.json`, `../../tsconfig.base.json`, `matka`, `../../tsconfig.base.json`, `expo/tsconfig.base` (+22 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 649 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **10 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@trpc/client` connect `tRPC Package Manifest` to `server.ts`?**
  _High betweenness centrality (0.033) - this node is a cross-community bridge._
- **Are the 4 inferred relationships involving `start()` (e.g. with `.hooks()` and `.close()`) actually correct?**
  _`start()` has 4 INFERRED edges - model-reasoned connections that need verification._
- **What connects `../../tsconfig.base.json`, `../../tsconfig.base.json`, `matka` to the rest of the system?**
  _27 weakly-connected nodes found - possible missing edges._
- **Should `server/package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.11942959001782531 - nodes in this community are weakly interconnected._
- **Why does `react-native` connect `bootstrap.ts` to `CLI TypeScript Config`, `Welcome Package Manifest`, `cli/package.json`?**
  _High betweenness centrality (0.032) - this node is a cross-community bridge._
- **Should `server/tsconfig.build.json` be split into smaller, more focused modules?**
  _Cohesion score 0.09285714285714286 - nodes in this community are weakly interconnected._
- **Why does `next` connect `ref_matka_protocol` to `Mobile Package Dev Dependencies`?**
  _High betweenness centrality (0.030) - this node is a cross-community bridge._