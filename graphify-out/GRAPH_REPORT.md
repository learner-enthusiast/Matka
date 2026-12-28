# Graph Report - Matka  (2026-12-28)

## Corpus Check
- 591 files · ~475,801 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 13 file(s) not represented in the graph (top: (none) 6, .example 3, .css 3)

## Summary
- 5490 nodes · 13320 edges · 212 communities (183 shown, 29 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 546 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `76277c88`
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
- mcp/protocol.ts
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
- startDaemon
- compilerOptions
- Web Layout and Error Pages
- ref_react
- v1/mcp.ts
- app.ts
- CLI Build TypeScript Config
- Metro and NativeWind Setup
- output.ts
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
- daemon.ts
- Question.tsx
- device.model.ts
- core/package.json
- families/index.ts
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
- app/_layout.tsx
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
- device.ts
- client/package.json
- RemoteAnswers
- queue/package.json
- client/src/terminal.ts
- intervention.model.ts
- Matka
- same
- lab/mcp.ts
- LogStore
- PendingBytes
- session.service.ts
- v1/terminal.ts
- prompts.ts
- AccountPage.tsx
- v1/batch.ts
- expo-router
- fleet.ts
- Intervention.tsx
- answers.ts
- Health.tsx
- real.ts
- SessionRegistry
- mcp.routes.ts
- launch.ts
- batch.service.ts
- cli-package.mjs
- mobile.ts
- gate/tsconfig.json
- package.json
- layout.tsx
- uploader.test.ts
- ingestion.integration.test.ts
- DeviceLink
- ref_matka_protocol
- codex-thread.ts
- device.model.ts
- commands/runs.ts
- runtime.test.ts
- ConnectionPrincipal
- intervention.service.ts
- InterventionBook
- screens.test.tsx
- Phone
- Button
- outbox.ts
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
- ref_vitest
- words.test.ts
- worker-containers.ts
- env.d.ts
- jest.setup.cjs
- engines
- transcript.model.ts
- dependencies
- MessageService
- Receiver
- web.ts
- v1/live.ts
- .apply
- scripts
- LogDelivery
- interfaceRun
- until
- scripts
- ref_matka_services
- @clerk/backend@^3.41.0
- coordinator.ts
- @matka/protocol@workspace:*
- worker/tsconfig.build.json
- queue/tsconfig.build.json
- worker/tsconfig.json
- queue/tsconfig.json
- commands/logs.ts
- @matka/queue@workspace:*
- ref_matka_protocol
- commands/resume.ts
- @matka/services@workspace:*
- @matka/trpc@workspace:*
- logs.test.ts
- activity/page.tsx
- ws@^8.23.4
- ref_node_path
- zod@^4
- FakeSocket
- mcp.service.ts
- BatchLink
- ref_node_crypto

## God Nodes (most connected - your core abstractions)
1. `Bench` - 92 edges
2. `LogStore` - 68 edges
3. `until()` - 60 edges
4. `StorageError` - 55 edges
5. `buildHarness()` - 54 edges
6. `same()` - 52 edges
7. `Outbox` - 48 edges
8. `check()` - 48 edges
9. `RemoteAnswers` - 47 edges
10. `until()` - 46 edges

## Surprising Connections (you probably didn't know these)
- `submit()` --indirect_call--> `entry()`  [INFERRED]
  apps/cli/src/ui/use-command-activity.ts → packages/client/test/agents.test.ts
- `run()` --indirect_call--> `direct()`  [INFERRED]
  apps/cli/test/sessions.test.tsx → scripts/agent-probe/lab/launch.ts
- `next()` --calls--> `device()`  [EXTRACTED]
  scripts/gate/src/families/extension/prompts.ts → apps/server/test/helpers/device.ts
- `selectSummaries()` --indirect_call--> `waiting()`  [INFERRED]
  packages/db/src/models/session.model.ts → scripts/gate/lab/real.ts
- `bundle()` --indirect_call--> `entry()`  [INFERRED]
  scripts/gate/src/families/web.ts → packages/client/test/agents.test.ts

## Import Cycles
- None detected.

## Communities (212 total, 29 thin omitted)

### Community 0 - "server/package.json"
Cohesion: 0.07
Nodes (60): approvalAudit, pendingInputs, deviceCredentials, devices, agentEnum, answerChannelEnum, approvalAuditActionEnum, auditActorTypeEnum (+52 more)

### Community 1 - "commands/registry.ts"
Cohesion: 0.05
Nodes (62): Pairing, availableCommands(), Choice, Command, commands, Context, execute(), findCommand() (+54 more)

### Community 2 - "src/tools.ts"
Cohesion: 0.05
Nodes (47): RFC-6750, RFC-9728, dependencies, @matka/core@workspace:*, @matka/protocol@workspace:*, @matka/services@workspace:*, @modelcontextprotocol/server@2.6.0, zod@^4 (+39 more)

### Community 3 - "CI Checks Workflow"
Cohesion: 0.06
Nodes (44): dependencies, @matka/design-tokens@workspace:*, @matka/welcome@workspace:*, react@19.3.1, react-dom@19.3.1, devDependencies, jsdom@^27, tailwindcss@^4.1.0 (+36 more)

### Community 4 - "scripts"
Cohesion: 0.07
Nodes (27): scripts, build, check, check:cli:package, check:desktop:native, db:down, db:generate, db:logs (+19 more)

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
}, { execFileSync }, { StyleSheet }, { getDefaultConfig }, { withNativeWind }, dependencies, @clerk/expo@^4.18.11 (+69 more)

