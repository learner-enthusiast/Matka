# Graph Report - Matka  (2026-12-26)

## Corpus Check
- 547 files · ~384,752 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 11 file(s) not represented in the graph (top: (none) 4, .example 3, .css 3)

## Summary
- 4896 nodes · 11454 edges · 200 communities (177 shown, 23 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 438 edges (avg confidence: 0.85)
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
- auth/service.ts
- Question.tsx
- device.model.ts
- core/package.json
- ref_matka_protocol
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
- batches.integration.test.ts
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
- dashboard.test.tsx
- lab/codex.ts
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
- harness.ts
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
- Question.tsx
- request-id.middleware.ts
- Intervention.tsx
- mcp.service.ts
- Health.tsx
- agents.test.tsx
- SessionRegistry
- World
- mcp/protocol.ts
- intervention.service.ts
- cli-package.mjs
- mobile.ts
- gate/tsconfig.json
- package.json
- layout.tsx
- batch.service.ts
- ingestion-cli.integration.test.ts
- lab/hook.ts
- web.ts
- Coordinator
- sensitivity.ts
- jest.nativewind.cjs
- ref_vitest
- ConnectionPrincipal
- signals.ts
- InterventionBook
- screens.test.tsx
- Phone
- ref_matka_protocol
- ref_node_process
- src/agents.ts
- src/reader.ts
- tracking.test.ts
- message.service.ts
- eslint.config.js
- client/src/index.ts
- auth/service.ts
- ref_node_timers
- reader.test.ts
- client/tsconfig.build.json
- mcp/tsconfig.build.json
- routes/index.ts
- client/tsconfig.json
- ref_matka_logger
- mcp/tsconfig.json
- families/api.ts
- words.test.ts
- LogDelivery
- env.d.ts
- jest.setup.cjs
- engines
- transcript.model.ts
- ingestion.integration.test.ts
- ActivateDevice.tsx
- lib.test.ts
- ref_node_crypto
- logs/service.ts
- .apply
- device.model.ts
- Receiver
- interface.ts
- Stack
- scripts
- ref_matka_core
- TerminalService
- load.ts
- load-mcp.ts
- worker/tsconfig.build.json
- queue/tsconfig.build.json
- worker/tsconfig.json
- queue/tsconfig.json
- commands/logs.ts
- Activation
- parity.test.ts

## God Nodes (most connected - your core abstractions)
1. `Bench` - 83 edges
2. `LogStore` - 65 edges
3. `StorageError` - 55 edges
4. `until()` - 53 edges
5. `Outbox` - 40 edges
6. `RemoteAnswers` - 38 edges
7. `buildHarness()` - 38 edges
8. `startDaemon()` - 36 edges
9. `DeviceLink` - 35 edges
10. `Muted()` - 34 edges

## Surprising Connections (you probably didn't know these)
- `submit()` --indirect_call--> `entry()`  [INFERRED]
  apps/cli/src/ui/use-command-activity.ts → packages/client/test/agents.test.ts
- `run()` --indirect_call--> `direct()`  [INFERRED]
  apps/cli/test/sessions.test.tsx → scripts/agent-probe/lab/launch.ts
- `receive()` --indirect_call--> `deadline()`  [INFERRED]
  apps/cli/src/local/daemon.ts → packages/client/src/api.ts
- `start()` --indirect_call--> `seen()`  [INFERRED]
  packages/client/test/reader.test.ts → apps/cli/test/runtime.test.ts
- `openDelivery()` --calls--> `disposableDatabase()`  [EXTRACTED]
  scripts/gate/src/families/delivery.ts → apps/server/test/helpers/harness.ts

## Import Cycles
- None detected.

## Communities (200 total, 23 thin omitted)

### Community 0 - "server/package.json"
Cohesion: 0.07
Nodes (60): approvalAudit, pendingInputs, deviceCredentials, devices, agentEnum, answerChannelEnum, approvalAuditActionEnum, auditActorTypeEnum (+52 more)

### Community 1 - "commands/registry.ts"
Cohesion: 0.06
Nodes (64): AuthService, Pairing, READ_AT_ONCE, availableCommands(), Choice, Command, commands, Context (+56 more)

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
Nodes (49): dependencies, @clerk/nextjs@^7.15.3, @clerk/ui@^1.48.0, @matka/client@workspace:*, @matka/design-tokens@workspace:*, @matka/protocol@workspace:*, @matka/trpc@workspace:*, @matka/welcome@workspace:* (+41 more)

### Community 6 - "connection.ts"
Cohesion: 0.06
Nodes (36): name, runs-on, steps, timeout-minutes, env, EXPO_NO_TELEMETRY, NEXT_TELEMETRY_DISABLED, jobs (+28 more)

### Community 7 - "compilerOptions"
Cohesion: 0.12
Nodes (15): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+7 more)

