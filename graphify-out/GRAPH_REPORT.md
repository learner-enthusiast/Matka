# Graph Report - Matka  (2026-12-28)

## Corpus Check
- 574 files · ~428,566 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 13 file(s) not represented in the graph (top: (none) 6, .example 3, .css 3)

## Summary
- 5246 nodes · 12504 edges · 211 communities (187 shown, 24 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 486 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `f9994a17`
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
- mobile/package.json
- server.ts
- expo
- Uploader
- Web TypeScript Config
- Docker Compose Postgres
- Expo App Configuration
- Services Package Manifest
- server/package.json
- redaction.ts
- manager.ts
- Design Tokens Package Manifest
- Mobile Package Scripts
- db/package.json
- daemon.ts
- compilerOptions
- Web Layout and Error Pages
- ref_react
- v1/mcp.ts
- app.ts
- CLI Build TypeScript Config
- Metro and NativeWind Setup
- logs.test.ts
- Bench
- ClaudeHost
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
- producer.ts
- db/tsconfig.json
- Health Service
- Matka Project Root
- health.service.ts
- matka
- lab/codex.ts
- db/src/index.ts
- answers.ts
- Question.tsx
- device.model.ts
- core/package.json
- mcp/world.ts
- v1/intervention.ts
- protocol/tsconfig.build.json
- app-error.ts
- protocol/tsconfig.json
- lib/account.tsx
- v1/dashboard.ts
- core/tsconfig.build.json
- gate/package.json
- core/tsconfig.json
- events.ts
- agent-probe/package.json
- ref_node_child_process
- sessions/Sessions.tsx
- tracking/index.ts
- lab/dashboard.ts
- agent-probe/tsconfig.build.json
- DeviceLink
- agent-probe/tsconfig.json
- setup.ts
- v1/local.ts
- commands/sessions.ts
- v1/link.ts
- buildHarness
- gate/src/main.ts
- adapters/package.json
- words.ts
- dashboard.test.tsx
- ref_node_fs
- Outbox
- ingestion.ts
- src/intervention.ts
- mcp-connection.service.ts
- design-tokens/src/index.ts
- mcp-connection.model.ts
- worker/package.json
- adapters/tsconfig.build.json
- adapters/tsconfig.json
- device-socket.ts
- queue/src/index.ts
- Session.tsx
- client/package.json
- RemoteAnswers
- queue/package.json
- client/src/terminal.ts
- intervention.model.ts
- Matka
- families/delivery.ts
- lab/mcp.ts
- LogStore
- PendingBytes
- session.service.ts
- v1/terminal.ts
- auth/store.ts
- AccountPage.tsx
- v1/batch.ts
- expo-router
- fleet.ts
- Intervention.tsx
- services/src/auth.ts
- Health.tsx
- real.ts
- SessionRegistry
- ref_matka_logger
- launch.ts
- intervention.service.ts
- cli-package.mjs
- mobile.ts
- gate/tsconfig.json
- package.json
- layout.tsx
- batch.service.ts
- ingestion-cli.integration.test.ts
- link/connection.ts
- web.ts
- answers.ts
- sensitivity.ts
- session.model.ts
- ref_node_path
- ConnectionPrincipal
- device-auth-request.model.ts
- InterventionBook
- screens.test.tsx
- Phone
- ref_matka_protocol
- families/protocol.ts
- src/agents.ts
- src/reader.ts
- tracking.test.ts
- Signals
- eslint.config.js
- live.test.ts
- auth/service.ts
- batch-ingress.ts
- reader.test.ts
- client/tsconfig.build.json
- mcp/tsconfig.build.json
- app.ts
- client/tsconfig.json
- ref_matka_logger
- mcp/tsconfig.json
- Runs
- words.test.ts
- worker-containers.ts
- env.d.ts
- jest.setup.cjs
- engines
- transcript.model.ts
- ingestion.integration.test.ts
- machine.ts
- lib.test.ts
- web.ts
- v1/live.ts
- .apply
- auth.test.ts
- LogDelivery
- interface.ts
- mcp-site.ts
- scripts
- ref_matka_services
- outbox.ts
- load.ts
- clerk.test.ts
- worker/tsconfig.build.json
- queue/tsconfig.build.json
- worker/tsconfig.json
- queue/tsconfig.json
- commands/logs.ts
- Activation
- ref_matka_protocol
- local/hook.ts
- TerminalLogs
- Coordinator
- .home
- Receiver
- ref_node_process
- agents.test.tsx
- load-mcp.ts
- FakeSocket
- batch

## God Nodes (most connected - your core abstractions)
1. `Bench` - 89 edges
2. `LogStore` - 65 edges
3. `until()` - 58 edges
4. `StorageError` - 55 edges
5. `RemoteAnswers` - 47 edges
6. `buildHarness()` - 45 edges
7. `Muted()` - 41 edges
8. `Outbox` - 40 edges
9. `startDaemon()` - 39 edges
10. `DeviceLink` - 36 edges

## Surprising Connections (you probably didn't know these)
- `submit()` --indirect_call--> `entry()`  [INFERRED]
  apps/cli/src/ui/use-command-activity.ts → packages/client/test/agents.test.ts
- `run()` --indirect_call--> `direct()`  [INFERRED]
  apps/cli/test/sessions.test.tsx → scripts/agent-probe/lab/launch.ts
- `selectSummaries()` --indirect_call--> `waiting()`  [INFERRED]
  packages/db/src/models/session.model.ts → scripts/gate/lab/real.ts
- `receive()` --indirect_call--> `deadline()`  [INFERRED]
  apps/cli/src/local/daemon.ts → packages/client/src/api.ts
- `start()` --indirect_call--> `seen()`  [INFERRED]
  packages/client/test/reader.test.ts → apps/cli/test/runtime.test.ts

## Import Cycles
- None detected.

## Communities (211 total, 24 thin omitted)

### Community 0 - "server/package.json"
Cohesion: 0.07
Nodes (59): approvalAudit, pendingInputs, deviceCredentials, devices, agentEnum, answerChannelEnum, approvalAuditActionEnum, auditActorTypeEnum (+51 more)

### Community 1 - "commands/registry.ts"
Cohesion: 0.06
Nodes (56): AuthService, Pairing, availableCommands(), Choice, Command, commands, Context, execute() (+48 more)

### Community 2 - "src/tools.ts"
Cohesion: 0.05
Nodes (47): RFC-6750, RFC-9728, dependencies, @matka/core@workspace:*, @matka/protocol@workspace:*, @matka/services@workspace:*, @modelcontextprotocol/server@2.6.0, zod@^4 (+39 more)

### Community 3 - "CI Checks Workflow"
Cohesion: 0.06
Nodes (44): dependencies, @matka/design-tokens@workspace:*, @matka/welcome@workspace:*, react@19.3.1, react-dom@19.3.1, devDependencies, jsdom@^27, tailwindcss@^4.1.0 (+36 more)

### Community 4 - "scripts"
Cohesion: 0.08
Nodes (26): scripts, build, check, check:cli:package, check:desktop:native, db:down, db:generate, db:logs (+18 more)

### Community 5 - "Mobile Package Dev Dependencies"
Cohesion: 0.05
Nodes (50): dependencies, @clerk/nextjs@^7.15.3, @clerk/ui@^1.48.0, @matka/client@workspace:*, @matka/design-tokens@workspace:*, @matka/protocol@workspace:*, @matka/trpc@workspace:*, @matka/welcome@workspace:* (+42 more)

### Community 6 - "connection.ts"
Cohesion: 0.06
Nodes (36): name, runs-on, steps, timeout-minutes, env, EXPO_NO_TELEMETRY, NEXT_TELEMETRY_DISABLED, jobs (+28 more)

### Community 7 - "compilerOptions"
Cohesion: 0.12
Nodes (15): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+7 more)