### Community 9 - "server.ts"
Cohesion: 0.05
Nodes (53): dependencies, @matka/core@workspace:*, @matka/protocol@workspace:*, @matka/services@workspace:*, @trpc/client@^11, @trpc/server@^11, devDependencies, @types/node@^24 (+45 more)

### Community 10 - "expo"
Cohesion: 0.11
Nodes (17): allowBackup, blockedPermissions, package, expo, android, backgroundColor, ios, name (+9 more)

### Community 11 - "mcp/protocol.ts"
Cohesion: 0.09
Nodes (19): allowed(), args, cursor, envelope, Field, fields, key, limit (+11 more)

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
Cohesion: 0.15
Nodes (18): devDependencies, @matka/client@workspace:*, @modelcontextprotocol/client@2.6.0, @types/morgan@^1.9.10, @types/node@^24, @types/ws@^8.18.2, typescript@~5.9.3, vitest@^4.0.0 (+10 more)

### Community 17 - "redaction.ts"
Cohesion: 0.07
Nodes (36): dependencies, winston@^3.19.0, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports, @types/node (+28 more)

### Community 18 - "manager.ts"
Cohesion: 0.09
Nodes (47): defaultDirectory(), ensurePrivateDirectory(), logsPath(), noteSize(), runHere(), runManaged(), attachTo(), builtEntry() (+39 more)

### Community 19 - "Design Tokens Package Manifest"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 20 - "Mobile Package Scripts"
Cohesion: 0.09
Nodes (27): dependencies, @matka/core@workspace:*, @matka/db@workspace:*, @matka/protocol@workspace:*, zod@^4, devDependencies, @types/node@^24, typescript@~5.9.3 (+19 more)

### Community 21 - "db/package.json"
Cohesion: 0.09
Nodes (25): devDependencies, drizzle-kit@^0.31.0, @types/node@^24, @types/pg@^8.15.0, typescript@~5.9.3, vitest@^4.0.0, exports, ./testing (+17 more)

### Community 22 - "startDaemon"
Cohesion: 0.13
Nodes (7): runDaemon(), ActivityFeed, handler(), inode(), startDaemon(), stop(), TerminalLogs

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

### Community 30 - "output.ts"
Cohesion: 0.09
Nodes (24): answers, answerTo(), cleaning, Cleaning, dangerous, deadline, Deadline, deadlineScenario() (+16 more)

