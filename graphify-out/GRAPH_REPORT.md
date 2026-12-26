# Graph Report - Matka-mcp  (2026-12-26)

## Corpus Check
- 475 files · ~302,012 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 12 file(s) not represented in the graph (top: (none) 5, .example 3, .css 3)

## Summary
- 4036 nodes · 9129 edges · 184 communities (168 shown, 16 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 342 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `9b30a66b`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- server/package.json
- commands/registry.ts
- src/tools.ts
- CI Checks Workflow
- scripts
- Mobile Package Dev Dependencies
- connection.ts
- compilerOptions
- Welcome Package Manifest
- server.ts
- expo
- Uploader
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
- ref_react
- v1/mcp.ts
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
- Muted
- device.model.ts
- core/package.json
- ref_matka_protocol
- v1/intervention.ts
- protocol/tsconfig.build.json
- app-error.ts
- protocol/tsconfig.json
- web.ts
- v1/dashboard.ts
- core/tsconfig.build.json
- gate/package.json
- core/tsconfig.json
- events.ts
- agent-probe/package.json
- sharing.test.tsx
- account.test.tsx
- SessionRegistry
- lab/dashboard.ts
- agent-probe/tsconfig.build.json
- Journal
- agent-probe/tsconfig.json
- setup.ts
- v1/local.ts
- commands/sessions.ts
- daemon.ts
- app.ts
- gate/src/main.ts
- adapters/package.json
- words.ts
- dashboard.test.tsx
- world.ts
- Outbox
- ingestion.ts
- ref_zod
- mcp-connection.service.ts
- design-tokens/src/index.ts
- mcp-connection.model.ts
- uploader.test.ts
- adapters/tsconfig.build.json
- adapters/tsconfig.json
- device-socket.test.ts
- DeviceSocket
- Session.tsx
- client/package.json
- RemoteAnswers
- launch.ts
- ref_vitest
- intervention.model.ts
- ref_node_path
- families/delivery.ts
- lab/mcp.ts
- intervention.service.ts
- families/protocol.ts
- session.service.ts
- ClaudeHost
- codex-thread.ts
- setup.test.ts
- scripts
- Question.tsx
- DevicePrincipal
- Intervention.tsx
- services/src/auth.ts
- Health.tsx
- ref_node_fs
- doctor.ts
- World
- mcp/protocol.ts
- ingestion.service.ts
- Store
- mobile.ts
- gate/tsconfig.json
- package.json
- layout.tsx
- @matka/client@workspace:*
- mcp-site.ts
- device.model.ts
- storage.ts
- Coordinator
- load.ts
- ref_react
- ref_vitest
- ConnectionPrincipal
- bootstrap.ts
- src/config.ts
- screens.test.tsx
- Phone
- ref_matka_protocol
- ref_node_path
- src/agents.ts
- src/reader.ts
- intervention.model.ts
- src/types.ts
- eslint.config.js
- client/src/index.ts
- src/intervention.ts
- outbox.ts
- reader.test.ts
- client/tsconfig.build.json
- mcp/tsconfig.build.json
- ref_matka_core
- client/tsconfig.json
- adapters/src/index.ts
- mcp/tsconfig.json
- families/api.ts
- words.test.ts
- ingestion-cli.integration.test.ts
- env.d.ts
- jest.setup.cjs
- engines
- mcp.routes.ts
- ingestion.integration.test.ts
- Activation
- Question.tsx
- local/hook.ts
- agents.test.tsx
- bench.ts
- adapters.test.ts

## God Nodes (most connected - your core abstractions)
1. `Bench` - 75 edges
2. `until()` - 47 edges
3. `Outbox` - 40 edges
4. `StorageError` - 39 edges
5. `RemoteAnswers` - 36 edges
6. `Muted()` - 34 edges
7. `buildHarness()` - 33 edges
8. `Claude` - 31 edges
9. `start()` - 31 edges
10. `hono` - 31 edges

## Surprising Connections (you probably didn't know these)
- `submit()` --indirect_call--> `entry()`  [INFERRED]
  apps/cli/src/ui/use-command-activity.ts → packages/client/test/agents.test.ts
- `Wire` --calls--> `device()`  [EXTRACTED]
  scripts/gate/src/families/wire.ts → apps/server/test/helpers/device.ts
- `run()` --indirect_call--> `direct()`  [INFERRED]
  apps/cli/test/sessions.test.tsx → scripts/agent-probe/lab/launch.ts
- `openDelivery()` --calls--> `buildHarness()`  [EXTRACTED]
  scripts/gate/src/families/delivery.ts → apps/server/test/helpers/harness.ts
- `world()` --calls--> `buildHarness()`  [EXTRACTED]
  scripts/gate/src/families/mcp/world.ts → apps/server/test/helpers/harness.ts

## Import Cycles
- None detected.

## Communities (184 total, 16 thin omitted)

### Community 0 - "server/package.json"
Cohesion: 0.07
Nodes (61): approvalAudit, pendingInputs, deviceAuthRequests, deviceCredentials, devices, agentEnum, answerChannelEnum, approvalAuditActionEnum (+53 more)

### Community 1 - "commands/registry.ts"
Cohesion: 0.09
Nodes (37): Pairing, availableCommands(), Choice, Command, commands, execute(), findCommand(), localContext() (+29 more)

### Community 2 - "src/tools.ts"
Cohesion: 0.05
Nodes (47): RFC-6750, RFC-9728, dependencies, @matka/core@workspace:*, @matka/protocol@workspace:*, @matka/services@workspace:*, @modelcontextprotocol/server@2.6.0, zod@^4 (+39 more)

### Community 3 - "CI Checks Workflow"
Cohesion: 0.06
Nodes (44): dependencies, @matka/design-tokens@workspace:*, @matka/welcome@workspace:*, react@19.3.1, react-dom@19.3.1, devDependencies, jsdom@^27, tailwindcss@^4.1.0 (+36 more)

### Community 4 - "scripts"
Cohesion: 0.09
Nodes (23): scripts, build, check, check:desktop:native, db:down, db:generate, db:logs, db:migrate (+15 more)

### Community 5 - "Mobile Package Dev Dependencies"
Cohesion: 0.05
Nodes (50): dependencies, @clerk/nextjs@^7.15.3, @clerk/ui@^1.48.0, @matka/client@workspace:*, @matka/design-tokens@workspace:*, @matka/protocol@workspace:*, @matka/trpc@workspace:*, @matka/welcome@workspace:* (+42 more)

### Community 6 - "connection.ts"
Cohesion: 0.06
Nodes (36): name, runs-on, steps, timeout-minutes, env, EXPO_NO_TELEMETRY, NEXT_TELEMETRY_DISABLED, jobs (+28 more)

### Community 7 - "compilerOptions"
Cohesion: 0.12
Nodes (15): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+7 more)