### Community 8 - "mobile/package.json"
Cohesion: 0.03
Nodes (76): css, {
  cssToReactNativeRuntime,
}, { execFileSync }, { StyleSheet }, { getDefaultConfig }, { withNativeWind }, dependencies, expo@58.1.5 (+68 more)

### Community 9 - "server.ts"
Cohesion: 0.05
Nodes (53): dependencies, @matka/core@workspace:*, @matka/protocol@workspace:*, @matka/services@workspace:*, @trpc/client@^11, @trpc/server@^11, devDependencies, @types/node@^24 (+45 more)

### Community 10 - "expo"
Cohesion: 0.11
Nodes (17): allowBackup, blockedPermissions, package, expo, android, backgroundColor, ios, name (+9 more)

### Community 11 - "Uploader"
Cohesion: 0.22
Nodes (3): Job, Uploader, begin()

### Community 12 - "Web TypeScript Config"
Cohesion: 0.07
Nodes (32): POSTGRES_DB, POSTGRES_PASSWORD, POSTGRES_USER, REDIS_PASSWORD, interval, retries, start_period, test (+24 more)

### Community 13 - "Docker Compose Postgres"
Cohesion: 0.12
Nodes (18): devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports, ./theme.css, @types/node, typescript (+10 more)

### Community 14 - "Expo App Configuration"
Cohesion: 0.13
Nodes (18): devDependencies, react@19.3.1, @types/react@^19.3.0, typescript@~5.9.3, exports, react, @types/react, typescript (+10 more)

### Community 15 - "Services Package Manifest"
Cohesion: 0.06
Nodes (43): bin, matka, dependencies, ink@8.0.0, @matka/adapters@workspace:*, @matka/core@workspace:*, @matka/protocol@workspace:*, react@19.3.1 (+35 more)

### Community 16 - "server/package.json"
Cohesion: 0.05
Nodes (53): dependencies, @clerk/backend@^3.41.0, hono@^4, @hono/node-server@^1.19.0, @matka/core@workspace:*, @matka/db@workspace:*, @matka/logger@workspace:*, @matka/mcp@workspace:* (+45 more)