### Community 8 - "mobile/package.json"
Cohesion: 0.04
Nodes (69): { getDefaultConfig }, { withNativeWind }, dependencies, expo@58.1.5, expo-constants@~58.0.16, @expo/dom-webview@~58.0.2, expo-linking@~58.0.18, expo-secure-store@~58.0.4 (+61 more)

### Community 9 - "server.ts"
Cohesion: 0.05
Nodes (51): dependencies, @matka/core@workspace:*, @matka/protocol@workspace:*, @matka/services@workspace:*, @trpc/client@^11, @trpc/server@^11, devDependencies, @types/node@^24 (+43 more)

### Community 10 - "expo"
Cohesion: 0.11
Nodes (17): allowBackup, blockedPermissions, package, expo, android, backgroundColor, ios, name (+9 more)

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
Cohesion: 0.09
Nodes (44): defaultDirectory(), isAlive(), args, start(), runManaged(), attachTo(), builtEntry(), Detached (+36 more)

### Community 19 - "Design Tokens Package Manifest"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 20 - "Mobile Package Scripts"
Cohesion: 0.09
Nodes (27): dependencies, @matka/core@workspace:*, @matka/db@workspace:*, @matka/protocol@workspace:*, zod@^4, devDependencies, @types/node@^24, typescript@~5.9.3 (+19 more)

### Community 21 - "db/package.json"
Cohesion: 0.08
Nodes (28): dependencies, drizzle-orm@^0.44.0, pg@^8.16.0, devDependencies, drizzle-kit@^0.31.0, @types/node@^24, @types/pg@^8.15.0, typescript@~5.9.3 (+20 more)

### Community 22 - "daemon.ts"
Cohesion: 0.06
Nodes (55): Config, configSchema, credentialsSchema, origin, Store, linkApi(), Body, ClientFailure (+47 more)

### Community 23 - "compilerOptions"
Cohesion: 0.22
Nodes (8): compilerOptions, jsx, outDir, rewriteRelativeImportExtensions, rootDir, extends, include, ../../tsconfig.base.json

### Community 24 - "Web Layout and Error Pages"
Cohesion: 0.15
Nodes (12): compilerOptions, exactOptionalPropertyTypes, module, noFallthroughCasesInSwitch, noImplicitOverride, noImplicitReturns, noUncheckedIndexedAccess, resolveJsonModule (+4 more)

### Community 25 - "ref_react"
Cohesion: 0.13
Nodes (21): react-native-safe-area-context@~5.11.1, @testing-library/react-native@^14.1.1, codeWords, Outcome, SignInScreen(), advance(), attempt(), begin() (+13 more)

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
Cohesion: 0.07
Nodes (29): DELAYED_AFTER, DeliveryOptions, Wait, Gap, LogOptions, batchRow, Body, bodyLength() (+21 more)

### Community 31 - "Bench"
Cohesion: 0.14
Nodes (50): activatedSessions(), Bench, activateOneOfTwo(), asyncRewakeIdle(), asyncRewakeRacesUserInput(), asyncRewakeTimeout(), Claude, collected (+42 more)

### Community 32 - "ClaudeHost"
Cohesion: 0.18
Nodes (4): JsonProcess, ClaudeHost, events, openClaude()