### Community 31 - "Bench"
Cohesion: 0.15
Nodes (50): activatedSessions(), Bench, activateOneOfTwo(), asyncRewakeIdle(), asyncRewakeRacesUserInput(), asyncRewakeTimeout(), Claude, collected (+42 more)

### Community 32 - "ClaudeHost"
Cohesion: 0.18
Nodes (5): JsonProcess, ClaudeHost, hookToml(), untrustedHooksAreSkipped(), openClaude()

### Community 33 - "device-auth.service.ts"
Cohesion: 0.13
Nodes (10): DeviceAuthService, outcome, DeviceService, toDeviceView(), createDeviceCode(), createDeviceToken(), createUserCode(), digestSecret() (+2 more)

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
Cohesion: 0.13
Nodes (42): isAlive(), sleep(), socketListener(), activateOneOfTwo(), asyncStopHookDoesNotWake(), block, Client, field() (+34 more)

### Community 62 - "db/src/index.ts"
Cohesion: 0.06
Nodes (37): dependencies, drizzle-orm@^0.44.0, pg@^8.16.0, connectDatabase(), ConnectDatabaseConfig, DatabaseHandle, DatabaseLogEvent, DatabaseLogger (+29 more)

### Community 63 - "daemon.ts"
Cohesion: 0.06
Nodes (47): Config, configSchema, credentialsSchema, origin, Store, exchange(), answer(), bind() (+39 more)

### Community 64 - "Question.tsx"
Cohesion: 0.11
Nodes (51): sortQuestions(), useAccount(), useScreenResource(), useTimeLeft(), Device(), Devices(), Inbox(), QuestionRow (+43 more)

### Community 65 - "device.model.ts"
Cohesion: 0.07
Nodes (24): acceptPoll(), DeviceAuthRequestRow, insertAuthRequest(), activeCredential(), findActiveCredential(), findCredential(), insertCredential(), isCredentialActive() (+16 more)

### Community 66 - "core/package.json"
Cohesion: 0.11
Nodes (21): dependencies, @matka/protocol@workspace:*, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports, ./tracking (+13 more)

### Community 67 - "families/index.ts"
Cohesion: 0.02
Nodes (92): Tmux, fast-check, failing, failures, family, [name, seedText, countText, file], passed, [seed, count] (+84 more)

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
Cohesion: 0.13
Nodes (27): AccountLayout(), AccountRoute(), label(), labels, TabsLayout(), Account, AccountContext, AccountProvider() (+19 more)

### Community 73 - "v1/dashboard.ts"
Cohesion: 0.05
Nodes (40): ACTIVITY_PATH, ActivityEntry, activityEntrySchema, ActivityInput, activityInputSchema, activityPageSchema, AuditEntry, auditEntrySchema (+32 more)

### Community 74 - "core/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 75 - "gate/package.json"
Cohesion: 0.06
Nodes (45): axe-core, esbuild, devDependencies, axe-core@^4, @clerk/backend@^3.41.0, esbuild@^0.28.2, fast-check@^4, @matka/adapters@workspace:* (+37 more)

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
Nodes (28): events(), { LogDelivery }, { LogStore, logAccount }, { Runs }, sharedRun(), soon, world(), WorldOptions (+20 more)

### Community 80 - "account.test.tsx"
Cohesion: 0.16
Nodes (17): Activation(), attempt(), decide(), lookup(), restart(), Step, unavailable, Code() (+9 more)

### Community 81 - "tracking/index.ts"
Cohesion: 0.16
Nodes (15): Entry, Verdict, Change, limits, Options, Run, RunEnd, RunListener (+7 more)

### Community 82 - "lab/dashboard.ts"
Cohesion: 0.07
Nodes (27): actions(), approve(), args, ask(), Evidence, idle(), Journey, journeys (+19 more)