### Community 17 - "redaction.ts"
Cohesion: 0.07
Nodes (36): dependencies, winston@^3.19.0, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports, @types/node (+28 more)

### Community 18 - "manager.ts"
Cohesion: 0.08
Nodes (68): agents, allRuns(), attach(), ATTACH_USAGE, choose(), DAEMON_STOP_USAGE, daemonStatus(), daemonStop() (+60 more)

### Community 19 - "Design Tokens Package Manifest"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 20 - "Mobile Package Scripts"
Cohesion: 0.09
Nodes (27): dependencies, @matka/core@workspace:*, @matka/db@workspace:*, @matka/protocol@workspace:*, zod@^4, devDependencies, @types/node@^24, typescript@~5.9.3 (+19 more)

### Community 21 - "db/package.json"
Cohesion: 0.09
Nodes (25): devDependencies, drizzle-kit@^0.31.0, @types/node@^24, @types/pg@^8.15.0, typescript@~5.9.3, vitest@^4.0.0, exports, ./testing (+17 more)

### Community 22 - "daemon.ts"
Cohesion: 0.07
Nodes (39): runDaemon(), ActivityFeed, RemoteStep, Body, ClientFailure, createDaemonClient(), exchange(), Options (+31 more)

### Community 23 - "compilerOptions"
Cohesion: 0.22
Nodes (8): compilerOptions, jsx, outDir, rewriteRelativeImportExtensions, rootDir, extends, include, ../../tsconfig.base.json

### Community 24 - "Web Layout and Error Pages"
Cohesion: 0.15
Nodes (12): compilerOptions, exactOptionalPropertyTypes, module, noFallthroughCasesInSwitch, noImplicitOverride, noImplicitReturns, noUncheckedIndexedAccess, resolveJsonModule (+4 more)

### Community 25 - "ref_react"
Cohesion: 0.13
Nodes (20): react-native-safe-area-context@~5.11.1, @testing-library/react-native@^14.1.1, codeWords, Outcome, SignInScreen(), advance(), attempt(), begin() (+12 more)

### Community 26 - "v1/mcp.ts"
Cohesion: 0.04
Nodes (51): AGENTS_PATH, connectionInputSchema, connectionListSchema, ConnectionView, connectionViewSchema, CreateConnectionInput, createConnectionInputSchema, cursor (+43 more)

### Community 27 - "app.ts"
Cohesion: 0.20
Nodes (10): scripts, android, build, compat, dev, ios, lint, lint:fix (+2 more)

### Community 28 - "CLI Build TypeScript Config"
Cohesion: 0.20
Nodes (9): compilerOptions, jsx, module, moduleResolution, types, extends, include, ../../tsconfig.base.json (+1 more)

### Community 29 - "Metro and NativeWind Setup"
Cohesion: 0.22
Nodes (8): compilerOptions, jsx, module, moduleResolution, types, extends, include, ../../tsconfig.base.json

### Community 30 - "logs.test.ts"
Cohesion: 0.08
Nodes (21): BatchLink, DELAYED_AFTER, DeliveryOptions, Wait, isAlive(), LogOptions, batchRow, Body (+13 more)

### Community 31 - "Bench"
Cohesion: 0.14
Nodes (53): activatedSessions(), Bench, activateOneOfTwo(), asyncRewakeIdle(), asyncRewakeRacesUserInput(), asyncRewakeTimeout(), Claude, collected (+45 more)

### Community 32 - "ClaudeHost"
Cohesion: 0.19
Nodes (4): JsonProcess, ClaudeHost, hookToml(), openClaude()

### Community 33 - "device-auth.service.ts"
Cohesion: 0.21
Nodes (10): DeviceAuthConfig, DeviceAuthService, outcome, toDeviceView(), createDeviceCode(), createDeviceToken(), createUserCode(), digestSecret() (+2 more)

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
Cohesion: 0.21
Nodes (22): AuthRuntime, createAuthController(), PollRequest, createDeviceController(), createIngestionController(), createInterventionController(), Input, createMessageController() (+14 more)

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

### Community 50 - "producer.ts"
Cohesion: 0.21
Nodes (15): BatchJob, batchJobSchema, jobId(), queueFor(), QueueKind, queueKinds, queueNames, queuesOf() (+7 more)

### Community 51 - "db/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 61 - "lab/codex.ts"
Cohesion: 0.11
Nodes (52): isAlive(), sleep(), socketListener(), until(), activateOneOfTwo(), asyncStopHookDoesNotWake(), block, Client (+44 more)

### Community 62 - "db/src/index.ts"
Cohesion: 0.06
Nodes (37): dependencies, drizzle-orm@^0.44.0, pg@^8.16.0, connectDatabase(), ConnectDatabaseConfig, DatabaseHandle, DatabaseLogEvent, DatabaseLogger (+29 more)

### Community 63 - "answers.ts"
Cohesion: 0.11
Nodes (18): Api, Options, Renewal, Credentials, accountKey(), Problem, UploaderDeps, inDays() (+10 more)

