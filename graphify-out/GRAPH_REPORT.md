# Graph Report - Matka  (2026-12-26)

## Corpus Check
- 557 files · ~411,823 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 13 file(s) not represented in the graph (top: (none) 6, .example 3, .css 3)

## Summary
- 5093 nodes · 12047 edges · 206 communities (183 shown, 23 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 505 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `a432801b`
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
- trpc/package.json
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
- until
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
- account.test.tsx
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
- sessions/Sessions.tsx
- lab/world.ts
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
- link.integration.test.ts
- intervention.model.ts
- Matka
- families/delivery.ts
- lab/mcp.ts
- LogStore
- PendingBytes
- session.service.ts
- v1/terminal.ts
- codex-thread.ts
- AccountPage.tsx
- v1/batch.ts
- expo-router
- fleet.ts
- Intervention.tsx
- mcp.service.ts
- Health.tsx
- real.ts
- SessionRegistry
- World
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
- app/_layout.tsx
- mcp-site.ts
- server.ts
- ref_node_path
- ConnectionPrincipal
- signals.ts
- InterventionBook
- screens.test.tsx
- Phone
- ref_matka_protocol
- Journal
- src/agents.ts
- src/reader.ts
- tracking.test.ts
- message.service.ts
- eslint.config.js
- client/src/index.ts
- auth/service.ts
- batch-ingress.ts
- reader.test.ts
- client/tsconfig.build.json
- mcp/tsconfig.build.json
- app.ts
- client/tsconfig.json
- ref_matka_logger
- mcp/tsconfig.json
- families/api.ts
- words.test.ts
- worker-containers.ts
- env.d.ts
- jest.setup.cjs
- engines
- transcript.model.ts
- ingestion.integration.test.ts
- intervention.service.ts
- lib.test.ts
- web.ts
- message.model.ts
- sharing.test.ts
- device.model.ts
- errors.test.ts
- interface.ts
- Stack
- scripts
- ref_matka_core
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
- scripts
- interventions.test.ts
- trpc/src/middleware/error.middleware.ts
- auth.router.ts
- exports

## God Nodes (most connected - your core abstractions)
1. `Bench` - 89 edges
2. `LogStore` - 65 edges
3. `until()` - 58 edges
4. `StorageError` - 55 edges
5. `RemoteAnswers` - 46 edges
6. `buildHarness()` - 42 edges
7. `Outbox` - 40 edges
8. `startDaemon()` - 38 edges
9. `DeviceLink` - 36 edges
10. `sleep()` - 35 edges

## Surprising Connections (you probably didn't know these)
- `submit()` --indirect_call--> `entry()`  [INFERRED]
  apps/cli/src/ui/use-command-activity.ts → packages/client/test/agents.test.ts
- `run()` --indirect_call--> `direct()`  [INFERRED]
  apps/cli/test/sessions.test.tsx → scripts/agent-probe/lab/launch.ts
- `bundle()` --indirect_call--> `entry()`  [INFERRED]
  scripts/gate/src/families/web.ts → packages/client/test/agents.test.ts
- `receive()` --indirect_call--> `deadline()`  [INFERRED]
  apps/cli/src/local/daemon.ts → packages/client/src/api.ts
- `start()` --indirect_call--> `seen()`  [INFERRED]
  packages/client/test/reader.test.ts → apps/cli/test/runtime.test.ts

## Import Cycles
- None detected.

## Communities (206 total, 23 thin omitted)

### Community 0 - "server/package.json"
Cohesion: 0.07
Nodes (60): approvalAudit, pendingInputs, deviceAuthRequests, deviceCredentials, devices, agentEnum, answerChannelEnum, approvalAuditActionEnum (+52 more)

### Community 1 - "commands/registry.ts"
Cohesion: 0.05
Nodes (66): Api, AuthService, Pairing, availableCommands(), Choice, Command, commands, Context (+58 more)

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
Nodes (77): css, {
  cssToReactNativeRuntime,
}, { execFileSync }, { StyleSheet }, { getDefaultConfig }, { withNativeWind }, dependencies, expo@58.1.5 (+69 more)

### Community 9 - "trpc/package.json"
Cohesion: 0.13
Nodes (21): dependencies, @matka/core@workspace:*, @matka/protocol@workspace:*, @matka/services@workspace:*, @trpc/client@^11, @trpc/server@^11, devDependencies, @types/node@^24 (+13 more)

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
Nodes (52): dependencies, @clerk/backend@^3.41.0, hono@^4, @hono/node-server@^1.19.0, @matka/core@workspace:*, @matka/db@workspace:*, @matka/logger@workspace:*, @matka/mcp@workspace:* (+44 more)

### Community 17 - "redaction.ts"
Cohesion: 0.07
Nodes (36): dependencies, winston@^3.19.0, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports, @types/node (+28 more)

### Community 18 - "manager.ts"
Cohesion: 0.07
Nodes (68): agents, allRuns(), attach(), ATTACH_USAGE, choose(), DAEMON_STOP_USAGE, daemonStatus(), daemonStop() (+60 more)

### Community 19 - "Design Tokens Package Manifest"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 20 - "Mobile Package Scripts"
Cohesion: 0.09
Nodes (27): dependencies, @matka/core@workspace:*, @matka/db@workspace:*, @matka/protocol@workspace:*, zod@^4, devDependencies, @types/node@^24, typescript@~5.9.3 (+19 more)

### Community 21 - "db/package.json"
Cohesion: 0.05
Nodes (37): rootEnv, packageDir, rootEnv, dependencies, drizzle-orm@^0.44.0, pg@^8.16.0, devDependencies, drizzle-kit@^0.31.0 (+29 more)

### Community 22 - "daemon.ts"
Cohesion: 0.07
Nodes (41): Config, configSchema, credentialsSchema, origin, Store, linkApi(), exchange(), bind() (+33 more)

### Community 23 - "compilerOptions"
Cohesion: 0.22
Nodes (8): compilerOptions, jsx, outDir, rewriteRelativeImportExtensions, rootDir, extends, include, ../../tsconfig.base.json

### Community 24 - "Web Layout and Error Pages"
Cohesion: 0.15
Nodes (12): compilerOptions, exactOptionalPropertyTypes, module, noFallthroughCasesInSwitch, noImplicitOverride, noImplicitReturns, noUncheckedIndexedAccess, resolveJsonModule (+4 more)

### Community 25 - "ref_react"
Cohesion: 0.15
Nodes (18): react-native-safe-area-context@~5.11.1, codeWords, Outcome, SignInScreen(), advance(), attempt(), begin(), sendFirstCode() (+10 more)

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
Cohesion: 0.06
Nodes (33): BatchLink, DELAYED_AFTER, DeliveryOptions, Wait, Gap, runCapture(), LogOptions, batchRow (+25 more)

### Community 31 - "Bench"
Cohesion: 0.13
Nodes (55): Bench, socketListener(), activateOneOfTwo(), asyncRewakeIdle(), asyncRewakeRacesUserInput(), asyncRewakeTimeout(), Claude, collected (+47 more)

### Community 32 - "until"
Cohesion: 0.09
Nodes (26): activatedSessions(), Behavior, Experiment, firstPayloads(), HookRecord, Json, JsonProcess, labRoot (+18 more)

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
Nodes (44): ApiErrorCode, apiErrorSchema, codePattern, decisionInputSchema, DecisionOutput, decisionOutputSchema, DEVICE_ACTIVATE_PATH, deviceCodeSchema (+36 more)

### Community 41 - "Services TypeScript Config"
Cohesion: 0.29
Nodes (6): compilerOptions, jsx, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 42 - "routes/index.ts"
Cohesion: 0.22
Nodes (24): AuthRuntime, createDeviceController(), createIngestionController(), createInterventionController(), createMessageController(), deviceAuth(), mcpAuth(), check() (+16 more)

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
Cohesion: 0.12
Nodes (45): isAlive(), sleep(), activateOneOfTwo(), asyncStopHookDoesNotWake(), block, Client, configure(), field() (+37 more)

### Community 62 - "db/src/index.ts"
Cohesion: 0.08
Nodes (31): connectDatabase(), ConnectDatabaseConfig, DatabaseHandle, DatabaseLogEvent, DatabaseLogger, MatkaDatabase, poolOptions(), validateRetryConfig() (+23 more)

### Community 63 - "answers.ts"
Cohesion: 0.08
Nodes (24): Options, Renewal, Credentials, connectionOf(), endReasons, Grant, Question, RemoteOptions (+16 more)

### Community 64 - "Question.tsx"
Cohesion: 0.11
Nodes (47): useAccount(), useScreenResource(), useTimeLeft(), Account(), Info(), Device(), Devices(), Inbox() (+39 more)

### Community 65 - "device.model.ts"
Cohesion: 0.07
Nodes (23): acceptPoll(), DeviceAuthRequestRow, insertAuthRequest(), activeCredential(), findActiveCredential(), findCredential(), insertCredential(), isCredentialActive() (+15 more)

### Community 66 - "core/package.json"
Cohesion: 0.11
Nodes (21): dependencies, @matka/protocol@workspace:*, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports, ./tracking (+13 more)

### Community 67 - "mcp/world.ts"
Cohesion: 0.05
Nodes (39): audiences, credential, Issued, lifecycle, mcpOAuth, scopes, token, assigning (+31 more)

### Community 68 - "v1/intervention.ts"
Cohesion: 0.05
Nodes (35): AgentQuestion, agentQuestionSchema, CancelReason, DeviceFrame, deviceFrameSchema, INTERVENTION_VERSION, InterventionDecision, InterventionKind (+27 more)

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
Cohesion: 0.11
Nodes (28): AccountLayout(), unstable_settings, label(), labels, TabsLayout(), stackStyle, Account, AccountContext (+20 more)

### Community 73 - "v1/dashboard.ts"
Cohesion: 0.05
Nodes (38): ACTIVITY_PATH, AuditEntry, auditEntrySchema, auditListInputSchema, auditPageSchema, cursor, DecideInput, decideInputSchema (+30 more)

### Community 74 - "core/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 75 - "gate/package.json"
Cohesion: 0.06
Nodes (40): axe-core, esbuild, devDependencies, axe-core@^4, @clerk/backend@^3.41.0, esbuild@^0.28.2, fast-check@^4, @matka/adapters@workspace:* (+32 more)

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
Cohesion: 0.08
Nodes (26): listenToWorkers(), events(), { LogDelivery }, { LogStore, logAccount }, { Runs }, sharedRun(), soon, world() (+18 more)

### Community 80 - "account.test.tsx"
Cohesion: 0.22
Nodes (10): device, enter(), press(), request, session, Device(), DeviceList(), Devices() (+2 more)

### Community 81 - "tracking/index.ts"
Cohesion: 0.21
Nodes (11): Entry, Verdict, Change, iso(), limits, Options, Run, RunEnd (+3 more)

### Community 82 - "lab/dashboard.ts"
Cohesion: 0.07
Nodes (26): actions(), approve(), args, ask(), Evidence, Journey, journeys, only (+18 more)

### Community 83 - "agent-probe/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 84 - "DeviceLink"
Cohesion: 0.10
Nodes (13): DaemonApi, deliver(), idFrom(), outcomeOf(), refusals, sha256(), DeviceLink, isOlderServer() (+5 more)

### Community 85 - "agent-probe/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 86 - "setup.ts"
Cohesion: 0.06
Nodes (63): backupLine(), doctor(), nextSteps, runDaemon(), setup(), SetupOptions, uninstall(), defaultDirectory() (+55 more)

### Community 87 - "v1/local.ts"
Cohesion: 0.04
Nodes (53): Activity, activitySchema, agentSessionIdSchema, AgentStatus, change, ControlAction, controlActionSchema, DaemonMode (+45 more)

### Community 88 - "commands/sessions.ts"
Cohesion: 0.07
Nodes (60): messages(), pairingChanged(), Result, connections, remote(), remoteLine(), terms(), choose() (+52 more)

### Community 89 - "v1/link.ts"
Cohesion: 0.05
Nodes (36): MAX_OPEN_INTERVENTIONS, registerResponseSchema, actorSchema, Command, COMMAND_DISPATCH_CHANNEL, COMMAND_OUTBOX_CHANNEL, CommandNotice, commandNoticeSchema (+28 more)

### Community 90 - "buildHarness"
Cohesion: 0.06
Nodes (37): createAuthRuntime(), attachShutdown(), defaultDeps, listen(), ServerRuntimeDeps, startServer(), ClerkConfig, connect() (+29 more)

### Community 91 - "gate/src/main.ts"
Cohesion: 0.07
Nodes (29): fingerprint(), Batch, batch(), batchSize, build, children, chosen, goal (+21 more)

### Community 92 - "adapters/package.json"
Cohesion: 0.11
Nodes (22): dependencies, @matka/protocol@workspace:*, zod@^4, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports (+14 more)

### Community 93 - "words.ts"
Cohesion: 0.08
Nodes (17): agentNames, auditWords, decisionNotes, endWords, formats, kindWords, offerWords, promptNotes (+9 more)

### Community 94 - "sessions/Sessions.tsx"
Cohesion: 0.10
Nodes (22): ask, fetched, machine, noMessages, now, setup(), shell, summary (+14 more)

### Community 95 - "lab/world.ts"
Cohesion: 0.07
Nodes (24): ClaudeHost, hookToml(), Json, ModelRequest, sse(), startModel(), Step, bench (+16 more)

### Community 96 - "Outbox"
Cohesion: 0.12
Nodes (6): withdrawAll(), Outbox, outboxPath(), Sharing, open(), outboxScenario()

### Community 97 - "ingestion.ts"
Cohesion: 0.06
Nodes (30): EndRunRequest, endRunRequestSchema, EndRunResponse, endRunResponseSchema, follows(), INGEST_VERSION, ingestHttpStatus, IngestRequest (+22 more)

### Community 98 - "src/intervention.ts"
Cohesion: 0.05
Nodes (56): Adapter, blockPrompt(), Capabilities, common, createNormalizer(), HookRegistration, Ignored, Meaning (+48 more)

### Community 99 - "mcp-connection.service.ts"
Cohesion: 0.10
Nodes (18): ADR-0001, RFC-8252, AuthService, Assignment, atProvider(), knownScopes(), McpConnectionService, McpOptions (+10 more)

### Community 100 - "design-tokens/src/index.ts"
Cohesion: 0.33
Nodes (7): colors, motion, nativeTheme, panelWidth, radii, typeSize, unit

### Community 101 - "mcp-connection.model.ts"
Cohesion: 0.10
Nodes (10): AssignmentRow, endedConnection(), listConnections(), lockActiveConnection(), McpAuditDetails, McpConnectionRow, owned(), OwnedConnection (+2 more)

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
Cohesion: 0.13
Nodes (23): line(), linkDefaults, LinkServices, messageLimit(), Peer, Speaker, speakLegacy(), speakLink() (+15 more)

### Community 106 - "queue/src/index.ts"
Cohesion: 0.13
Nodes (16): CommandProducer, commandQueueNames, CommandQueueOptions, CommandWorkerOptions, CommandWorkers, refusalOf(), submissionId(), SubmissionState (+8 more)

### Community 107 - "Session.tsx"
Cohesion: 0.16
Nodes (23): ActivityView(), outcomes, what(), useAnswered(), Listener, Live, LiveContext, LiveStatus() (+15 more)

### Community 108 - "client/package.json"
Cohesion: 0.11
Nodes (22): dependencies, @matka/protocol@workspace:*, @matka/trpc@workspace:*, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports (+14 more)

### Community 110 - "queue/package.json"
Cohesion: 0.13
Nodes (19): dependencies, bullmq@6.9.2, ioredis@6.2.0, @matka/protocol@workspace:*, zod@^4, devDependencies, @types/node@^24, typescript@~5.9.3 (+11 more)

### Community 111 - "link.integration.test.ts"
Cohesion: 0.07
Nodes (19): connect(), Command, linkSocket(), approve, connect(), Server, [agent, record], api (+11 more)

### Community 112 - "intervention.model.ts"
Cohesion: 0.07
Nodes (43): before(), Page, Position, position, AuditRow, cancellation, cancelWaiting(), countOpenInterventions() (+35 more)

### Community 113 - "Matka"
Cohesion: 0.37
Nodes (6): matkaTracksOnlyA(), slowCloudSharesOnlyA(), cloudJourney(), matkaSetupNeedsReview(), matkaTracksOnlyA(), Matka

### Community 114 - "families/delivery.ts"
Cohesion: 0.10
Nodes (38): setup(), connectSocket(), until(), askInput(), bash(), { createDaemonClient, DaemonError }, FakeThreads, fakeThreads() (+30 more)

### Community 115 - "lab/mcp.ts"
Cohesion: 0.07
Nodes (27): Answer, Call, Coordinator, Json, Setup, strip(), agents, args (+19 more)

### Community 116 - "LogStore"
Cohesion: 0.07
Nodes (9): LogDelivery, Receiver, isAlive(), TerminalLogs, bodyLength(), digestOf(), LogStore, StoredBatch (+1 more)

### Community 117 - "PendingBytes"
Cohesion: 0.18
Nodes (5): PendingBytes, BatchProducer, BatchWorkers, NotYet, queue()

### Community 118 - "session.service.ts"
Cohesion: 0.11
Nodes (18): readEntry(), payloadSchema, SessionService, toBody(), toMachine(), toSummary(), toTimeline(), TerminalService (+10 more)

### Community 119 - "v1/terminal.ts"
Cohesion: 0.08
Nodes (22): afterRecord(), count, encoder, LogSettings, logSettingsSchema, MAX_TERMINAL_RECORDS, MAX_TERMINAL_TEXT, place (+14 more)

### Community 120 - "codex-thread.ts"
Cohesion: 0.11
Nodes (21): CodexThreads, codexThreads(), connected(), controlSocket(), idle(), itemsSchema, MessageFate, ownSocket() (+13 more)

### Community 121 - "AccountPage.tsx"
Cohesion: 0.12
Nodes (31): AccountPage(), CenteredPage(), NotConfigured(), pages, Activity(), ActivityPage(), metadata, Agents() (+23 more)

### Community 122 - "v1/batch.ts"
Cohesion: 0.09
Nodes (21): Batch, BATCH_VERSION, BatchKind, batchKindSchema, BatchRejection, batchRejectionSchema, BatchReply, batchReplySchema (+13 more)

### Community 123 - "expo-router"
Cohesion: 0.29
Nodes (6): QuestionRoute(), SessionRoute(), NotFound(), latest(), QuestionScreen(), expo-router

### Community 124 - "fleet.ts"
Cohesion: 0.07
Nodes (37): expected(), add(), Agent, answer(), began, CLAUDES, clock(), closing (+29 more)

### Community 125 - "Intervention.tsx"
Cohesion: 0.26
Nodes (13): ControlProps, Controls(), Intervention(), Message(), Permission(), Question(), Questions(), TextArea() (+5 more)

### Community 126 - "mcp.service.ts"
Cohesion: 0.24
Nodes (4): Page, Services, WRITES_PER_MINUTE, RateLimiter

### Community 127 - "Health.tsx"
Cohesion: 0.16
Nodes (6): root, client, Health(), Page(), streamUrl, trpcUrl

### Community 128 - "real.ts"
Cohesion: 0.09
Nodes (37): api, approving(), began, bridges, check(), [, claims = ""], complete(), content() (+29 more)

### Community 129 - "SessionRegistry"
Cohesion: 0.20
Nodes (3): keyOf(), SessionRegistry, TrackingError

### Community 130 - "World"
Cohesion: 0.16
Nodes (7): idle(), print(), ask(), pair(), session(), journey(), World

### Community 131 - "launch.ts"
Cohesion: 0.08
Nodes (24): binary, Command, direct(), events, failed, file, isolated(), node (+16 more)

### Community 132 - "intervention.service.ts"
Cohesion: 0.10
Nodes (6): CommandService, Submitted, DeviceService, InterventionService, DevicePrincipal, Signals

### Community 133 - "cli-package.mjs"
Cohesion: 0.29
Nodes (12): backgroundWorks(), folder(), internal, offline(), online(), pack(), read(), readable() (+4 more)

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

### Community 138 - "batch.service.ts"
Cohesion: 0.10
Nodes (23): batchDigest(), BatchOutcome, BatchService, Content, entryId(), isWithdrawn(), ReadBatch, readBatch() (+15 more)

### Community 139 - "ingestion-cli.integration.test.ts"
Cohesion: 0.25
Nodes (8): directStore(), Agent, daemon(), fixtures, hook(), listen(), pair(), start()

### Community 140 - "link/connection.ts"
Cohesion: 0.09
Nodes (18): account(), linkDefaults, LinkListener, LinkTimings, Outgoing, priority, Reason, results (+10 more)

### Community 141 - "web.ts"
Cohesion: 0.04
Nodes (66): fast-check, failing, failures, family, [name, seedText, countText, file], passed, [seed, count], started (+58 more)

### Community 142 - "app/_layout.tsx"
Cohesion: 0.18
Nodes (17): @clerk/expo@^4.18.11, AccountRoute(), Notice(), RootLayout(), Screens(), within(), Config, config (+9 more)

### Community 143 - "mcp-site.ts"
Cohesion: 0.10
Nodes (25): Api, Site, Someone, standInSite(), pair(), chromiumPath(), clerk(), createPerson() (+17 more)

### Community 144 - "server.ts"
Cohesion: 0.25
Nodes (11): HumanServices, TrpcContext, humanProcedure, publicProcedure, connectionRouter, deviceRouter, interventionRouter, messageRouter (+3 more)

### Community 145 - "ref_node_path"
Cohesion: 0.08
Nodes (24): ActivityFeed, daemonProcess(), fixtures, hook(), isolated(), main, matka(), Payload (+16 more)

### Community 147 - "signals.ts"
Cohesion: 0.29
Nodes (3): DeviceNotice, Listener, Topic

### Community 149 - "screens.test.tsx"
Cohesion: 0.18
Nodes (14): at(), event(), Fake, fakeApi(), fakeStream(), metrics, question(), session() (+6 more)

### Community 151 - "ref_matka_protocol"
Cohesion: 0.10
Nodes (22): AccessFields(), Choice(), Grant, Group(), scopes, smallestGrant, Targets, toggled() (+14 more)

### Community 152 - "Journal"
Cohesion: 0.24
Nodes (3): Journal, journalScenario(), uuid()

### Community 153 - "src/agents.ts"
Cohesion: 0.19
Nodes (10): actions, agentActionText(), clientNames, connectionStates, isChange(), messageStates, outcomes, SetupStep (+2 more)

### Community 154 - "src/reader.ts"
Cohesion: 0.21
Nodes (16): answer(), receive(), Advice, Api, deadline(), isLimited(), isOutage(), isSignedOut() (+8 more)

### Community 155 - "tracking.test.ts"
Cohesion: 0.15
Nodes (9): end, observation(), prompt, resumed, send(), started, stop, tool (+1 more)

### Community 156 - "message.service.ts"
Cohesion: 0.28
Nodes (4): digest(), isOpen(), MessageService, toView()

### Community 157 - "eslint.config.js"
Cohesion: 0.29
Nodes (4): database, transport, typescript-eslint@^8.50.0, typescript-eslint

### Community 158 - "client/src/index.ts"
Cohesion: 0.24
Nodes (6): eventData(), listen(), LiveOptions, LiveState, pause(), Page

### Community 159 - "auth/service.ts"
Cohesion: 0.08
Nodes (43): ApiError, ApiFailure, createApi(), call(), readBounded(), retryAfter(), openBrowser(), activationPage() (+35 more)

### Community 160 - "batch-ingress.ts"
Cohesion: 0.18
Nodes (10): About, accepted(), BatchIngress, BatchStore, Budget, head(), ingressDefaults, later() (+2 more)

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
Cohesion: 0.11
Nodes (22): AppOptions, createApp(), createMcpController(), limits, NodeHandler, withAccessLog(), classify(), errorHandler() (+14 more)

### Community 166 - "client/tsconfig.json"
Cohesion: 0.29
Nodes (6): compilerOptions, lib, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 167 - "ref_matka_logger"
Cohesion: 0.16
Nodes (6): configSchema, WorkerConfig, parsed, CommandRelay, startWorker(), env

### Community 168 - "mcp/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 169 - "families/api.ts"
Cohesion: 0.11
Nodes (17): asking(), device(), ask(), run(), asking(), access, Actor, actors (+9 more)

### Community 170 - "words.test.ts"
Cohesion: 0.33
Nodes (5): ago(), choose(), chosen(), messageProblem(), relative()

### Community 171 - "worker-containers.ts"
Cohesion: 0.18
Nodes (15): close, connected(), container(), deliver(), docker(), during(), exec, Machine (+7 more)

### Community 176 - "transcript.model.ts"
Cohesion: 0.15
Nodes (12): ownerOf(), expireTerminalText(), getLogSettings(), insertTerminalEntry(), isTerminal, removeTerminalText(), removeText(), source() (+4 more)

### Community 177 - "ingestion.integration.test.ts"
Cohesion: 0.24
Nodes (6): at(), bodies, Body, event(), newRun(), statuses

### Community 178 - "intervention.service.ts"
Cohesion: 0.22
Nodes (13): decisionOf(), Delivery, metadataSchema, needsPerson(), reasonOf(), requestOf(), scopeOf(), stateOf() (+5 more)

### Community 179 - "lib.test.ts"
Cohesion: 0.28
Nodes (4): Load, Page, seq(), Timeline

### Community 180 - "web.ts"
Cohesion: 0.09
Nodes (21): playwright-core, access, change, Choice, create, inbox, layout, mcpBrowser (+13 more)

### Community 181 - "message.model.ts"
Cohesion: 0.19
Nodes (6): getMessage(), isQueued, listMessages(), MessageDetails, selectMessages(), takeMessages()

### Community 182 - "sharing.test.ts"
Cohesion: 0.28
Nodes (7): categories, toBody(), toRunEvent(), done, opened, uuid(), world()

### Community 183 - "device.model.ts"
Cohesion: 0.14
Nodes (16): DeviceRow, findOwnedMachineId(), listDevicesByOwner(), lockDeviceForIngestion(), lockOwnedDevice(), markDeviceRevoked(), markDeviceSeen(), owned() (+8 more)

### Community 184 - "errors.test.ts"
Cohesion: 0.19
Nodes (7): createClient(), errorCode(), GetToken, MatkaClient, renewing(), AppRouter, router

### Community 186 - "Stack"
Cohesion: 0.22
Nodes (6): clerkSite(), assertFree(), docker(), freePort(), Stack, until()

### Community 187 - "scripts"
Cohesion: 0.33
Nodes (6): scripts, build, lint, lint:fix, test, typecheck

### Community 188 - "ref_matka_core"
Cohesion: 0.17
Nodes (18): createAuthController(), PollRequest, healthController, Input, createStreamController(), streamLimits, createTrpcController(), humanAuth() (+10 more)

### Community 189 - "outbox.ts"
Cohesion: 0.23
Nodes (8): BlockReason, blockReasonSchema, NewEvent, outboxLimits, runRow, RunSummary, event(), start()

### Community 190 - "load.ts"
Cohesion: 0.11
Nodes (13): limits, limits, out, problems, report, seconds, times, out (+5 more)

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
Cohesion: 0.12
Nodes (26): amount(), captureId(), captureLine(), captureNotice, confirm(), environmentOf(), findCapture(), keep() (+18 more)

### Community 197 - "Activation"
Cohesion: 0.70
Nodes (5): Activation(), attempt(), decide(), lookup(), restart()

### Community 198 - "ref_matka_protocol"
Cohesion: 0.07
Nodes (41): Client, Harness, permission, question, at(), buildHarness(), pair(), review() (+33 more)

### Community 200 - "scripts"
Cohesion: 0.33
Nodes (6): scripts, build, lint, lint:fix, test, typecheck

### Community 202 - "trpc/src/middleware/error.middleware.ts"
Cohesion: 0.50
Nodes (3): codes, mapErrors, toTrpcError()

### Community 204 - "exports"
Cohesion: 0.67
Nodes (3): exports, ./client, ./server

## Knowledge Gaps
- **42 isolated node(s):** `RFC-9728`, `RFC-6750`, `RFC-8252`, `ADR-0001`, `./tsconfig.json` (+37 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 1949 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **23 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `drizzle-orm` connect `server/package.json` to `device.model.ts`, `mcp-connection.model.ts`, `intervention.model.ts`, `transcript.model.ts`, `db/package.json`, `message.model.ts`, `device.model.ts`, `db/src/index.ts`?**
  _High betweenness centrality (0.035) - this node is a cross-community bridge._
- **What connects `RFC-9728`, `RFC-6750`, `RFC-8252` to the rest of the system?**
  _42 weakly-connected nodes found - possible missing edges._
- **Should `server/package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.06666666666666667 - nodes in this community are weakly interconnected._
- **Why does `next` connect `AccountPage.tsx` to `Mobile Package Dev Dependencies`, `lib/account.tsx`, `Session.tsx`, `account.test.tsx`, `Intervention.tsx`, `sessions/Sessions.tsx`, `Health.tsx`?**
  _High betweenness centrality (0.023) - this node is a cross-community bridge._
- **Should `commands/registry.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05393258426966292 - nodes in this community are weakly interconnected._
- **Should `src/tools.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.050505050505050504 - nodes in this community are weakly interconnected._
- **Should `CI Checks Workflow` be split into smaller, more focused modules?**
  _Cohesion score 0.05893719806763285 - nodes in this community are weakly interconnected._