### Community 83 - "agent-probe/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 84 - "app/_layout.tsx"
Cohesion: 0.12
Nodes (19): unstable_settings, Notice(), RootLayout(), Screens(), stackStyle, Config, config, readConfig() (+11 more)

### Community 85 - "agent-probe/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 86 - "setup.ts"
Cohesion: 0.07
Nodes (59): backupLine(), doctor(), nextSteps, setup(), SetupOptions, uninstall(), compareVersions(), configured() (+51 more)

### Community 87 - "v1/local.ts"
Cohesion: 0.04
Nodes (54): Activity, activitySchema, agentSessionIdSchema, AgentStatus, change, ControlAction, controlActionSchema, DaemonMode (+46 more)

### Community 88 - "commands/sessions.ts"
Cohesion: 0.08
Nodes (54): block(), failures, messages(), pairingChanged(), Result, connections, remote(), remoteLine() (+46 more)

### Community 89 - "v1/link.ts"
Cohesion: 0.05
Nodes (37): MAX_OPEN_INTERVENTIONS, remoteResponseSchema, reportRequestSchema, actorSchema, Command, COMMAND_DISPATCH_CHANNEL, COMMAND_OUTBOX_CHANNEL, CommandNotice (+29 more)

### Community 90 - "buildHarness"
Cohesion: 0.05
Nodes (43): attachShutdown(), defaultDeps, listen(), ServerRuntimeDeps, startServer(), ClerkConfig, connect(), createClerkOAuthClients() (+35 more)

### Community 91 - "gate/src/main.ts"
Cohesion: 0.07
Nodes (30): fingerprint(), Batch, batch(), batchSize, build, children, chosen, gates (+22 more)

### Community 92 - "adapters/package.json"
Cohesion: 0.11
Nodes (22): dependencies, @matka/protocol@workspace:*, zod@^4, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports (+14 more)

### Community 93 - "words.ts"
Cohesion: 0.07
Nodes (23): agentNames, auditWords, choose(), chosen(), decisionNotes, endWords, eventWords(), formats (+15 more)

### Community 94 - "dashboard.test.tsx"
Cohesion: 0.09
Nodes (19): device, enter(), press(), renderLive(), request, session, ask, machine (+11 more)

### Community 95 - "lab/world.ts"
Cohesion: 0.05
Nodes (47): Behavior, Experiment, firstPayloads(), HookRecord, Json, labRoot, REAL, runLab() (+39 more)

### Community 96 - "Outbox"
Cohesion: 0.10
Nodes (9): withdrawAll(), memoryName(), Outbox, outboxPath(), parseMemory(), conversationOf(), Sharing, open() (+1 more)

### Community 97 - "ingestion.ts"
Cohesion: 0.05
Nodes (35): ContinueRunRequest, continueRunRequestSchema, ContinueRunResponse, continueRunResponseSchema, EndRunRequest, endRunRequestSchema, EndRunResponse, endRunResponseSchema (+27 more)

### Community 98 - "src/intervention.ts"
Cohesion: 0.05
Nodes (56): Adapter, blockPrompt(), Capabilities, common, createNormalizer(), HookRegistration, Ignored, Meaning (+48 more)

### Community 99 - "mcp-connection.service.ts"
Cohesion: 0.08
Nodes (22): ADR-0001, RFC-8252, AuthService, DeviceAuthConfig, Assignment, atProvider(), knownScopes(), McpConnectionService (+14 more)

### Community 100 - "design-tokens/src/index.ts"
Cohesion: 0.33
Nodes (7): colors, motion, nativeTheme, panelWidth, radii, typeSize, unit

### Community 101 - "mcp-connection.model.ts"
Cohesion: 0.13
Nodes (8): AssignmentRow, endedConnection(), listConnections(), lockActiveConnection(), owned(), OwnedConnection, revokeConnection(), updateConnection()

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
Cohesion: 0.09
Nodes (31): line(), linkDefaults, LinkServices, messageLimit(), Peer, Speaker, speakLegacy(), speakLink() (+23 more)