### Community 8 - "Welcome Package Manifest"
Cohesion: 0.09
Nodes (30): devDependencies, @babel/core@^7.28.0, @babel/plugin-transform-react-jsx@^7.28.0, babel-preset-expo@~58.0.32, jest@^30, jest-expo@~58.0.18, react-dom@19.3.0, @react-native/jest-preset@0.88.2 (+22 more)

### Community 9 - "server.ts"
Cohesion: 0.05
Nodes (51): dependencies, @matka/core@workspace:*, @matka/protocol@workspace:*, @matka/services@workspace:*, @trpc/client@^11, @trpc/server@^11, devDependencies, @types/node@^24 (+43 more)

### Community 10 - "expo"
Cohesion: 0.11
Nodes (17): allowBackup, blockedPermissions, package, expo, android, backgroundColor, ios, name (+9 more)

### Community 11 - "Uploader"
Cohesion: 0.15
Nodes (9): Credentials, Job, Sharing, SharingOptions, accountKey(), Problem, Uploader, UploaderDeps (+1 more)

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
Nodes (40): bin, matka, dependencies, ink@8.0.0, @matka/adapters@workspace:*, @matka/core@workspace:*, @matka/protocol@workspace:*, react@19.3.1 (+32 more)

### Community 16 - "server/package.json"
Cohesion: 0.05
Nodes (48): dependencies, @clerk/backend@^3.41.0, hono@^4, @hono/node-server@^1.19.0, @matka/core@workspace:*, @matka/db@workspace:*, @matka/logger@workspace:*, @matka/mcp@workspace:* (+40 more)