### Community 64 - "Question.tsx"
Cohesion: 0.11
Nodes (53): sortQuestions(), useAccount(), useScreenResource(), useTimeLeft(), ActivityScreen(), Entry(), Device(), Devices() (+45 more)

### Community 65 - "device.model.ts"
Cohesion: 0.10
Nodes (22): activeCredential(), findActiveCredential(), findCredential(), insertCredential(), isCredentialActive(), isCredentialEnding(), isCredentialUnrevoked(), listActiveCredentials() (+14 more)

### Community 66 - "core/package.json"
Cohesion: 0.11
Nodes (21): dependencies, @matka/protocol@workspace:*, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports, ./tracking (+13 more)

### Community 67 - "mcp/world.ts"
Cohesion: 0.04
Nodes (52): asking(), device(), ask(), run(), decide, mailbox, mcpMessages, Message (+44 more)

### Community 68 - "v1/intervention.ts"
Cohesion: 0.05
Nodes (36): AgentQuestion, agentQuestionSchema, CancelReason, cancelReasonSchema, DeviceFrame, deviceFrameSchema, INTERVENTION_VERSION, InterventionDecision (+28 more)

### Community 69 - "protocol/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 70 - "app-error.ts"
Cohesion: 0.38
Nodes (7): AppError, AppErrorOptions, isOutage(), isUnexpected(), toAppError(), ErrorCode, errorMessages

### Community 71 - "protocol/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 72 - "lib/account.tsx"
Cohesion: 0.08
Nodes (44): @clerk/expo@^4.18.11, AccountLayout(), unstable_settings, AccountRoute(), label(), labels, TabsLayout(), Notice() (+36 more)

### Community 73 - "v1/dashboard.ts"
Cohesion: 0.05
Nodes (40): ACTIVITY_PATH, ActivityEntry, activityEntrySchema, ActivityInput, activityInputSchema, activityPageSchema, AuditEntry, auditEntrySchema (+32 more)

### Community 74 - "core/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 75 - "gate/package.json"
Cohesion: 0.06
Nodes (43): axe-core, esbuild, devDependencies, axe-core@^4, @clerk/backend@^3.41.0, esbuild@^0.28.2, fast-check@^4, @matka/adapters@workspace:* (+35 more)

### Community 76 - "core/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 77 - "events.ts"
Cohesion: 0.06
Nodes (43): hooks(), main, quote(), report, root, [target, wait = "0"], commands, Control (+35 more)

### Community 78 - "agent-probe/package.json"
Cohesion: 0.10
Nodes (24): dependencies, zod@^4, devDependencies, @types/node@^24, @types/ws@^8.18.2, typescript@~5.9.3, vitest@^4.0.0, ws@^8.23.4 (+16 more)

### Community 79 - "ref_node_child_process"
Cohesion: 0.04
Nodes (42): ingressDefaults, events(), { LogDelivery }, { LogStore, logAccount }, { Runs }, sharedRun(), soon, world() (+34 more)

### Community 80 - "sessions/Sessions.tsx"
Cohesion: 0.10
Nodes (30): device, enter(), press(), renderLive(), request, session, setup(), Step (+22 more)

### Community 81 - "tracking/index.ts"
Cohesion: 0.18
Nodes (14): Change, iso(), limits, Options, Run, RunEnd, RunListener, Session (+6 more)

### Community 82 - "lab/dashboard.ts"
Cohesion: 0.07
Nodes (26): actions(), approve(), args, ask(), Evidence, Journey, journeys, only (+18 more)

### Community 83 - "agent-probe/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 84 - "DeviceLink"
Cohesion: 0.14
Nodes (6): DeviceLink, isOlderServer(), reasonOf(), retryAfter(), credentials(), open()

### Community 85 - "agent-probe/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 86 - "setup.ts"
Cohesion: 0.07
Nodes (60): backupLine(), doctor(), nextSteps, setup(), SetupOptions, uninstall(), remoteLine(), StorageError (+52 more)

### Community 87 - "v1/local.ts"
Cohesion: 0.04
Nodes (53): Activity, activitySchema, agentSessionIdSchema, AgentStatus, change, ControlAction, controlActionSchema, DaemonMode (+45 more)

### Community 88 - "commands/sessions.ts"
Cohesion: 0.09
Nodes (51): block(), failures, messages(), pairingChanged(), Result, connections, remote(), terms() (+43 more)

### Community 89 - "v1/link.ts"
Cohesion: 0.05
Nodes (37): decideInputSchema, registerRequestSchema, registerResponseSchema, actorSchema, Command, COMMAND_DISPATCH_CHANNEL, COMMAND_OUTBOX_CHANNEL, CommandNotice (+29 more)

### Community 90 - "buildHarness"
Cohesion: 0.06
Nodes (36): attachShutdown(), defaultDeps, listen(), ServerRuntimeDeps, startServer(), ClerkConfig, connect(), createClerkOAuthClients() (+28 more)