### Community 106 - "queue/src/index.ts"
Cohesion: 0.13
Nodes (16): CommandProducer, commandQueueNames, CommandQueueOptions, CommandWorkerOptions, CommandWorkers, refusalOf(), submissionId(), SubmissionState (+8 more)

### Community 107 - "device.ts"
Cohesion: 0.06
Nodes (36): approve, asking(), connect(), { LogStore }, { Runs }, { startWorker }, Client, device() (+28 more)

### Community 108 - "client/package.json"
Cohesion: 0.09
Nodes (26): dependencies, @matka/protocol@workspace:*, @matka/trpc@workspace:*, @xterm/headless@6.0.0, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0 (+18 more)

### Community 109 - "RemoteAnswers"
Cohesion: 0.10
Nodes (5): isOffer(), RemoteAnswers, Journal, accountKey(), journalScenario()

### Community 110 - "queue/package.json"
Cohesion: 0.13
Nodes (19): dependencies, bullmq@6.9.2, ioredis@6.2.0, @matka/protocol@workspace:*, zod@^4, devDependencies, @types/node@^24, typescript@~5.9.3 (+11 more)

### Community 111 - "client/src/terminal.ts"
Cohesion: 0.09
Nodes (13): gapWords, hex(), indexed(), Item, Output, OutputLine, OutputStream, palette (+5 more)

### Community 112 - "intervention.model.ts"
Cohesion: 0.05
Nodes (41): before(), Page, Position, position, AuditRow, cancellation, details, fate (+33 more)

### Community 113 - "Matka"
Cohesion: 0.38
Nodes (7): until(), matkaTracksOnlyA(), slowCloudSharesOnlyA(), cloudJourney(), matkaSetupNeedsReview(), matkaTracksOnlyA(), Matka

### Community 114 - "same"
Cohesion: 0.07
Nodes (56): connectSocket(), until(), askInput(), bash(), { createDaemonClient, DaemonError }, FakeThreads, fakeThreads(), fixtures (+48 more)

### Community 115 - "lab/mcp.ts"
Cohesion: 0.09
Nodes (23): agents, args, ask(), audit(), bridges, Connected, Evidence, handedOff() (+15 more)

### Community 117 - "PendingBytes"
Cohesion: 0.18
Nodes (5): PendingBytes, BatchProducer, BatchWorkers, NotYet, queue()

### Community 118 - "session.service.ts"
Cohesion: 0.10
Nodes (19): readEntry(), toView(), payloadSchema, SessionService, toBody(), toSummary(), toTimeline(), TerminalService (+11 more)

### Community 119 - "v1/terminal.ts"
Cohesion: 0.07
Nodes (25): afterRecord(), count, encoder, LogSettings, logSettingsSchema, MAX_LOG_TEXT, MAX_TERMINAL_RECORDS, MAX_TERMINAL_TEXT (+17 more)

### Community 120 - "prompts.ts"
Cohesion: 0.09
Nodes (30): Command, answersTo(), decide, Decision, generationOf(), isTooLong(), kinds, Line (+22 more)

### Community 121 - "AccountPage.tsx"
Cohesion: 0.11
Nodes (35): AccountPage(), CenteredPage(), NotConfigured(), pages, Agents(), AgentsPage(), metadata, ActivateDevice() (+27 more)

### Community 122 - "v1/batch.ts"
Cohesion: 0.07
Nodes (29): Batch, BATCH_VERSION, BatchKind, batchKindSchema, BatchRejection, batchRejectionSchema, BatchReply, batchReplySchema (+21 more)

### Community 123 - "expo-router"
Cohesion: 0.24
Nodes (8): ActivityRoute(), OutputRoute(), QuestionRoute(), SessionRoute(), ActivityScreen(), Entry(), NotFound(), expo-router

### Community 124 - "fleet.ts"
Cohesion: 0.06
Nodes (39): expected(), add(), Agent, answer(), began, CLAUDES, clock(), closing (+31 more)