### Community 33 - "device-auth.service.ts"
Cohesion: 0.14
Nodes (11): DeviceAuthConfig, DeviceAuthService, outcome, DeviceService, toDeviceView(), createDeviceCode(), createDeviceToken(), createUserCode() (+3 more)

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
Cohesion: 0.21
Nodes (21): createAuthController(), PollRequest, createDeviceController(), createIngestionController(), createInterventionController(), Input, createMessageController(), deviceAuth() (+13 more)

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
Cohesion: 0.15
Nodes (34): sleep(), until(), activateOneOfTwo(), asyncStopHookDoesNotWake(), Client, field(), decision(), directSandboxedSocket() (+26 more)

### Community 62 - "db/src/index.ts"
Cohesion: 0.08
Nodes (28): connectDatabase(), ConnectDatabaseConfig, DatabaseHandle, DatabaseLogEvent, DatabaseLogger, MatkaDatabase, poolOptions(), validateRetryConfig() (+20 more)

### Community 63 - "auth/service.ts"
Cohesion: 0.05
Nodes (51): Api, ApiError, ApiFailure, createApi(), call(), readBounded(), retryAfter(), Credentials (+43 more)

### Community 64 - "Question.tsx"
Cohesion: 0.13
Nodes (37): useAccount(), useScreenResource(), useTimeLeft(), Account(), Info(), Device(), Devices(), Inbox() (+29 more)

### Community 65 - "device.model.ts"
Cohesion: 0.07
Nodes (23): acceptPoll(), DeviceAuthRequestRow, insertAuthRequest(), activeCredential(), findActiveCredential(), insertCredential(), isCredentialActive(), isCredentialUnrevoked() (+15 more)

### Community 66 - "core/package.json"
Cohesion: 0.11
Nodes (21): dependencies, @matka/protocol@workspace:*, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports, ./tracking (+13 more)

### Community 67 - "ref_matka_protocol"
Cohesion: 0.05
Nodes (57): asking(), device(), ask(), run(), permission, allScopes, Claims, connectAgent() (+49 more)

### Community 68 - "v1/intervention.ts"
Cohesion: 0.05
Nodes (34): AgentQuestion, agentQuestionSchema, CancelReason, DeviceFrame, deviceFrameSchema, INTERVENTION_VERSION, InterventionDecision, interventionDecisionSchema (+26 more)

### Community 69 - "protocol/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 70 - "app-error.ts"
Cohesion: 0.47
Nodes (5): AppError, AppErrorOptions, toAppError(), ErrorCode, errorMessages

### Community 71 - "protocol/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 72 - "lib/account.tsx"
Cohesion: 0.09
Nodes (41): @clerk/expo@^4.18.11, AccountLayout(), unstable_settings, AccountRoute(), label(), labels, TabsLayout(), Notice() (+33 more)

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

### Community 79 - "batches.integration.test.ts"
Cohesion: 0.09
Nodes (25): About, accepted(), BatchIngress, BatchStore, Budget, head(), ingressDefaults, later() (+17 more)

### Community 80 - "account.test.tsx"
Cohesion: 0.19
Nodes (11): device, enter(), press(), request, session, Device(), DeviceList(), Devices() (+3 more)

### Community 81 - "tracking/index.ts"
Cohesion: 0.15
Nodes (16): Entry, Verdict, Change, iso(), limits, Options, Run, RunEnd (+8 more)

### Community 82 - "lab/dashboard.ts"
Cohesion: 0.07
Nodes (40): playwright-core, actions(), approve(), args, ask(), Evidence, Journey, journeys (+32 more)

### Community 83 - "agent-probe/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 84 - "DeviceLink"
Cohesion: 0.09
Nodes (11): account(), DeviceLink, LinkTimings, becomes(), credentials(), fast, Frame, Gateway (+3 more)

### Community 85 - "agent-probe/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 86 - "setup.ts"
Cohesion: 0.07
Nodes (60): backupLine(), doctor(), nextSteps, runDaemon(), setup(), SetupOptions, uninstall(), remoteLine() (+52 more)

### Community 87 - "v1/local.ts"
Cohesion: 0.04
Nodes (53): Activity, activitySchema, agentSessionIdSchema, AgentStatus, change, ControlAction, controlActionSchema, DaemonMode (+45 more)