### Community 91 - "gate/src/main.ts"
Cohesion: 0.08
Nodes (25): fingerprint(), Batch, batchSize, build, children, chosen, goal, idsFile (+17 more)

### Community 92 - "adapters/package.json"
Cohesion: 0.11
Nodes (22): dependencies, @matka/protocol@workspace:*, zod@^4, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports (+14 more)

### Community 93 - "words.ts"
Cohesion: 0.07
Nodes (21): agentNames, auditWords, choose(), chosen(), decisionNotes, endWords, formats, kindWords (+13 more)

### Community 94 - "dashboard.test.tsx"
Cohesion: 0.13
Nodes (13): Activity(), outcomes, what(), ActivityPage(), metadata, readView(), View, ask (+5 more)

### Community 95 - "ref_node_fs"
Cohesion: 0.04
Nodes (55): Behavior, Experiment, firstPayloads(), HookRecord, Json, labRoot, REAL, runLab() (+47 more)

### Community 96 - "Outbox"
Cohesion: 0.13
Nodes (6): withdrawAll(), Outbox, outboxPath(), Sharing, open(), outboxScenario()

### Community 97 - "ingestion.ts"
Cohesion: 0.06
Nodes (30): EndRunRequest, endRunRequestSchema, EndRunResponse, endRunResponseSchema, follows(), INGEST_VERSION, ingestHttpStatus, IngestRequest (+22 more)

### Community 98 - "src/intervention.ts"
Cohesion: 0.05
Nodes (57): agent(), Adapter, blockPrompt(), Capabilities, common, createNormalizer(), HookRegistration, Ignored (+49 more)

### Community 99 - "mcp-connection.service.ts"
Cohesion: 0.12
Nodes (12): ADR-0001, RFC-8252, Assignment, atProvider(), knownScopes(), McpConnectionService, McpOptions, redirectUris (+4 more)

### Community 100 - "design-tokens/src/index.ts"
Cohesion: 0.33
Nodes (7): colors, motion, nativeTheme, panelWidth, radii, typeSize, unit

### Community 101 - "mcp-connection.model.ts"
Cohesion: 0.08
Nodes (21): before(), Page, Position, position, listAudit(), AssignmentRow, endedConnection(), listConnections() (+13 more)

### Community 102 - "worker/package.json"
Cohesion: 0.08
Nodes (32): dependencies, @matka/core@workspace:*, @matka/db@workspace:*, @matka/logger@workspace:*, @matka/protocol@workspace:*, @matka/queue@workspace:*, @matka/services@workspace:*, zod@^4 (+24 more)

### Community 103 - "adapters/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 104 - "adapters/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 105 - "device-socket.ts"
Cohesion: 0.08
Nodes (33): mcpAuth(), line(), linkDefaults, LinkServices, messageLimit(), Peer, Speaker, speakLegacy() (+25 more)

### Community 106 - "queue/src/index.ts"
Cohesion: 0.13
Nodes (16): CommandProducer, commandQueueNames, CommandQueueOptions, CommandWorkerOptions, CommandWorkers, refusalOf(), submissionId(), SubmissionState (+8 more)

### Community 107 - "Session.tsx"
Cohesion: 0.19
Nodes (21): ActivityView(), Events(), Place(), Questions(), useAnswered(), useResource(), final, Follow() (+13 more)

### Community 108 - "client/package.json"
Cohesion: 0.09
Nodes (26): dependencies, @matka/protocol@workspace:*, @matka/trpc@workspace:*, @xterm/headless@6.0.0, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0 (+18 more)

### Community 109 - "RemoteAnswers"
Cohesion: 0.06
Nodes (26): connectionOf(), isOffer(), RemoteAnswers, CodexThreads, codexThreads(), connected(), controlSocket(), idle() (+18 more)

### Community 110 - "queue/package.json"
Cohesion: 0.13
Nodes (19): dependencies, bullmq@6.9.2, ioredis@6.2.0, @matka/protocol@workspace:*, zod@^4, devDependencies, @types/node@^24, typescript@~5.9.3 (+11 more)

### Community 111 - "client/src/terminal.ts"
Cohesion: 0.09
Nodes (13): gapWords, hex(), indexed(), Item, Output, OutputLine, OutputStream, palette (+5 more)

### Community 112 - "intervention.model.ts"
Cohesion: 0.09
Nodes (9): AuditRow, cancellation, details, fate, getIntervention(), isOpen, listInterventions(), selectDetails() (+1 more)

### Community 113 - "Matka"
Cohesion: 0.37
Nodes (6): matkaTracksOnlyA(), slowCloudSharesOnlyA(), cloudJourney(), matkaSetupNeedsReview(), matkaTracksOnlyA(), Matka

### Community 114 - "families/delivery.ts"
Cohesion: 0.15
Nodes (31): connectSocket(), until(), askInput(), bash(), spoken(), setup(), open(), fast-check (+23 more)

### Community 115 - "lab/mcp.ts"
Cohesion: 0.08
Nodes (24): idle(), agents, args, ask(), audit(), bridges, Connected, Evidence (+16 more)