### Community 125 - "Intervention.tsx"
Cohesion: 0.21
Nodes (14): ControlProps, Controls(), Intervention(), Message(), Permission(), Question(), Questions(), TextArea() (+6 more)

### Community 126 - "answers.ts"
Cohesion: 0.08
Nodes (30): Api, ApiError, ApiFailure, createApi(), call(), readBounded(), retryAfter(), Options (+22 more)

### Community 127 - "Health.tsx"
Cohesion: 0.21
Nodes (3): root, Health(), Page()

### Community 128 - "real.ts"
Cohesion: 0.09
Nodes (39): api, approving(), began, bridges, check(), [, claims = ""], complete(), content() (+31 more)

### Community 129 - "SessionRegistry"
Cohesion: 0.23
Nodes (3): iso(), SessionRegistry, TrackingError

### Community 130 - "mcp.routes.ts"
Cohesion: 0.24
Nodes (15): createMcpController(), createTrpcController(), logUnexpected(), mcpAuth(), allowedOrigin(), check(), limitConnection(), rateLimit() (+7 more)

### Community 131 - "launch.ts"
Cohesion: 0.08
Nodes (24): binary, Command, direct(), events, failed, file, isolated(), node (+16 more)

### Community 132 - "batch.service.ts"
Cohesion: 0.09
Nodes (28): batchDigest(), BatchOutcome, BatchService, Content, entryId(), isWithdrawn(), ReadBatch, readBatch() (+20 more)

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

### Community 138 - "uploader.test.ts"
Cohesion: 0.11
Nodes (12): Credentials, Job, Uploader, add(), agree(), begin(), event(), Overrides (+4 more)

### Community 139 - "ingestion.integration.test.ts"
Cohesion: 0.23
Nodes (8): at(), bodies, Body, device(), event(), machine(), newRun(), statuses

### Community 140 - "DeviceLink"
Cohesion: 0.07
Nodes (23): account(), DeviceLink, isOlderServer(), linkDefaults, LinkListener, LinkTimings, Outgoing, priority (+15 more)

### Community 141 - "ref_matka_protocol"
Cohesion: 0.11
Nodes (19): AccessFields(), Choice(), Grant, Group(), scopes, smallestGrant, Targets, toggled() (+11 more)

### Community 142 - "codex-thread.ts"
Cohesion: 0.10
Nodes (23): CodexThreads, codexThreads(), connected(), controlSocket(), idle(), itemsSchema, MessageFate, ownSocket() (+15 more)

### Community 143 - "device.model.ts"
Cohesion: 0.15
Nodes (15): DeviceRow, findOwnedMachineId(), listDevicesByOwner(), lockDeviceForIngestion(), lockOwnedDevice(), markDeviceRevoked(), markDeviceSeen(), owned() (+7 more)

### Community 144 - "commands/runs.ts"
Cohesion: 0.18
Nodes (24): allRuns(), attach(), ATTACH_USAGE, choose(), DAEMON_STOP_USAGE, daemonStatus(), daemonStop(), detach() (+16 more)

### Community 145 - "runtime.test.ts"
Cohesion: 0.13
Nodes (25): createDaemonClient(), daemon(), daemonProcess(), fixtures, hook(), isolated(), main, matka() (+17 more)

### Community 147 - "intervention.service.ts"
Cohesion: 0.22
Nodes (14): decisionOf(), Delivery, metadataSchema, needsPerson(), reasonOf(), requestOf(), scopeOf(), stateOf() (+6 more)

### Community 148 - "InterventionBook"
Cohesion: 0.15
Nodes (4): InterventionBook, add(), approve, shell

### Community 149 - "screens.test.tsx"
Cohesion: 0.19
Nodes (13): at(), event(), Fake, fakeApi(), fakeStream(), metrics, question(), session() (+5 more)

### Community 151 - "Button"
Cohesion: 0.14
Nodes (31): ActivityView(), Events(), outcomes, Place(), Questions(), what(), AgentsView(), NewAgent() (+23 more)