### Community 17 - "redaction.ts"
Cohesion: 0.07
Nodes (36): dependencies, winston@^3.19.0, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports, @types/node (+28 more)

### Community 18 - "cli/package.json"
Cohesion: 0.07
Nodes (28): dependencies, @clerk/expo@^4.18.11, expo-constants@~58.0.16, @expo/dom-webview@~58.0.2, expo-linking@~58.0.18, expo-router@~58.1.2, expo-secure-store@~58.0.4, expo-splash-screen@~58.0.16 (+20 more)

### Community 19 - "Design Tokens Package Manifest"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 20 - "Mobile Package Scripts"
Cohesion: 0.09
Nodes (27): dependencies, @matka/core@workspace:*, @matka/db@workspace:*, @matka/protocol@workspace:*, zod@^4, devDependencies, @types/node@^24, typescript@~5.9.3 (+19 more)

### Community 21 - "db/package.json"
Cohesion: 0.08
Nodes (27): dependencies, drizzle-orm@^0.44.0, devDependencies, drizzle-kit@^0.31.0, @types/node@^24, @types/pg@^8.15.0, typescript@~5.9.3, vitest@^4.0.0 (+19 more)

### Community 22 - "AccountPage.tsx"
Cohesion: 0.12
Nodes (33): AccountPage(), CenteredPage(), NotConfigured(), pages, Activity(), ActivityPage(), metadata, Agents() (+25 more)

### Community 23 - "compilerOptions"
Cohesion: 0.22
Nodes (8): compilerOptions, jsx, outDir, rewriteRelativeImportExtensions, rootDir, extends, include, ../../tsconfig.base.json

### Community 24 - "Web Layout and Error Pages"
Cohesion: 0.15
Nodes (12): compilerOptions, exactOptionalPropertyTypes, module, noFallthroughCasesInSwitch, noImplicitOverride, noImplicitReturns, noUncheckedIndexedAccess, resolveJsonModule (+4 more)

### Community 25 - "ref_react"
Cohesion: 0.11
Nodes (25): Notice(), RootLayout(), Screens(), tokenCache, codeWords, Outcome, SignInScreen(), advance() (+17 more)

### Community 26 - "v1/mcp.ts"
Cohesion: 0.04
Nodes (52): AGENTS_PATH, connectionInputSchema, connectionListSchema, ConnectionView, connectionViewSchema, CreateConnectionInput, createConnectionInputSchema, cursor (+44 more)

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
Cohesion: 0.29
Nodes (6): css, {
  cssToReactNativeRuntime,
}, { execFileSync }, { StyleSheet }, react-native-css-interop@0.2.7, react-native-css-interop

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
Nodes (40): ApiErrorCode, apiErrorSchema, codePattern, decisionInputSchema, DecisionOutput, decisionOutputSchema, DEVICE_ACTIVATE_PATH, deviceCodeSchema (+32 more)

### Community 41 - "Services TypeScript Config"
Cohesion: 0.29
Nodes (6): compilerOptions, jsx, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 42 - "routes/index.ts"
Cohesion: 0.27
Nodes (17): AuthRuntime, createAuthController(), createDeviceController(), createIngestionController(), createInterventionController(), createMessageController(), deviceAuth(), rateLimitDevice() (+9 more)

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
Cohesion: 0.40
Nodes (5): jest, preset, setupFiles, setupFilesAfterEnv, testMatch

### Community 51 - "db/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 61 - "lab/codex.ts"
Cohesion: 0.14
Nodes (37): isAlive(), Json, sleep(), activateOneOfTwo(), asyncStopHookDoesNotWake(), block, Client, field() (+29 more)

### Community 62 - "db/src/index.ts"
Cohesion: 0.08
Nodes (30): pg@^8.16.0, connectDatabase(), ConnectDatabaseConfig, DatabaseHandle, DatabaseLogEvent, DatabaseLogger, MatkaDatabase, poolOptions() (+22 more)

### Community 63 - "service.ts"
Cohesion: 0.20
Nodes (22): openBrowser(), activationPage(), cancelled(), createAuthService(), finish(), undo(), guarded(), login() (+14 more)

