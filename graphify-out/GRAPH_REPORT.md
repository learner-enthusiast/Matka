# Graph Report - Matka-mcp  (2026-12-26)

## Corpus Check
- 458 files · ~279,585 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 12 file(s) not represented in the graph (top: (none) 5, .example 3, .css 3)

## Summary
- 3881 nodes · 8736 edges · 174 communities (157 shown, 17 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 334 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `2dcfcec6`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- server/package.json
- ui/App.tsx
- src/tools.ts
- CI Checks Workflow
- Design Tokens and NativeWind Tests
- Mobile Package Dev Dependencies
- connection.ts
- compilerOptions
- Welcome Package Manifest
- server.ts
- expo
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
- device-auth-request.model.ts
- v1/intervention.ts
- protocol/tsconfig.build.json
- app-error.ts
- protocol/tsconfig.json
- app/_layout.tsx
- v1/dashboard.ts
- core/tsconfig.build.json
- gate/package.json
- core/tsconfig.json
- inspect.ts
- agent-probe/package.json
- launch.ts
- account.test.tsx
- tracking/index.ts
- lab/dashboard.ts
- agent-probe/tsconfig.build.json
- request-id.middleware.ts
- agent-probe/tsconfig.json
- setup.ts
- v1/local.ts
- commands/sessions.ts
- daemon.ts
- ref_vitest
- gate/src/main.ts
- adapters/package.json
- words.ts
- dashboard.test.tsx
- world.ts
- Outbox
- ingestion.ts
- src/intervention.ts
- mcp-connection.service.ts
- design-tokens/src/index.ts
- mcp-connection.model.ts
- uploader.test.ts
- adapters/tsconfig.build.json
- adapters/tsconfig.json
- bootstrap.ts
- ingestion.integration.test.ts
- Session.tsx
- client/package.json
- RemoteAnswers
- cloud-lab.ts
- ref_vitest
- intervention.model.ts
- ref_node_path
- machine.ts
- Editor
- intervention.service.ts
- load.ts
- session.service.ts
- ClaudeHost
- codex-thread.ts
- SessionRegistry
- stack.ts
- Question.tsx
- DevicePrincipal
- Intervention.tsx
- services/src/auth.ts
- Health.tsx
- InterventionBook
- tracking.test.ts
- World
- routes/index.ts
- ingestion.service.ts
- .apply
- mobile.ts
- gate/tsconfig.json
- intervention.model.ts
- layout.tsx
- delivery.ts
- stream.routes.ts
- auth.test.ts
- storage.ts
- panels.tsx
- execute
- lib/account.tsx
- commands/registry.ts
- ConnectionPrincipal
- clerk.ts
- @matka/logger
- screens.test.tsx
- Phone
- ref_matka_protocol
- drizzle-orm
- src/agents.ts
- src/reader.ts
- MessageService
- src/config.ts
- ActivateDevice.tsx
- client/src/index.ts
- Timeline
- agents.test.tsx
- reader.test.ts
- client/tsconfig.build.json
- mcp/tsconfig.build.json
- scripts
- client/tsconfig.json
- lab/hook.ts
- mcp/tsconfig.json
- config.test.ts
- words.test.ts
- expo-constants
- env.d.ts
- jest.setup.cjs

## God Nodes (most connected - your core abstractions)
1. `Bench` - 75 edges
2. `until()` - 47 edges
3. `Outbox` - 40 edges
4. `StorageError` - 39 edges
5. `RemoteAnswers` - 36 edges
6. `Muted()` - 34 edges
7. `hono` - 31 edges
8. `Claude` - 31 edges
9. `start()` - 31 edges
10. `buildHarness()` - 30 edges

## Surprising Connections (you probably didn't know these)
- `receive()` --indirect_call--> `deadline()`  [INFERRED]
  apps/cli/src/local/daemon.ts → packages/client/src/api.ts
- `submit()` --indirect_call--> `entry()`  [INFERRED]
  apps/cli/src/ui/use-command-activity.ts → packages/client/test/agents.test.ts
- `isolated()` --indirect_call--> `names()`  [INFERRED]
  scripts/agent-probe/lab/launch.ts → apps/mobile/src/lib/token-cache.ts
- `run()` --indirect_call--> `direct()`  [INFERRED]
  apps/cli/test/sessions.test.tsx → scripts/agent-probe/lab/launch.ts
- `bundle()` --indirect_call--> `entry()`  [INFERRED]
  scripts/gate/src/families/web.ts → packages/client/test/agents.test.ts

## Import Cycles
- None detected.

## Communities (174 total, 17 thin omitted)

### Community 0 - "server/package.json"
Cohesion: 0.06
Nodes (57): approvalAudit, pendingInputs, devices, agentEnum, answerChannelEnum, approvalAuditActionEnum, auditActorTypeEnum, deliveryStatusEnum (+49 more)

### Community 1 - "ui/App.tsx"
Cohesion: 0.23
Nodes (15): availableCommands(), findCommand(), machineStatus(), parseLine(), suggestions(), App(), submit(), graphemes() (+7 more)

### Community 2 - "src/tools.ts"
Cohesion: 0.05
Nodes (47): RFC-6750, RFC-9728, dependencies, @matka/core@workspace:*, @matka/protocol@workspace:*, @matka/services@workspace:*, @modelcontextprotocol/server@2.6.0, zod@^4 (+39 more)

### Community 3 - "CI Checks Workflow"
Cohesion: 0.06
Nodes (44): dependencies, @matka/design-tokens@workspace:*, @matka/welcome@workspace:*, react@19.3.1, react-dom@19.3.1, devDependencies, jsdom@^27, tailwindcss@^4.1.0 (+36 more)

### Community 4 - "Design Tokens and NativeWind Tests"
Cohesion: 0.05
Nodes (45): database, transport, devDependencies, eslint@^10.17.0, prettier@^3.7.0, turbo@2.11.17, @types/node@^24, typescript@~5.9.3 (+37 more)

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
Nodes (35): bin, matka, dependencies, ink@8.0.0, @matka/adapters@workspace:*, @matka/core@workspace:*, @matka/protocol@workspace:*, react@19.3.1 (+27 more)

### Community 16 - "server/package.json"
Cohesion: 0.05
Nodes (48): dependencies, @clerk/backend@^3.41.0, hono@^4, @hono/node-server@^1.19.0, @matka/core@workspace:*, @matka/db@workspace:*, @matka/logger@workspace:*, @matka/mcp@workspace:* (+40 more)

### Community 17 - "redaction.ts"
Cohesion: 0.07
Nodes (36): dependencies, winston@^3.19.0, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports, @types/node (+28 more)

### Community 18 - "cli/package.json"
Cohesion: 0.07
Nodes (27): dependencies, @clerk/expo@^4.18.11, @expo/dom-webview@~58.0.2, expo-linking@~58.0.18, expo-router@~58.1.2, expo-splash-screen@~58.0.16, expo-system-ui@~58.0.7, @matka/design-tokens@workspace:* (+19 more)

### Community 19 - "Design Tokens Package Manifest"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 20 - "Mobile Package Scripts"
Cohesion: 0.09
Nodes (27): dependencies, @matka/core@workspace:*, @matka/db@workspace:*, @matka/protocol@workspace:*, zod@^4, devDependencies, @types/node@^24, typescript@~5.9.3 (+19 more)

### Community 21 - "db/package.json"
Cohesion: 0.05
Nodes (37): rootEnv, packageDir, rootEnv, dependencies, drizzle-orm@^0.44.0, pg@^8.16.0, devDependencies, drizzle-kit@^0.31.0 (+29 more)

### Community 22 - "AccountPage.tsx"
Cohesion: 0.13
Nodes (30): AccountPage(), CenteredPage(), NotConfigured(), pages, Activity(), ActivityPage(), metadata, Agents() (+22 more)

### Community 23 - "compilerOptions"
Cohesion: 0.22
Nodes (8): compilerOptions, jsx, outDir, rewriteRelativeImportExtensions, rootDir, extends, include, ../../tsconfig.base.json

### Community 24 - "Web Layout and Error Pages"
Cohesion: 0.15
Nodes (12): compilerOptions, exactOptionalPropertyTypes, module, noFallthroughCasesInSwitch, noImplicitOverride, noImplicitReturns, noUncheckedIndexedAccess, resolveJsonModule (+4 more)

### Community 25 - "ref_react"
Cohesion: 0.09
Nodes (25): label(), labels, TabsLayout(), codeWords, Outcome, SignInScreen(), advance(), attempt() (+17 more)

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
Cohesion: 0.40
Nodes (4): { getDefaultConfig }, { withNativeWind }, nativewind@^4.2.1, nativewind

### Community 31 - "Bench"
Cohesion: 0.15
Nodes (46): activatedSessions(), Bench, activateOneOfTwo(), asyncRewakeIdle(), asyncRewakeRacesUserInput(), asyncRewakeTimeout(), Claude, collected (+38 more)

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
Cohesion: 0.19
Nodes (22): AuthRuntime, createAuthController(), PollRequest, createDeviceController(), healthController, createIngestionController(), createInterventionController(), Input (+14 more)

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
Cohesion: 0.15
Nodes (36): isAlive(), sleep(), activateOneOfTwo(), asyncStopHookDoesNotWake(), block, Client, field(), collected (+28 more)

### Community 62 - "db/src/index.ts"
Cohesion: 0.07
Nodes (32): connectDatabase(), ConnectDatabaseConfig, DatabaseHandle, DatabaseLogEvent, DatabaseLogger, MatkaDatabase, poolOptions(), validateRetryConfig() (+24 more)

### Community 63 - "service.ts"
Cohesion: 0.18
Nodes (23): ApiFailure, openBrowser(), activationPage(), cancelled(), createAuthService(), finish(), undo(), guarded() (+15 more)

### Community 64 - "Muted"
Cohesion: 0.15
Nodes (36): sortQuestions(), useAccount(), useScreenResource(), useTimeLeft(), Account(), Info(), Device(), Devices() (+28 more)

### Community 65 - "device.model.ts"
Cohesion: 0.18
Nodes (15): activeCredential(), findActiveCredential(), insertCredential(), isCredentialActive(), isCredentialUnrevoked(), revokeDeviceCredentials(), findOwnedMachineId(), lockDeviceForIngestion() (+7 more)

### Community 66 - "core/package.json"
Cohesion: 0.11
Nodes (21): dependencies, @matka/protocol@workspace:*, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports, ./tracking (+13 more)

### Community 67 - "device-auth-request.model.ts"
Cohesion: 0.12
Nodes (9): acceptPoll(), DeviceAuthRequestRow, insertAuthRequest(), clock, seconds(), insertIntervention(), insertConnection(), insertMessage() (+1 more)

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

### Community 72 - "app/_layout.tsx"
Cohesion: 0.14
Nodes (23): expo@58.1.5, expo-secure-store@~58.0.4, AccountLayout(), unstable_settings, AccountRoute(), Notice(), RootLayout(), Screens() (+15 more)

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
Nodes (43): hooks(), main, quote(), report, root, [target, wait = "0"], commands, Control (+35 more)

### Community 78 - "agent-probe/package.json"
Cohesion: 0.10
Nodes (24): dependencies, zod@^4, devDependencies, @types/node@^24, @types/ws@^8.18.2, typescript@~5.9.3, vitest@^4.0.0, ws@^8.23.4 (+16 more)

### Community 79 - "launch.ts"
Cohesion: 0.08
Nodes (26): run(), binary, Command, direct(), events, failed, file, isolated() (+18 more)

### Community 80 - "account.test.tsx"
Cohesion: 0.19
Nodes (11): device, enter(), press(), request, session, Device(), DeviceList(), Devices() (+3 more)

### Community 81 - "tracking/index.ts"
Cohesion: 0.15
Nodes (16): Entry, Verdict, Change, iso(), limits, Options, Run, RunEnd (+8 more)

### Community 82 - "lab/dashboard.ts"
Cohesion: 0.08
Nodes (25): actions(), approve(), args, ask(), Evidence, Journey, journeys, only (+17 more)

### Community 83 - "agent-probe/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 84 - "request-id.middleware.ts"
Cohesion: 0.31
Nodes (8): NodeHandler, withAccessLog(), nodeTrace(), REQUEST_ID_HEADER, requestId, RequestTrace, startTrace(), traces

### Community 85 - "agent-probe/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 86 - "setup.ts"
Cohesion: 0.07
Nodes (63): backupLine(), doctor(), nextSteps, runDaemon(), setup(), SetupOptions, uninstall(), remoteLine() (+55 more)

### Community 87 - "v1/local.ts"
Cohesion: 0.05
Nodes (44): agentSessionIdSchema, AgentStatus, change, ControlAction, controlActionSchema, Destination, destinationSchema, envelope (+36 more)

### Community 88 - "commands/sessions.ts"
Cohesion: 0.11
Nodes (39): block(), failures, messages(), Result, connections, remote(), terms(), choose() (+31 more)

### Community 89 - "daemon.ts"
Cohesion: 0.10
Nodes (38): Config, configSchema, credentialsSchema, origin, answer(), bind(), clearStaleSocket(), DaemonOptions (+30 more)

### Community 90 - "ref_vitest"
Cohesion: 0.10
Nodes (19): exchange(), FrameDecoder, FrameTooLarge, outboxLimits, daemonProcess(), fixtures, hook(), isolated() (+11 more)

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
Nodes (17): ask, fetched, machine, noMessages, now, setup(), shell, summary (+9 more)

### Community 95 - "world.ts"
Cohesion: 0.07
Nodes (29): CodexOptions, configure(), events, hookToml(), installedHooks(), Transport, cli, Json (+21 more)

### Community 96 - "Outbox"
Cohesion: 0.13
Nodes (6): withdrawAll(), Outbox, outboxPath(), Sharing, open(), outboxScenario()

### Community 97 - "ingestion.ts"
Cohesion: 0.06
Nodes (30): EndRunRequest, endRunRequestSchema, EndRunResponse, endRunResponseSchema, follows(), INGEST_VERSION, ingestHttpStatus, IngestRequest (+22 more)

### Community 98 - "src/intervention.ts"
Cohesion: 0.07
Nodes (50): agent(), Adapter, blockPrompt(), Capabilities, common, createNormalizer(), HookRegistration, Ignored (+42 more)

### Community 99 - "mcp-connection.service.ts"
Cohesion: 0.13
Nodes (11): ADR-0001, RFC-8252, Assignment, atProvider(), knownScopes(), McpConnectionService, McpOptions, redirectUris (+3 more)

### Community 100 - "design-tokens/src/index.ts"
Cohesion: 0.33
Nodes (7): colors, motion, nativeTheme, panelWidth, radii, typeSize, unit

### Community 101 - "mcp-connection.model.ts"
Cohesion: 0.10
Nodes (14): listDevicesByOwner(), AssignmentRow, lockActiveConnection(), owned(), OwnedConnection, revokeConnection(), updateConnection(), activeConnection (+6 more)

### Community 102 - "uploader.test.ts"
Cohesion: 0.08
Nodes (24): createApi(), call(), retryAfter(), Credentials, BlockReason, blockReasonSchema, Job, NewEvent (+16 more)

### Community 103 - "adapters/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 104 - "adapters/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 105 - "bootstrap.ts"
Cohesion: 0.08
Nodes (28): createApp(), createAuthRuntime(), attachShutdown(), defaultDeps, listen(), ServerRuntimeDeps, startServer(), createClerkOAuthClients() (+20 more)

### Community 106 - "ingestion.integration.test.ts"
Cohesion: 0.24
Nodes (6): at(), bodies, Body, event(), newRun(), statuses

### Community 107 - "Session.tsx"
Cohesion: 0.16
Nodes (27): ActivityView(), outcomes, AgentsView(), NewAgent(), Record(), LiveStatus(), useResource(), Messages() (+19 more)

### Community 108 - "client/package.json"
Cohesion: 0.11
Nodes (22): dependencies, @matka/protocol@workspace:*, @matka/trpc@workspace:*, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports (+14 more)

### Community 109 - "RemoteAnswers"
Cohesion: 0.09
Nodes (7): handler(), RemoteAnswers, Journal, COOLDOWN_MS, DeviceSocket, SocketDeps, journalScenario()

### Community 110 - "cloud-lab.ts"
Cohesion: 0.17
Nodes (10): [agent, record], api, bridge, installed, Observed, probe, Report, requests (+2 more)

### Community 111 - "ref_vitest"
Cohesion: 0.07
Nodes (39): snapshot(), cli(), at(), buildHarness(), pair(), review(), start(), connect() (+31 more)

### Community 112 - "intervention.model.ts"
Cohesion: 0.09
Nodes (29): before(), Page, Position, position, findOwnedIntervention(), listAudit(), listMcpAudit(), getMessage() (+21 more)

### Community 113 - "ref_node_path"
Cohesion: 0.23
Nodes (12): labRoot, until(), matkaTracksOnlyA(), slowCloudSharesOnlyA(), bridge, cloudJourney(), connectOutside(), Session (+4 more)

### Community 114 - "machine.ts"
Cohesion: 0.11
Nodes (18): askInput(), bash(), { createDaemonClient, DaemonError }, FakeThreads, fakeThreads(), fixtures, { handleHook }, machine() (+10 more)

### Community 116 - "intervention.service.ts"
Cohesion: 0.15
Nodes (15): decisionOf(), metadataSchema, needsPerson(), reasonOf(), requestOf(), scopeOf(), stateOf(), Target (+7 more)

### Community 117 - "load.ts"
Cohesion: 0.09
Nodes (17): what(), limits, out, report, root, seconds, times, docker() (+9 more)

### Community 118 - "session.service.ts"
Cohesion: 0.16
Nodes (16): toView(), payloadSchema, SessionService, toBody(), toSummary(), toTimeline(), decode(), decodePosition() (+8 more)

### Community 119 - "ClaudeHost"
Cohesion: 0.11
Nodes (13): Behavior, Experiment, firstPayloads(), HookRecord, Json, JsonProcess, runLab(), sanitize() (+5 more)

### Community 120 - "codex-thread.ts"
Cohesion: 0.15
Nodes (14): CodexThreads, codexThreads(), connected(), controlSocket(), ownSocket(), RefusedError, responseSchema, SendResult (+6 more)

### Community 122 - "stack.ts"
Cohesion: 0.20
Nodes (8): API, assertFree(), docker(), freePort(), repo, Stack, WEB, until()

### Community 123 - "Question.tsx"
Cohesion: 0.17
Nodes (15): QuestionRoute(), SessionRoute(), NotFound(), Answer(), ControlProps, Controls(), latest(), Message() (+7 more)

### Community 124 - "DevicePrincipal"
Cohesion: 0.15
Nodes (6): DeviceService, IngestionService, cancelWaiting(), InterventionService, DevicePrincipal, Signals

### Community 125 - "Intervention.tsx"
Cohesion: 0.20
Nodes (15): ControlProps, Controls(), Intervention(), Message(), Permission(), Question(), Questions(), TextArea() (+7 more)

### Community 126 - "services/src/auth.ts"
Cohesion: 0.16
Nodes (11): AuthService, DeviceAuthConfig, Page, Services, WRITES_PER_MINUTE, HumanPrincipal, HumanVerifier, OAuthVerifier (+3 more)

### Community 127 - "Health.tsx"
Cohesion: 0.19
Nodes (4): root, client, Health(), Page()

### Community 128 - "InterventionBook"
Cohesion: 0.16
Nodes (3): InterventionBook, approve, shell

### Community 129 - "tracking.test.ts"
Cohesion: 0.15
Nodes (9): end, observation(), prompt, resumed, send(), started, stop, tool (+1 more)

### Community 130 - "World"
Cohesion: 0.20
Nodes (4): idle(), session(), journey(), World

### Community 131 - "routes/index.ts"
Cohesion: 0.29
Nodes (13): createMcpController(), mcpAuth(), check(), limitConnection(), rateLimit(), maxBodySize(), routes(), mcpRoutes() (+5 more)

### Community 132 - "ingestion.service.ts"
Cohesion: 0.21
Nodes (9): Closed, conflict(), isSame(), NewRow, projected, Refusal, Refused, storedDetails() (+1 more)

### Community 133 - ".apply"
Cohesion: 0.29
Nodes (3): keyOf(), uuid(), world()

### Community 134 - "mobile.ts"
Cohesion: 0.07
Nodes (31): actions(), args, ask(), Evidence, Journey, journeys, only, opened (+23 more)

### Community 135 - "gate/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, jsx, lib, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 136 - "intervention.model.ts"
Cohesion: 0.10
Nodes (8): AuditRow, cancellation, details, fate, getIntervention(), isOpen, listInterventions(), selectDetails()

### Community 137 - "layout.tsx"
Cohesion: 0.24
Nodes (5): ErrorPage(), GlobalError(), metadata, theme, viewport

### Community 138 - "delivery.ts"
Cohesion: 0.07
Nodes (41): Client, connectSocket(), device(), ask(), run(), Harness, permission, question (+33 more)

### Community 139 - "stream.routes.ts"
Cohesion: 0.38
Nodes (7): createStreamController(), streamLimits, humanAuth(), allowedOrigin(), browserCors(), streamRoutes(), HumanEnv

### Community 140 - "auth.test.ts"
Cohesion: 0.11
Nodes (14): AuthDeps, Store, cleanups, device, me, pending, Reply, revoked (+6 more)

### Community 141 - "storage.ts"
Cohesion: 0.04
Nodes (55): failing, failures, family, [name, seedText, countText, file], passed, [seed, count], started, api (+47 more)

### Community 142 - "panels.tsx"
Cohesion: 0.23
Nodes (10): Choice, Command, Activity, ActivityLog(), activityText(), labels, theme, useCommandActivity() (+2 more)

### Community 143 - "execute"
Cohesion: 0.27
Nodes (9): execute(), localContext(), args, start(), pairingPrinter(), run(), shouldLaunch(), launch() (+1 more)

### Community 144 - "lib/account.tsx"
Cohesion: 0.19
Nodes (16): Account, AccountContext, AccountProvider(), Questions, WithQuestions(), advice, strictFetch(), TOKEN_MS (+8 more)

### Community 145 - "commands/registry.ts"
Cohesion: 0.07
Nodes (36): Api, ApiError, readBounded(), AuthService, Pairing, commands, Context, Mode (+28 more)

### Community 147 - "clerk.ts"
Cohesion: 0.11
Nodes (17): ClerkConfig, connect(), createClerkOAuthVerifier(), createClerkVerifier(), AuthConfig, calls, config, valid (+9 more)

### Community 148 - "@matka/logger"
Cohesion: 0.22
Nodes (11): AppOptions, createTrpcController(), classify(), errorHandler(), frameworkCodes, logUnexpected(), notFoundHandler(), responses (+3 more)

### Community 149 - "screens.test.tsx"
Cohesion: 0.19
Nodes (13): at(), event(), Fake, fakeApi(), fakeStream(), metrics, question(), session() (+5 more)

### Community 151 - "ref_matka_protocol"
Cohesion: 0.17
Nodes (15): AccessFields(), Choice(), Grant, Group(), scopes, smallestGrant, Targets, toggled() (+7 more)

### Community 152 - "drizzle-orm"
Cohesion: 0.22
Nodes (5): NewEvent, DatabaseExecutor, users, schema, drizzle-orm

### Community 153 - "src/agents.ts"
Cohesion: 0.17
Nodes (11): actions, agentActionText(), clientNames, connectionStates, isChange(), messageStates, outcomes, SetupStep (+3 more)

### Community 154 - "src/reader.ts"
Cohesion: 0.25
Nodes (13): Advice, Api, deadline(), isLimited(), isSignedOut(), isUnreached(), page, problem() (+5 more)

### Community 155 - "MessageService"
Cohesion: 0.26
Nodes (3): digest(), isOpen(), MessageService

### Community 156 - "src/config.ts"
Cohesion: 0.22
Nodes (12): authSchema(), base, clerkIssuer(), decodePepper(), integer(), LOCAL_WEB_ORIGINS, MCP_PATH, parseMcpUrl() (+4 more)

### Community 157 - "ActivateDevice.tsx"
Cohesion: 0.24
Nodes (9): Activation(), attempt(), decide(), lookup(), restart(), Step, unavailable, config (+1 more)

### Community 158 - "client/src/index.ts"
Cohesion: 0.24
Nodes (6): eventData(), listen(), LiveOptions, LiveState, pause(), Page

### Community 159 - "Timeline"
Cohesion: 0.28
Nodes (4): Load, Page, seq(), Timeline

### Community 160 - "agents.test.tsx"
Cohesion: 0.28
Nodes (4): connection(), message, query(), setup()

### Community 162 - "reader.test.ts"
Cohesion: 0.25
Nodes (7): nothingRead, Reader, Reading, load, session, start(), unsubscribe

### Community 163 - "client/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 164 - "mcp/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 165 - "scripts"
Cohesion: 0.29
Nodes (7): scripts, build, dev, lint, lint:fix, test, typecheck

### Community 166 - "client/tsconfig.json"
Cohesion: 0.29
Nodes (6): compilerOptions, lib, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 167 - "lab/hook.ts"
Cohesion: 0.29
Nodes (6): at(), Behavior, file, [lab = "", label = ""], payload, label()

### Community 168 - "mcp/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 169 - "config.test.ts"
Cohesion: 0.40
Nodes (3): auth, base, production

### Community 170 - "words.test.ts"
Cohesion: 0.50
Nodes (3): ago(), messageProblem(), relative()

### Community 171 - "expo-constants"
Cohesion: 0.33
Nodes (4): expo-constants@~58.0.16, @matka/client@workspace:*, @matka/client, expo-constants

## Knowledge Gaps
- **38 isolated node(s):** `../../tsconfig.base.json`, `../../tsconfig.base.json`, `matka`, `../../tsconfig.base.json`, `expo/tsconfig.base` (+33 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 1500 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **17 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `drizzle-orm` connect `drizzle-orm` to `server/package.json`, `device.model.ts`, `device-auth-request.model.ts`, `mcp-connection.model.ts`, `intervention.model.ts`, `intervention.model.ts`, `db/package.json`, `db/src/index.ts`?**
  _High betweenness centrality (0.030) - this node is a cross-community bridge._
- **What connects `../../tsconfig.base.json`, `../../tsconfig.base.json`, `matka` to the rest of the system?**
  _38 weakly-connected nodes found - possible missing edges._
- **Should `server/package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.06151062867480778 - nodes in this community are weakly interconnected._
- **Should `src/tools.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.050505050505050504 - nodes in this community are weakly interconnected._
- **Should `CI Checks Workflow` be split into smaller, more focused modules?**
  _Cohesion score 0.05893719806763285 - nodes in this community are weakly interconnected._
- **Should `Design Tokens and NativeWind Tests` be split into smaller, more focused modules?**
  _Cohesion score 0.0467687074829932 - nodes in this community are weakly interconnected._
- **Should `Mobile Package Dev Dependencies` be split into smaller, more focused modules?**
  _Cohesion score 0.05333333333333334 - nodes in this community are weakly interconnected._