### Community 152 - "outbox.ts"
Cohesion: 0.17
Nodes (12): BlockReason, blockReasonSchema, Memory, memorySchema, NewEvent, outboxLimits, runRow, RunSummary (+4 more)

### Community 153 - "src/agents.ts"
Cohesion: 0.19
Nodes (10): actions, agentActionText(), clientNames, connectionStates, isChange(), messageStates, outcomes, SetupStep (+2 more)

### Community 154 - "src/reader.ts"
Cohesion: 0.25
Nodes (14): Advice, Api, deadline(), isLimited(), isOutage(), isSignedOut(), isUnreached(), page (+6 more)

### Community 155 - "tracking.test.ts"
Cohesion: 0.15
Nodes (9): end, observation(), prompt, resumed, send(), started, stop, tool (+1 more)

### Community 156 - "Signals"
Cohesion: 0.15
Nodes (4): CommandService, Submitted, Signals, Topic

### Community 157 - "eslint.config.js"
Cohesion: 0.33
Nodes (4): database, transport, typescript-eslint@^8.50.0, typescript-eslint

### Community 158 - "live.test.ts"
Cohesion: 0.13
Nodes (12): listen(), getTicket(), run(), LiveConnection, LiveOptions, LiveState, pause(), Ticket (+4 more)

### Community 159 - "auth/service.ts"
Cohesion: 0.10
Nodes (36): openBrowser(), activationPage(), AuthDeps, AuthService, cancelled(), createAuthService(), finish(), undo() (+28 more)

### Community 160 - "batch-ingress.ts"
Cohesion: 0.17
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
Cohesion: 0.12
Nodes (21): AppOptions, createApp(), createHttpServer(), limits, NodeHandler, withAccessLog(), classify(), errorHandler() (+13 more)

### Community 166 - "client/tsconfig.json"
Cohesion: 0.29
Nodes (6): compilerOptions, lib, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 167 - "ref_matka_logger"
Cohesion: 0.16
Nodes (6): configSchema, WorkerConfig, parsed, CommandRelay, startWorker(), env

### Community 168 - "mcp/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 169 - "ref_vitest"
Cohesion: 0.04
Nodes (58): createAuthRuntime(), directStore(), listenToOthers(), world(), at(), buildHarness(), pair(), review() (+50 more)

### Community 170 - "words.test.ts"
Cohesion: 0.25
Nodes (4): Page, ago(), messageProblem(), relative()

### Community 171 - "worker-containers.ts"
Cohesion: 0.18
Nodes (15): close, connected(), container(), deliver(), docker(), during(), exec, Machine (+7 more)

### Community 176 - "transcript.model.ts"
Cohesion: 0.15
Nodes (12): ownerOf(), expireTerminalText(), getLogSettings(), insertTerminalEntry(), isTerminal, removeTerminalText(), removeText(), source() (+4 more)

### Community 177 - "dependencies"
Cohesion: 0.13
Nodes (15): dependencies, hono@^4, @hono/node-server@^1.19.0, @matka/core@workspace:*, @matka/db@workspace:*, @matka/logger@workspace:*, @matka/mcp@workspace:*, morgan@^1.12.1 (+7 more)

### Community 178 - "MessageService"
Cohesion: 0.25
Nodes (4): digest(), isOpen(), MessageService, sessionChange()

### Community 180 - "web.ts"
Cohesion: 0.17
Nodes (11): answer, browserPage(), bundle(), layout, output, printed, second, status (+3 more)

### Community 181 - "v1/live.ts"
Cohesion: 0.12
Nodes (13): signalSchema, LIVE_PROTOCOL, liveCloseCodes, LiveMessage, liveMessageSchema, LiveRequest, liveRequestSchema, MAX_LIVE_BYTES (+5 more)

### Community 182 - ".apply"
Cohesion: 0.25
Nodes (3): keyOf(), uuid(), world()

### Community 183 - "scripts"
Cohesion: 0.29
Nodes (7): scripts, build, dev, lint, lint:fix, test, typecheck