### Community 64 - "Muted"
Cohesion: 0.15
Nodes (27): useAccount(), useScreenResource(), Load, Page, seq(), Timeline, Device(), Devices() (+19 more)

### Community 65 - "device.model.ts"
Cohesion: 0.09
Nodes (18): acceptPoll(), DeviceAuthRequestRow, insertAuthRequest(), activeCredential(), findActiveCredential(), insertCredential(), isCredentialActive(), isCredentialUnrevoked() (+10 more)

### Community 66 - "core/package.json"
Cohesion: 0.11
Nodes (21): dependencies, @matka/protocol@workspace:*, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports, ./tracking (+13 more)

### Community 67 - "ref_matka_protocol"
Cohesion: 0.08
Nodes (36): device(), ask(), run(), permission, allScopes, Claims, connectAgent(), everything (+28 more)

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

### Community 72 - "web.ts"
Cohesion: 0.08
Nodes (19): access, change, Choice, create, inbox, layout, mcpBrowser, name (+11 more)

### Community 73 - "v1/dashboard.ts"
Cohesion: 0.05
Nodes (37): ACTIVITY_PATH, AuditEntry, auditEntrySchema, auditListInputSchema, auditPageSchema, cursor, DecideInput, decideInputSchema (+29 more)

### Community 74 - "core/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 75 - "gate/package.json"
Cohesion: 0.09
Nodes (29): axe-core, esbuild, devDependencies, axe-core@^4, @clerk/backend@^3.41.0, esbuild@^0.28.2, fast-check@^4, @matka/adapters@workspace:* (+21 more)

### Community 76 - "core/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 77 - "events.ts"
Cohesion: 0.06
Nodes (43): hooks(), main, quote(), report, root, [target, wait = "0"], commands, Control (+35 more)

### Community 78 - "agent-probe/package.json"
Cohesion: 0.10
Nodes (24): dependencies, zod@^4, devDependencies, @types/node@^24, @types/ws@^8.18.2, typescript@~5.9.3, vitest@^4.0.0, ws@^8.23.4 (+16 more)

### Community 79 - "sharing.test.tsx"
Cohesion: 0.09
Nodes (28): ink-testing-library@4.0.0, Api, ApiError, ApiFailure, createApi(), call(), readBounded(), retryAfter() (+20 more)

### Community 80 - "account.test.tsx"
Cohesion: 0.19
Nodes (11): device, enter(), press(), request, session, Device(), DeviceList(), Devices() (+3 more)

### Community 81 - "SessionRegistry"
Cohesion: 0.05
Nodes (31): Entry, InterventionBook, Verdict, Change, iso(), keyOf(), limits, Options (+23 more)

### Community 82 - "lab/dashboard.ts"
Cohesion: 0.07
Nodes (26): actions(), approve(), args, ask(), Evidence, Journey, journeys, only (+18 more)

### Community 83 - "agent-probe/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 84 - "Journal"
Cohesion: 0.14
Nodes (12): Journal, garbage, iso(), journalScenario(), journalSteps, outboxSteps, Server, start (+4 more)

### Community 85 - "agent-probe/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 86 - "setup.ts"
Cohesion: 0.10
Nodes (39): backupLine(), doctor(), nextSteps, runDaemon(), setup(), SetupOptions, uninstall(), guarded() (+31 more)

### Community 87 - "v1/local.ts"
Cohesion: 0.05
Nodes (44): agentSessionIdSchema, AgentStatus, change, ControlAction, controlActionSchema, Destination, destinationSchema, envelope (+36 more)

### Community 88 - "commands/sessions.ts"
Cohesion: 0.12
Nodes (35): messages(), Result, connections, remote(), terms(), choose(), daemonClient(), detail() (+27 more)

### Community 89 - "daemon.ts"
Cohesion: 0.14
Nodes (26): Config, configSchema, credentialsSchema, origin, bind(), clearStaleSocket(), DaemonOptions, head (+18 more)

### Community 90 - "app.ts"
Cohesion: 0.14
Nodes (18): AppOptions, createApp(), createHttpServer(), NodeHandler, withAccessLog(), notFoundHandler(), nodeTrace(), REQUEST_ID_HEADER (+10 more)