### Community 116 - "LogStore"
Cohesion: 0.12
Nodes (4): bodyLength(), LogStore, transaction(), started()

### Community 117 - "PendingBytes"
Cohesion: 0.18
Nodes (5): PendingBytes, BatchProducer, BatchWorkers, NotYet, queue()

### Community 118 - "session.service.ts"
Cohesion: 0.11
Nodes (26): decisionOf(), metadataSchema, needsPerson(), reasonOf(), requestOf(), scopeOf(), stateOf(), Target (+18 more)

### Community 119 - "v1/terminal.ts"
Cohesion: 0.07
Nodes (24): afterRecord(), count, encoder, LogSettings, logSettingsSchema, MAX_LOG_TEXT, MAX_TERMINAL_RECORDS, MAX_TERMINAL_TEXT (+16 more)

### Community 120 - "auth/store.ts"
Cohesion: 0.11
Nodes (14): Config, configSchema, credentialsSchema, origin, Store, assertPrivate(), checkPrivateDirectory(), windows (+6 more)

### Community 121 - "AccountPage.tsx"
Cohesion: 0.13
Nodes (30): AccountPage(), CenteredPage(), NotConfigured(), pages, Agents(), AgentsPage(), metadata, ActivateDevice() (+22 more)

### Community 122 - "v1/batch.ts"
Cohesion: 0.07
Nodes (29): Batch, BATCH_VERSION, BatchKind, batchKindSchema, BatchRejection, batchRejectionSchema, BatchReply, batchReplySchema (+21 more)

### Community 123 - "expo-router"
Cohesion: 0.29
Nodes (6): ActivityRoute(), OutputRoute(), QuestionRoute(), SessionRoute(), NotFound(), expo-router

### Community 124 - "fleet.ts"
Cohesion: 0.06
Nodes (40): expected(), add(), Agent, answer(), began, CLAUDES, clock(), closing (+32 more)

### Community 125 - "Intervention.tsx"
Cohesion: 0.27
Nodes (11): ControlProps, Controls(), Intervention(), Message(), Permission(), Question(), Questions(), TextArea() (+3 more)

### Community 126 - "services/src/auth.ts"
Cohesion: 0.08
Nodes (15): AuthService, Delivery, Page, Services, WRITES_PER_MINUTE, HumanPrincipal, HumanVerifier, OAuthVerifier (+7 more)

### Community 127 - "Health.tsx"
Cohesion: 0.19
Nodes (4): root, client, Health(), Page()

### Community 128 - "real.ts"
Cohesion: 0.09
Nodes (39): api, approving(), began, bridges, check(), [, claims = ""], complete(), content() (+31 more)

### Community 130 - "ref_matka_logger"
Cohesion: 0.16
Nodes (21): AppOptions, createMcpController(), createTrpcController(), classify(), errorHandler(), frameworkCodes, logUnexpected(), responses (+13 more)

### Community 131 - "launch.ts"
Cohesion: 0.08
Nodes (24): binary, Command, direct(), events, failed, file, isolated(), node (+16 more)

### Community 132 - "intervention.service.ts"
Cohesion: 0.12
Nodes (8): CommandService, DeviceService, InterventionService, storedKind(), toStoredRequest(), DevicePrincipal, publish(), questionChange()

### Community 133 - "cli-package.mjs"
Cohesion: 0.29
Nodes (12): backgroundWorks(), folder(), internal, offline(), online(), pack(), read(), readable() (+4 more)

### Community 134 - "mobile.ts"
Cohesion: 0.07
Nodes (23): actions(), args, ask(), Evidence, Journey, journeys, only, opened (+15 more)

### Community 135 - "gate/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, jsx, lib, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 136 - "package.json"
Cohesion: 0.15
Nodes (17): devDependencies, eslint@^10.17.0, prettier@^3.7.0, turbo@2.11.17, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, @types/node (+9 more)

### Community 137 - "layout.tsx"
Cohesion: 0.24
Nodes (5): ErrorPage(), GlobalError(), metadata, theme, viewport

### Community 138 - "batch.service.ts"
Cohesion: 0.10
Nodes (25): batchDigest(), BatchOutcome, BatchService, Content, entryId(), isWithdrawn(), ReadBatch, readBatch() (+17 more)

### Community 139 - "ingestion-cli.integration.test.ts"
Cohesion: 0.27
Nodes (7): Agent, daemon(), fixtures, hook(), listen(), pair(), start()

### Community 140 - "link/connection.ts"
Cohesion: 0.09
Nodes (17): account(), linkDefaults, LinkListener, LinkTimings, Outgoing, priority, Reason, results (+9 more)

### Community 141 - "web.ts"
Cohesion: 0.04
Nodes (47): failing, failures, family, [name, seedText, countText, file], passed, [seed, count], started, access (+39 more)

### Community 142 - "answers.ts"
Cohesion: 0.15
Nodes (17): ApiError, ApiFailure, createApi(), call(), readBounded(), retryAfter(), DaemonApi, deliver() (+9 more)