### Community 88 - "commands/sessions.ts"
Cohesion: 0.06
Nodes (80): block(), failures, messages(), pairingChanged(), Result, connections, remote(), terms() (+72 more)

### Community 89 - "v1/link.ts"
Cohesion: 0.05
Nodes (35): reportRequestSchema, actorSchema, Command, COMMAND_DISPATCH_CHANNEL, COMMAND_OUTBOX_CHANNEL, CommandNotice, commandNoticeSchema, CommandPayload (+27 more)

### Community 90 - "buildHarness"
Cohesion: 0.05
Nodes (49): createApp(), createAuthRuntime(), attachShutdown(), defaultDeps, listen(), ServerRuntimeDeps, startServer(), ClerkConfig (+41 more)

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
Cohesion: 0.17
Nodes (7): ask, fetched, machine, noMessages, now, shell, summary

### Community 95 - "lab/codex.ts"
Cohesion: 0.06
Nodes (48): Behavior, Experiment, firstPayloads(), HookRecord, isAlive(), Json, labRoot, runLab() (+40 more)

### Community 96 - "Outbox"
Cohesion: 0.13
Nodes (6): withdrawAll(), Outbox, outboxPath(), Sharing, open(), outboxScenario()

### Community 97 - "ingestion.ts"
Cohesion: 0.06
Nodes (30): EndRunRequest, endRunRequestSchema, EndRunResponse, endRunResponseSchema, follows(), INGEST_VERSION, ingestHttpStatus, IngestRequest (+22 more)

### Community 98 - "src/intervention.ts"
Cohesion: 0.05
Nodes (56): Adapter, blockPrompt(), Capabilities, common, createNormalizer(), HookRegistration, Ignored, Meaning (+48 more)

### Community 99 - "mcp-connection.service.ts"
Cohesion: 0.10
Nodes (17): ADR-0001, RFC-8252, AuthService, Assignment, atProvider(), knownScopes(), McpConnectionService, McpOptions (+9 more)

### Community 100 - "design-tokens/src/index.ts"
Cohesion: 0.33
Nodes (7): colors, motion, nativeTheme, panelWidth, radii, typeSize, unit

### Community 101 - "mcp-connection.model.ts"
Cohesion: 0.12
Nodes (9): AssignmentRow, listConnections(), lockActiveConnection(), McpAuditDetails, McpConnectionRow, owned(), OwnedConnection, revokeConnection() (+1 more)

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
Cohesion: 0.12
Nodes (24): line(), linkDefaults, LinkServices, messageLimit(), Peer, Speaker, speakLegacy(), speakLink() (+16 more)

### Community 106 - "queue/src/index.ts"
Cohesion: 0.13
Nodes (16): CommandProducer, commandQueueNames, CommandQueueOptions, CommandWorkerOptions, CommandWorkers, refusalOf(), submissionId(), SubmissionState (+8 more)

### Community 107 - "Session.tsx"
Cohesion: 0.15
Nodes (25): useAnswered(), Listener, Live, LiveContext, LiveStatus(), Resource, useResource(), words (+17 more)

### Community 108 - "client/package.json"
Cohesion: 0.11
Nodes (22): dependencies, @matka/protocol@workspace:*, @matka/trpc@workspace:*, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports (+14 more)

### Community 109 - "RemoteAnswers"
Cohesion: 0.11
Nodes (3): RemoteAnswers, Journal, journalScenario()

### Community 110 - "queue/package.json"
Cohesion: 0.13
Nodes (19): dependencies, bullmq@6.9.2, ioredis@6.2.0, @matka/protocol@workspace:*, zod@^4, devDependencies, @types/node@^24, typescript@~5.9.3 (+11 more)

### Community 111 - "harness.ts"
Cohesion: 0.06
Nodes (39): connect(), Client, Harness, question, at(), start(), connect(), disposableDatabase() (+31 more)

### Community 112 - "intervention.model.ts"
Cohesion: 0.05
Nodes (39): before(), Page, Position, position, AuditRow, cancellation, details, fate (+31 more)

### Community 113 - "Matka"
Cohesion: 0.37
Nodes (6): matkaTracksOnlyA(), slowCloudSharesOnlyA(), cloudJourney(), matkaSetupNeedsReview(), matkaTracksOnlyA(), Matka