### Community 91 - "gate/src/main.ts"
Cohesion: 0.07
Nodes (29): fingerprint(), Batch, batch(), batchSize, build, children, chosen, goal (+21 more)

### Community 92 - "adapters/package.json"
Cohesion: 0.11
Nodes (22): dependencies, @matka/protocol@workspace:*, zod@^4, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports (+14 more)

### Community 93 - "words.ts"
Cohesion: 0.08
Nodes (18): agentNames, auditWords, choose(), chosen(), decisionNotes, endWords, formats, kindWords (+10 more)

### Community 94 - "dashboard.test.tsx"
Cohesion: 0.10
Nodes (16): ask, fetched, machine, noMessages, now, setup(), shell, summary (+8 more)

### Community 95 - "world.ts"
Cohesion: 0.07
Nodes (27): CodexOptions, configure(), events, hookToml(), installedHooks(), Transport, Json, ModelRequest (+19 more)

### Community 96 - "Outbox"
Cohesion: 0.17
Nodes (3): Outbox, open(), outboxScenario()

### Community 97 - "ingestion.ts"
Cohesion: 0.06
Nodes (30): EndRunRequest, endRunRequestSchema, EndRunResponse, endRunResponseSchema, follows(), INGEST_VERSION, ingestHttpStatus, IngestRequest (+22 more)

### Community 98 - "ref_zod"
Cohesion: 0.17
Nodes (18): Adapter, blockPrompt(), Capabilities, common, createNormalizer(), HookRegistration, Ignored, Meaning (+10 more)

### Community 99 - "mcp-connection.service.ts"
Cohesion: 0.13
Nodes (11): ADR-0001, RFC-8252, Assignment, atProvider(), knownScopes(), McpConnectionService, McpOptions, redirectUris (+3 more)

### Community 100 - "design-tokens/src/index.ts"
Cohesion: 0.33
Nodes (7): colors, motion, nativeTheme, panelWidth, radii, typeSize, unit

### Community 101 - "mcp-connection.model.ts"
Cohesion: 0.12
Nodes (8): AssignmentRow, lockActiveConnection(), McpAuditDetails, McpConnectionRow, owned(), OwnedConnection, revokeConnection(), updateConnection()

### Community 102 - "uploader.test.ts"
Cohesion: 0.21
Nodes (8): add(), agree(), event(), Overrides, Reply, scripted(), Seen, share()

### Community 103 - "adapters/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 104 - "adapters/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 105 - "device-socket.test.ts"
Cohesion: 0.13
Nodes (17): createTrpcController(), classify(), errorHandler(), frameworkCodes, logUnexpected(), responses, attachDeviceSocket(), connect() (+9 more)

### Community 106 - "DeviceSocket"
Cohesion: 0.15
Nodes (8): endReasons, Grant, Question, RemoteOptions, journalPath(), COOLDOWN_MS, DeviceSocket, SocketDeps

### Community 107 - "Session.tsx"
Cohesion: 0.14
Nodes (33): ActivityView(), outcomes, what(), AgentsView(), Record(), useAnswered(), LiveStatus(), useResource() (+25 more)

### Community 108 - "client/package.json"
Cohesion: 0.11
Nodes (22): dependencies, @matka/protocol@workspace:*, @matka/trpc@workspace:*, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports (+14 more)

### Community 110 - "launch.ts"
Cohesion: 0.10
Nodes (20): run(), binary, Command, direct(), events, failed, file, isolated() (+12 more)

### Community 111 - "ref_vitest"
Cohesion: 0.13
Nodes (23): Client, Harness, question, at(), buildHarness(), pair(), review(), start() (+15 more)

### Community 112 - "intervention.model.ts"
Cohesion: 0.08
Nodes (30): before(), Page, Position, position, getIntervention(), listAudit(), listInterventions(), selectDetails() (+22 more)

### Community 113 - "ref_node_path"
Cohesion: 0.23
Nodes (12): labRoot, until(), matkaTracksOnlyA(), slowCloudSharesOnlyA(), bridge, cloudJourney(), connectOutside(), Session (+4 more)

### Community 114 - "families/delivery.ts"
Cohesion: 0.09
Nodes (41): connectSocket(), until(), askInput(), bash(), { createDaemonClient, DaemonError }, FakeThreads, fakeThreads(), fixtures (+33 more)