### Community 185 - "interfaceRun"
Cohesion: 0.17
Nodes (15): claudeSettlesIn(), managed(), slowInterface(), slowResume(), codexSettlesIn(), slowInterface(), slowResume(), cli (+7 more)

### Community 186 - "until"
Cohesion: 0.11
Nodes (20): Api, clerkSite(), Site, Someone, pair(), chromiumPath(), clerk(), createPerson() (+12 more)

### Community 187 - "scripts"
Cohesion: 0.33
Nodes (6): scripts, build, lint, lint:fix, test, typecheck

### Community 188 - "ref_matka_services"
Cohesion: 0.29
Nodes (9): healthController, createLiveController(), createStreamController(), streamLimits, humanAuth(), browserCors(), liveRoutes(), streamRoutes() (+1 more)

### Community 190 - "coordinator.ts"
Cohesion: 0.16
Nodes (9): Answer, Call, Coordinator, Json, Setup, strip(), connect(), standInSite() (+1 more)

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
Cohesion: 0.07
Nodes (41): amount(), captureId(), captureLine(), confirm(), environmentOf(), findCapture(), keep(), logLine() (+33 more)

### Community 198 - "ref_matka_protocol"
Cohesion: 0.06
Nodes (44): setup(), allScopes, Claims, connectAgent(), everything, Harness, MCP_ISSUER, MCP_RESOURCE (+36 more)

### Community 200 - "commands/resume.ts"
Cohesion: 0.09
Nodes (37): captureNotice, announce(), Conversation, parseResume(), pause(), refuse(), resume(), RESUME_USAGE (+29 more)

### Community 203 - "logs.test.ts"
Cohesion: 0.14
Nodes (9): logLimits, LogLimits, deliver(), files(), open(), piece(), size, started() (+1 more)

### Community 204 - "activity/page.tsx"
Cohesion: 0.43
Nodes (5): Activity(), ActivityPage(), metadata, readView(), View

### Community 206 - "ref_node_path"
Cohesion: 0.11
Nodes (13): rootEnv, packageDir, rootEnv, rootEnv, Behavior, file, [lab = "", label = ""], payload (+5 more)

### Community 214 - "mcp.service.ts"
Cohesion: 0.24
Nodes (4): Page, Services, WRITES_PER_MINUTE, RateLimiter

### Community 217 - "ref_node_crypto"
Cohesion: 0.06
Nodes (32): Arrival, Machine, Order, Report, limits, limits, out, problems (+24 more)

## Knowledge Gaps
- **43 isolated node(s):** `./tsconfig.json`, `../../tsconfig.base.json`, `RFC-6455`, `../../tsconfig.base.json`, `./tsconfig.json` (+38 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 2122 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **29 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `drizzle-orm` connect `server/package.json` to `device.model.ts`, `mcp-connection.model.ts`, `device.model.ts`, `intervention.model.ts`, `transcript.model.ts`, `db/package.json`, `db/src/index.ts`?**
  _High betweenness centrality (0.030) - this node is a cross-community bridge._
- **What connects `./tsconfig.json`, `../../tsconfig.base.json`, `RFC-6455` to the rest of the system?**
  _43 weakly-connected nodes found - possible missing edges._
- **Should `server/package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.06736842105263158 - nodes in this community are weakly interconnected._
- **Why does `next` connect `AccountPage.tsx` to `Mobile Package Dev Dependencies`, `account.test.tsx`, `Button`, `Intervention.tsx`, `Health.tsx`?**
  _High betweenness centrality (0.022) - this node is a cross-community bridge._
- **Should `commands/registry.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05468164794007491 - nodes in this community are weakly interconnected._
- **Should `src/tools.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.050505050505050504 - nodes in this community are weakly interconnected._
- **Should `CI Checks Workflow` be split into smaller, more focused modules?**
  _Cohesion score 0.05893719806763285 - nodes in this community are weakly interconnected._