### Community 114 - "families/delivery.ts"
Cohesion: 0.09
Nodes (41): connectSocket(), until(), askInput(), bash(), { createDaemonClient, DaemonError }, FakeThreads, fakeThreads(), fixtures (+33 more)

### Community 115 - "lab/mcp.ts"
Cohesion: 0.09
Nodes (19): agents, args, audit(), bridges, Connected, Evidence, handedOff(), ids() (+11 more)

### Community 116 - "LogStore"
Cohesion: 0.12
Nodes (4): LogStore, transaction(), piece(), started()

### Community 117 - "PendingBytes"
Cohesion: 0.18
Nodes (5): PendingBytes, BatchProducer, BatchWorkers, NotYet, queue()

### Community 118 - "session.service.ts"
Cohesion: 0.14
Nodes (16): Submitted, payloadSchema, SessionService, toBody(), toSummary(), toTimeline(), decode(), decodePosition() (+8 more)

### Community 119 - "v1/terminal.ts"
Cohesion: 0.08
Nodes (22): afterRecord(), count, encoder, LogSettings, logSettingsSchema, MAX_TERMINAL_RECORDS, MAX_TERMINAL_TEXT, place (+14 more)

### Community 120 - "codex-thread.ts"
Cohesion: 0.15
Nodes (14): CodexThreads, codexThreads(), connected(), controlSocket(), ownSocket(), RefusedError, responseSchema, SendResult (+6 more)

### Community 121 - "AccountPage.tsx"
Cohesion: 0.21
Nodes (15): CenteredPage(), NotConfigured(), pages, SignInPage(), SignUpPage(), Panel(), clerkEnabled, destinations (+7 more)

### Community 122 - "v1/batch.ts"
Cohesion: 0.09
Nodes (21): Batch, BATCH_VERSION, BatchKind, batchKindSchema, BatchRejection, batchRejectionSchema, BatchReply, batchReplySchema (+13 more)

### Community 123 - "Question.tsx"
Cohesion: 0.15
Nodes (17): expo-router@~58.1.2, QuestionRoute(), SessionRoute(), useLive(), NotFound(), Answer(), ControlProps, Controls() (+9 more)

### Community 124 - "request-id.middleware.ts"
Cohesion: 0.23
Nodes (9): limits, NodeHandler, withAccessLog(), nodeTrace(), REQUEST_ID_HEADER, requestId, RequestTrace, startTrace() (+1 more)

### Community 125 - "Intervention.tsx"
Cohesion: 0.27
Nodes (11): ControlProps, Controls(), Intervention(), Message(), Permission(), Question(), Questions(), TextArea() (+3 more)

### Community 126 - "mcp.service.ts"
Cohesion: 0.24
Nodes (4): Page, Services, WRITES_PER_MINUTE, RateLimiter

### Community 127 - "Health.tsx"
Cohesion: 0.19
Nodes (4): root, client, Health(), Page()

### Community 128 - "agents.test.tsx"
Cohesion: 0.28
Nodes (4): connection(), message, query(), setup()

### Community 130 - "World"
Cohesion: 0.18
Nodes (6): idle(), pair(), session(), journey(), pair(), World

### Community 131 - "mcp/protocol.ts"
Cohesion: 0.10
Nodes (17): args, cursor, envelope, Field, fields, key, limit, names (+9 more)

### Community 132 - "intervention.service.ts"
Cohesion: 0.11
Nodes (16): CommandService, decisionOf(), Delivery, InterventionService, metadataSchema, needsPerson(), reasonOf(), requestOf() (+8 more)

### Community 133 - "cli-package.mjs"
Cohesion: 0.26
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
Cohesion: 0.22
Nodes (6): ErrorPage(), GlobalError(), metadata, theme, viewport, @clerk/ui

### Community 138 - "batch.service.ts"
Cohesion: 0.10
Nodes (25): batchDigest(), BatchOutcome, BatchService, Content, entryId(), isWithdrawn(), ReadBatch, readBatch() (+17 more)

### Community 139 - "ingestion-cli.integration.test.ts"
Cohesion: 0.25
Nodes (8): directStore(), Agent, daemon(), fixtures, hook(), listen(), pair(), start()