### Community 143 - "sensitivity.ts"
Cohesion: 0.20
Nodes (10): docker(), startPostgres(), chosen, Defect, defects, only, results, root (+2 more)

### Community 144 - "session.model.ts"
Cohesion: 0.14
Nodes (19): findOwnedIntervention(), readableRun(), contains(), countOwnedEvents(), DeviceRun, endRunTracking(), getOwnedSession(), hasRun() (+11 more)

### Community 145 - "ref_node_path"
Cohesion: 0.11
Nodes (25): buildFor(), digests, download(), filesOf(), installedIn(), InstallOptions, installTmux(), compareVersions() (+17 more)

### Community 147 - "device-auth-request.model.ts"
Cohesion: 0.11
Nodes (10): acceptPoll(), DeviceAuthRequestRow, insertAuthRequest(), clock, seconds(), insertIntervention(), listUndelivered(), insertConnection() (+2 more)

### Community 148 - "InterventionBook"
Cohesion: 0.12
Nodes (6): Entry, InterventionBook, Verdict, add(), approve, shell

### Community 149 - "screens.test.tsx"
Cohesion: 0.19
Nodes (13): at(), event(), Fake, fakeApi(), fakeStream(), metrics, question(), session() (+5 more)

### Community 151 - "ref_matka_protocol"
Cohesion: 0.13
Nodes (25): AccessFields(), Choice(), Grant, Group(), scopes, smallestGrant, Targets, toggled() (+17 more)

### Community 152 - "families/protocol.ts"
Cohesion: 0.10
Nodes (18): agent, answered, command, fixtures, formats, frames, hook, mutation (+10 more)

### Community 153 - "src/agents.ts"
Cohesion: 0.17
Nodes (11): actions, agentActionText(), clientNames, connectionStates, isChange(), messageStates, outcomes, SetupStep (+3 more)

### Community 154 - "src/reader.ts"
Cohesion: 0.21
Nodes (16): answer(), receive(), Advice, Api, deadline(), isLimited(), isOutage(), isSignedOut() (+8 more)

### Community 155 - "tracking.test.ts"
Cohesion: 0.15
Nodes (9): end, observation(), prompt, resumed, send(), started, stop, tool (+1 more)

### Community 156 - "Signals"
Cohesion: 0.13
Nodes (8): digest(), isOpen(), MessageService, toView(), Listener, sessionChange(), Signals, Topic

### Community 157 - "eslint.config.js"
Cohesion: 0.29
Nodes (4): database, transport, typescript-eslint@^8.50.0, typescript-eslint

### Community 158 - "live.test.ts"
Cohesion: 0.13
Nodes (12): listen(), getTicket(), run(), LiveConnection, LiveOptions, LiveState, pause(), Ticket (+4 more)

### Community 159 - "auth/service.ts"
Cohesion: 0.20
Nodes (22): openBrowser(), activationPage(), cancelled(), createAuthService(), finish(), undo(), guarded(), login() (+14 more)

### Community 160 - "batch-ingress.ts"
Cohesion: 0.19
Nodes (11): createAuthRuntime(), About, accepted(), BatchIngress, BatchStore, Budget, directStore(), head() (+3 more)

### Community 162 - "reader.test.ts"
Cohesion: 0.25
Nodes (8): seen(), nothingRead, Reader, Reading, load, session, start(), unsubscribe

### Community 163 - "client/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 164 - "mcp/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 165 - "app.ts"
Cohesion: 0.14
Nodes (16): createApp(), createHttpServer(), limits, NodeHandler, withAccessLog(), notFoundHandler(), nodeTrace(), REQUEST_ID_HEADER (+8 more)

### Community 166 - "client/tsconfig.json"
Cohesion: 0.29
Nodes (6): compilerOptions, lib, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 167 - "ref_matka_logger"
Cohesion: 0.16
Nodes (6): configSchema, WorkerConfig, parsed, CommandRelay, startWorker(), env

### Community 168 - "mcp/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 169 - "Runs"
Cohesion: 0.20
Nodes (6): Gap, runCapture(), logsPath(), noteSize(), runManaged(), Runs

### Community 170 - "words.test.ts"
Cohesion: 0.25
Nodes (4): Page, ago(), messageProblem(), relative()

### Community 171 - "worker-containers.ts"
Cohesion: 0.09
Nodes (24): [agent, record], api, bridge, frames, installed, Observed, probe, Report (+16 more)

### Community 176 - "transcript.model.ts"
Cohesion: 0.11
Nodes (19): listDevicesByOwner(), activeConnection, assigned(), ownerOf(), readableDevice(), Reader, expireTerminalText(), getLogSettings() (+11 more)

### Community 177 - "ingestion.integration.test.ts"
Cohesion: 0.24
Nodes (6): at(), bodies, Body, event(), newRun(), statuses

### Community 178 - "machine.ts"
Cohesion: 0.13
Nodes (12): RemoteOptions, setup(), { createDaemonClient, DaemonError }, FakeThreads, fakeThreads(), fixtures, { handleHook }, machine() (+4 more)