### Community 115 - "lab/mcp.ts"
Cohesion: 0.09
Nodes (21): agents, args, ask(), audit(), bridges, Connected, Evidence, handedOff() (+13 more)

### Community 116 - "intervention.service.ts"
Cohesion: 0.26
Nodes (12): decisionOf(), metadataSchema, needsPerson(), reasonOf(), requestOf(), scopeOf(), stateOf(), Target (+4 more)

### Community 117 - "families/protocol.ts"
Cohesion: 0.10
Nodes (19): agent, answered, command, fixtures, formats, frames, hook, mutation (+11 more)

### Community 118 - "session.service.ts"
Cohesion: 0.11
Nodes (19): digest(), isOpen(), MessageService, toView(), payloadSchema, SessionService, toBody(), toSummary() (+11 more)

### Community 119 - "ClaudeHost"
Cohesion: 0.18
Nodes (5): JsonProcess, ClaudeHost, ClaudeOptions, events, openClaude()

### Community 120 - "codex-thread.ts"
Cohesion: 0.14
Nodes (14): CodexThreads, codexThreads(), connected(), controlSocket(), ownSocket(), RefusedError, responseSchema, SendResult (+6 more)

### Community 121 - "setup.test.ts"
Cohesion: 0.14
Nodes (11): compareVersions(), detect(), findBinary(), main, agent(), mine, own, run() (+3 more)

### Community 122 - "scripts"
Cohesion: 0.20
Nodes (10): scripts, gate, lab, lab:mcp, lint, lint:fix, load, load:mcp (+2 more)

### Community 123 - "Question.tsx"
Cohesion: 0.29
Nodes (6): QuestionRoute(), SessionRoute(), NotFound(), latest(), QuestionScreen(), expo-router

### Community 124 - "DevicePrincipal"
Cohesion: 0.14
Nodes (6): DeviceService, IngestionService, cancelWaiting(), InterventionService, DevicePrincipal, Signals

### Community 125 - "Intervention.tsx"
Cohesion: 0.27
Nodes (11): ControlProps, Controls(), Intervention(), Message(), Permission(), Question(), Questions(), TextArea() (+3 more)

### Community 126 - "services/src/auth.ts"
Cohesion: 0.16
Nodes (11): AuthService, DeviceAuthConfig, Page, Services, WRITES_PER_MINUTE, HumanPrincipal, HumanVerifier, OAuthVerifier (+3 more)

### Community 127 - "Health.tsx"
Cohesion: 0.19
Nodes (4): root, client, Health(), Page()

### Community 128 - "ref_node_fs"
Cohesion: 0.09
Nodes (16): LogRecord, parseLog(), [agent, record], api, bridge, installed, Observed, probe (+8 more)

### Community 129 - "doctor.ts"
Cohesion: 0.13
Nodes (25): remoteLine(), age(), plural(), syncLine(), InstalledHook, Support, bad(), Check (+17 more)

### Community 130 - "World"
Cohesion: 0.20
Nodes (5): idle(), pair(), session(), journey(), World

### Community 131 - "mcp/protocol.ts"
Cohesion: 0.09
Nodes (18): args, cursor, envelope, Field, fields, key, limit, mcpProtocol (+10 more)

### Community 132 - "ingestion.service.ts"
Cohesion: 0.13
Nodes (12): Closed, conflict(), isSame(), NewRow, projected, Refusal, Refused, storedDetails() (+4 more)

### Community 133 - "Store"
Cohesion: 0.11
Nodes (14): AuthDeps, Store, cleanups, device, me, pending, Reply, revoked (+6 more)

### Community 134 - "mobile.ts"
Cohesion: 0.07
Nodes (25): at(), actions(), args, ask(), Evidence, Journey, journeys, label() (+17 more)

### Community 135 - "gate/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, jsx, lib, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 136 - "package.json"
Cohesion: 0.15
Nodes (17): devDependencies, eslint@^10.17.0, prettier@^3.7.0, turbo@2.11.17, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, @types/node (+9 more)

### Community 137 - "layout.tsx"
Cohesion: 0.24
Nodes (5): ErrorPage(), GlobalError(), metadata, theme, viewport