### Community 140 - "lab/hook.ts"
Cohesion: 0.29
Nodes (6): at(), Behavior, file, [lab = "", label = ""], payload, label()

### Community 141 - "web.ts"
Cohesion: 0.04
Nodes (56): failing, failures, family, [name, seedText, countText, file], passed, [seed, count], started, delivery (+48 more)

### Community 142 - "Coordinator"
Cohesion: 0.14
Nodes (11): Json, sse(), startModel(), Answer, Call, Coordinator, Json, Setup (+3 more)

### Community 143 - "sensitivity.ts"
Cohesion: 0.18
Nodes (11): standInSite(), docker(), startPostgres(), chosen, Defect, defects, only, results (+3 more)

### Community 144 - "jest.nativewind.cjs"
Cohesion: 0.29
Nodes (6): css, {
  cssToReactNativeRuntime,
}, { execFileSync }, { StyleSheet }, react-native-css-interop@0.2.7, react-native-css-interop

### Community 145 - "ref_vitest"
Cohesion: 0.04
Nodes (50): ActivityFeed, compareVersions(), daemonProcess(), fixtures, hook(), isolated(), main, matka() (+42 more)

### Community 147 - "signals.ts"
Cohesion: 0.29
Nodes (3): DeviceNotice, Listener, Topic

### Community 148 - "InterventionBook"
Cohesion: 0.16
Nodes (3): InterventionBook, approve, shell

### Community 149 - "screens.test.tsx"
Cohesion: 0.19
Nodes (13): at(), event(), Fake, fakeApi(), fakeStream(), metrics, question(), session() (+5 more)

### Community 150 - "Phone"
Cohesion: 0.12
Nodes (6): fits(), Match, Node, Phone, Raw, sleep()

### Community 151 - "ref_matka_protocol"
Cohesion: 0.12
Nodes (27): ActivityView(), outcomes, what(), AccessFields(), Choice(), Grant, Group(), scopes (+19 more)

### Community 152 - "ref_node_process"
Cohesion: 0.28
Nodes (4): rootEnv, packageDir, rootEnv, rootEnv

### Community 153 - "src/agents.ts"
Cohesion: 0.17
Nodes (11): actions, agentActionText(), clientNames, connectionStates, isChange(), messageStates, outcomes, SetupStep (+3 more)

### Community 154 - "src/reader.ts"
Cohesion: 0.21
Nodes (15): answer(), receive(), Advice, Api, deadline(), isLimited(), isSignedOut(), isUnreached() (+7 more)

### Community 155 - "tracking.test.ts"
Cohesion: 0.15
Nodes (9): end, observation(), prompt, resumed, send(), started, stop, tool (+1 more)

### Community 156 - "message.service.ts"
Cohesion: 0.27
Nodes (4): digest(), isOpen(), MessageService, toView()

### Community 157 - "eslint.config.js"
Cohesion: 0.29
Nodes (4): database, transport, typescript-eslint@^8.50.0, typescript-eslint

### Community 158 - "client/src/index.ts"
Cohesion: 0.47
Nodes (5): eventData(), listen(), LiveOptions, LiveState, pause()

### Community 159 - "auth/service.ts"
Cohesion: 0.10
Nodes (35): openBrowser(), activationPage(), AuthDeps, cancelled(), createAuthService(), finish(), undo(), guarded() (+27 more)

### Community 162 - "reader.test.ts"
Cohesion: 0.25
Nodes (8): seen(), nothingRead, Reader, Reading, load, session, start(), unsubscribe

### Community 163 - "client/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 164 - "mcp/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 165 - "routes/index.ts"
Cohesion: 0.14
Nodes (22): AppOptions, AuthRuntime, healthController, createMcpController(), createTrpcController(), classify(), errorHandler(), frameworkCodes (+14 more)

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
Cohesion: 0.14
Nodes (12): access, Actor, actors, api, decide, ingest, listing, machine (+4 more)

### Community 170 - "words.test.ts"
Cohesion: 0.25
Nodes (4): Page, ago(), messageProblem(), relative()