### Community 179 - "lib.test.ts"
Cohesion: 0.28
Nodes (4): Load, Page, seq(), Timeline

### Community 180 - "web.ts"
Cohesion: 0.09
Nodes (20): access, change, Choice, create, inbox, layout, mcpBrowser, name (+12 more)

### Community 181 - "v1/live.ts"
Cohesion: 0.12
Nodes (13): signalSchema, LIVE_PROTOCOL, liveCloseCodes, LiveMessage, liveMessageSchema, LiveRequest, liveRequestSchema, MAX_LIVE_BYTES (+5 more)

### Community 182 - ".apply"
Cohesion: 0.29
Nodes (3): keyOf(), uuid(), world()

### Community 183 - "auth.test.ts"
Cohesion: 0.15
Nodes (13): AuthDeps, cleanups, device, me, pending, Reply, revoked, Seen (+5 more)

### Community 186 - "mcp-site.ts"
Cohesion: 0.11
Nodes (23): playwright-core, Api, clerkSite(), Site, Someone, pair(), chromiumPath(), clerk() (+15 more)

### Community 187 - "scripts"
Cohesion: 0.33
Nodes (6): scripts, build, lint, lint:fix, test, typecheck

### Community 188 - "ref_matka_services"
Cohesion: 0.29
Nodes (10): healthController, createLiveController(), createStreamController(), streamLimits, humanAuth(), allowedOrigin(), browserCors(), liveRoutes() (+2 more)

### Community 189 - "outbox.ts"
Cohesion: 0.23
Nodes (9): BlockReason, blockReasonSchema, NewEvent, outboxLimits, runRow, RunSummary, event(), start() (+1 more)

### Community 190 - "load.ts"
Cohesion: 0.20
Nodes (7): limits, out, report, root, seconds, times, percentiles()

### Community 191 - "clerk.test.ts"
Cohesion: 0.28
Nodes (8): encode(), instance, now(), other, settings, token(), verifier, withApp

### Community 192 - "worker/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 193 - "queue/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 194 - "worker/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 195 - "queue/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 196 - "commands/logs.ts"
Cohesion: 0.14
Nodes (25): amount(), captureId(), captureLine(), captureNotice, confirm(), environmentOf(), findCapture(), keep() (+17 more)

### Community 197 - "Activation"
Cohesion: 0.70
Nodes (5): Activation(), attempt(), decide(), lookup(), restart()

### Community 198 - "ref_matka_protocol"
Cohesion: 0.08
Nodes (39): Client, Harness, permission, question, at(), buildHarness(), pair(), review() (+31 more)

### Community 200 - "local/hook.ts"
Cohesion: 0.23
Nodes (11): describe(), handleHook(), HookOptions, HookOutput, problem(), readInput(), runHook(), withRun() (+3 more)

### Community 202 - "Coordinator"
Cohesion: 0.23
Nodes (5): Coordinator, strip(), connect(), standInSite(), AgentName

### Community 203 - ".home"
Cohesion: 0.28
Nodes (5): deliver(), files(), open(), snapshot(), cli()

### Community 206 - "ref_node_process"
Cohesion: 0.28
Nodes (4): rootEnv, packageDir, rootEnv, rootEnv

### Community 207 - "agents.test.tsx"
Cohesion: 0.28
Nodes (4): connection(), message, query(), setup()

### Community 208 - "load-mcp.ts"
Cohesion: 0.22
Nodes (6): limits, out, problems, report, seconds, times

### Community 210 - "batch"
Cohesion: 0.50
Nodes (4): batch(), lane(), save(), seedOf()

## Knowledge Gaps
- **42 isolated node(s):** `../../tsconfig.base.json`, `../../tsconfig.base.json`, `matka`, `../../tsconfig.base.json`, `expo/tsconfig.base` (+37 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 2016 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **24 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `typescript-eslint` connect `eslint.config.js` to `package.json`?**
  _High betweenness centrality (0.034) - this node is a cross-community bridge._
- **What connects `../../tsconfig.base.json`, `../../tsconfig.base.json`, `matka` to the rest of the system?**
  _42 weakly-connected nodes found - possible missing edges._
- **Should `server/package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.06846846846846846 - nodes in this community are weakly interconnected._
- **Why does `drizzle-orm` connect `server/package.json` to `device.model.ts`, `mcp-connection.model.ts`, `intervention.model.ts`, `transcript.model.ts`, `session.model.ts`, `device-auth-request.model.ts`, `db/package.json`, `db/src/index.ts`?**
  _High betweenness centrality (0.031) - this node is a cross-community bridge._
- **Should `commands/registry.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06044303797468355 - nodes in this community are weakly interconnected._
- **Why does `scripts` connect `scripts` to `package.json`?**
  _High betweenness centrality (0.030) - this node is a cross-community bridge._
- **Should `src/tools.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.050505050505050504 - nodes in this community are weakly interconnected._