### Community 138 - "@matka/client@workspace:*"
Cohesion: 0.33
Nodes (4): @matka/client@workspace:*, @matka/trpc@workspace:*, @matka/client, @matka/trpc

### Community 139 - "mcp-site.ts"
Cohesion: 0.12
Nodes (21): playwright-core, Api, clerkSite(), Site, Someone, pair(), chromiumPath(), clerk() (+13 more)

### Community 140 - "device.model.ts"
Cohesion: 0.14
Nodes (17): DeviceRow, findOwnedMachineId(), listDevicesByOwner(), lockDeviceForIngestion(), lockOwnedDevice(), markDeviceRevoked(), markDeviceSeen(), owned() (+9 more)

### Community 141 - "storage.ts"
Cohesion: 0.06
Nodes (35): failing, failures, family, [name, seedText, countText, file], passed, [seed, count], started, delivery (+27 more)

### Community 142 - "Coordinator"
Cohesion: 0.18
Nodes (8): Answer, Call, Coordinator, Json, Setup, strip(), connect(), AgentName

### Community 143 - "load.ts"
Cohesion: 0.07
Nodes (24): standInSite(), limits, limits, out, problems, report, seconds, times (+16 more)

### Community 144 - "ref_react"
Cohesion: 0.09
Nodes (38): AccountLayout(), unstable_settings, AccountRoute(), label(), labels, TabsLayout(), stackStyle, Account (+30 more)

### Community 145 - "ref_vitest"
Cohesion: 0.08
Nodes (24): Body, ClientFailure, createDaemonClient(), exchange(), Options, encodeFrame(), FrameDecoder, FrameTooLarge (+16 more)

### Community 147 - "bootstrap.ts"
Cohesion: 0.07
Nodes (29): createAuthRuntime(), attachShutdown(), defaultDeps, listen(), ServerRuntimeDeps, startServer(), ClerkConfig, connect() (+21 more)

### Community 148 - "src/config.ts"
Cohesion: 0.13
Nodes (16): AuthConfig, authSchema(), base, clerkIssuer(), decodePepper(), integer(), LOCAL_WEB_ORIGINS, MCP_PATH (+8 more)

### Community 149 - "screens.test.tsx"
Cohesion: 0.19
Nodes (13): at(), event(), Fake, fakeApi(), fakeStream(), metrics, question(), session() (+5 more)

### Community 150 - "Phone"
Cohesion: 0.14
Nodes (3): fits(), Phone, sleep()

### Community 151 - "ref_matka_protocol"
Cohesion: 0.15
Nodes (16): AccessFields(), Choice(), Grant, Group(), scopes, smallestGrant, Targets, toggled() (+8 more)

### Community 152 - "ref_node_path"
Cohesion: 0.11
Nodes (13): rootEnv, packageDir, rootEnv, rootEnv, Behavior, file, [lab = "", label = ""], payload (+5 more)

### Community 153 - "src/agents.ts"
Cohesion: 0.17
Nodes (11): actions, agentActionText(), clientNames, connectionStates, isChange(), messageStates, outcomes, SetupStep (+3 more)

### Community 154 - "src/reader.ts"
Cohesion: 0.21
Nodes (15): answer(), receive(), Advice, Api, deadline(), isLimited(), isSignedOut(), isUnreached() (+7 more)

### Community 155 - "intervention.model.ts"
Cohesion: 0.11
Nodes (6): AuditRow, cancellation, details, fate, findOwnedIntervention(), isOpen

### Community 156 - "src/types.ts"
Cohesion: 0.35
Nodes (7): PollRequest, healthController, Input, JsonInput, AppEnv, DeviceEnv, hono

### Community 157 - "eslint.config.js"
Cohesion: 0.29
Nodes (4): database, transport, typescript-eslint@^8.50.0, typescript-eslint

### Community 158 - "client/src/index.ts"
Cohesion: 0.24
Nodes (6): eventData(), listen(), LiveOptions, LiveState, pause(), Page

### Community 159 - "src/intervention.ts"
Cohesion: 0.18
Nodes (15): askSchema, clean(), decision(), DescribeOptions, describePermission(), describeQuestion(), field(), Interaction (+7 more)