### Community 171 - "LogDelivery"
Cohesion: 0.15
Nodes (4): LogDelivery, TerminalLogs, StoredBatch, deliver()

### Community 176 - "transcript.model.ts"
Cohesion: 0.15
Nodes (12): ownerOf(), expireTerminalText(), getLogSettings(), insertTerminalEntry(), isTerminal, removeTerminalText(), removeText(), source() (+4 more)

### Community 177 - "ingestion.integration.test.ts"
Cohesion: 0.24
Nodes (6): at(), bodies, Body, event(), newRun(), statuses

### Community 178 - "ActivateDevice.tsx"
Cohesion: 0.13
Nodes (24): AccountPage(), Activity(), ActivityPage(), metadata, Agents(), AgentsPage(), metadata, setup() (+16 more)

### Community 179 - "lib.test.ts"
Cohesion: 0.28
Nodes (4): Load, Page, seq(), Timeline

### Community 180 - "ref_node_crypto"
Cohesion: 0.09
Nodes (19): encode(), instance, now(), other, settings, token(), verifier, withApp (+11 more)

### Community 182 - ".apply"
Cohesion: 0.29
Nodes (3): keyOf(), uuid(), world()

### Community 183 - "device.model.ts"
Cohesion: 0.14
Nodes (16): DeviceRow, findOwnedMachineId(), listDevicesByOwner(), lockDeviceForIngestion(), lockOwnedDevice(), markDeviceRevoked(), markDeviceSeen(), owned() (+8 more)

### Community 185 - "interface.ts"
Cohesion: 0.30
Nodes (5): cli, interfaceRun(), Options, startSsh(), Terminal

### Community 186 - "Stack"
Cohesion: 0.19
Nodes (7): ask(), Session, assertFree(), docker(), freePort(), Stack, until()

### Community 187 - "scripts"
Cohesion: 0.33
Nodes (6): scripts, build, lint, lint:fix, test, typecheck

### Community 188 - "ref_matka_core"
Cohesion: 0.33
Nodes (8): createStreamController(), streamLimits, humanAuth(), allowedOrigin(), browserCors(), streamRoutes(), trpcRoutes(), HumanEnv

### Community 190 - "load.ts"
Cohesion: 0.20
Nodes (7): limits, out, report, root, seconds, times, percentiles()

### Community 191 - "load-mcp.ts"
Cohesion: 0.20
Nodes (6): limits, out, problems, report, seconds, times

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
Cohesion: 0.13
Nodes (22): amount(), captureId(), captureLine(), captureNotice, confirm(), environmentOf(), findCapture(), keep() (+14 more)

### Community 197 - "Activation"
Cohesion: 0.70
Nodes (5): Activation(), attempt(), decide(), lookup(), restart()

## Knowledge Gaps
- **42 isolated node(s):** `./tsconfig.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `./tsconfig.json`, `./tsconfig.json` (+37 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 1874 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **23 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `drizzle-orm` connect `server/package.json` to `device.model.ts`, `mcp-connection.model.ts`, `intervention.model.ts`, `transcript.model.ts`, `db/package.json`, `device.model.ts`, `db/src/index.ts`?**
  _High betweenness centrality (0.041) - this node is a cross-community bridge._
- **What connects `./tsconfig.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json` to the rest of the system?**
  _42 weakly-connected nodes found - possible missing edges._
- **Should `server/package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.06807017543859649 - nodes in this community are weakly interconnected._
- **Why does `LogStore` connect `LogStore` to `commands/logs.ts`, `LogDelivery`, `ref_vitest`, `manager.ts`, `Receiver`, `logs.test.ts`?**
  _High betweenness centrality (0.023) - this node is a cross-community bridge._
- **Should `commands/registry.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05515832482124617 - nodes in this community are weakly interconnected._
- **Why does `fast-check` connect `families/delivery.ts` to `ref_matka_protocol`, `mcp/protocol.ts`, `families/api.ts`, `gate/package.json`, `web.ts`, `ref_node_crypto`?**
  _High betweenness centrality (0.016) - this node is a cross-community bridge._
- **Should `src/tools.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.050505050505050504 - nodes in this community are weakly interconnected._