### Community 160 - "outbox.ts"
Cohesion: 0.21
Nodes (10): Outcome, openDatabase(), sqlite(), transaction(), BlockReason, blockReasonSchema, NewEvent, outboxLimits (+2 more)

### Community 162 - "reader.test.ts"
Cohesion: 0.25
Nodes (7): nothingRead, Reader, Reading, load, session, start(), unsubscribe

### Community 163 - "client/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 164 - "mcp/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 165 - "ref_matka_core"
Cohesion: 0.32
Nodes (8): createStreamController(), streamLimits, humanAuth(), allowedOrigin(), browserCors(), streamRoutes(), trpcRoutes(), HumanEnv

### Community 166 - "client/tsconfig.json"
Cohesion: 0.29
Nodes (6): compilerOptions, lib, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 167 - "adapters/src/index.ts"
Cohesion: 0.23
Nodes (11): claudeCode, codex, adapters, toolIdentity(), isRandom(), makeVisible(), redact(), rules (+3 more)

### Community 168 - "mcp/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 169 - "families/api.ts"
Cohesion: 0.14
Nodes (12): access, Actor, actors, api, decide, ingest, listing, machine (+4 more)

### Community 170 - "words.test.ts"
Cohesion: 0.50
Nodes (3): ago(), messageProblem(), relative()

### Community 171 - "ingestion-cli.integration.test.ts"
Cohesion: 0.27
Nodes (7): Agent, daemon(), fixtures, hook(), listen(), pair(), start()

### Community 176 - "mcp.routes.ts"
Cohesion: 0.39
Nodes (8): createMcpController(), mcpAuth(), check(), limitConnection(), rateLimit(), mcpRoutes(), McpEnv, @matka/mcp

### Community 177 - "ingestion.integration.test.ts"
Cohesion: 0.24
Nodes (6): at(), bodies, Body, event(), newRun(), statuses

### Community 178 - "Activation"
Cohesion: 0.70
Nodes (5): Activation(), attempt(), decide(), lookup(), restart()

### Community 179 - "Question.tsx"
Cohesion: 0.16
Nodes (20): useTimeLeft(), Inbox(), QuestionRow, summary(), Answer(), ControlProps, Controls(), Intervention() (+12 more)

### Community 180 - "local/hook.ts"
Cohesion: 0.36
Nodes (8): describe(), handleHook(), HookOptions, HookOutput, problem(), readInput(), runHook(), withToolKey()

### Community 181 - "agents.test.tsx"
Cohesion: 0.28
Nodes (4): connection(), message, query(), setup()

### Community 182 - "bench.ts"
Cohesion: 0.29
Nodes (7): activatedSessions(), Behavior, Experiment, firstPayloads(), HookRecord, runLab(), sanitize()

### Community 183 - "adapters.test.ts"
Cohesion: 0.38
Nodes (5): eventOf(), fixture(), fixtures, normalize(), Payload

## Knowledge Gaps
- **38 isolated node(s):** `./tsconfig.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `./tsconfig.json`, `./tsconfig.json` (+33 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 1592 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **16 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `typescript-eslint` connect `eslint.config.js` to `package.json`?**
  _High betweenness centrality (0.026) - this node is a cross-community bridge._
- **What connects `./tsconfig.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json` to the rest of the system?**
  _38 weakly-connected nodes found - possible missing edges._
- **Should `server/package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.06698564593301436 - nodes in this community are weakly interconnected._
- **Why does `drizzle-orm` connect `server/package.json` to `device.model.ts`, `mcp-connection.model.ts`, `device.model.ts`, `intervention.model.ts`, `db/package.json`, `intervention.model.ts`, `db/src/index.ts`?**
  _High betweenness centrality (0.023) - this node is a cross-community bridge._
- **Should `commands/registry.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.0936026936026936 - nodes in this community are weakly interconnected._
- **Why does `fast-check` connect `families/delivery.ts` to `ref_matka_protocol`, `mcp/protocol.ts`, `web.ts`, `families/api.ts`, `gate/package.json`, `storage.ts`, `Journal`, `families/protocol.ts`?**
  _High betweenness centrality (0.018) - this node is a cross-community bridge._
- **Should `src/tools.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.050505050505050504 - nodes in this community are weakly interconnected._