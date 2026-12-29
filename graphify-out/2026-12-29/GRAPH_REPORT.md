# Graph Report - Matka  (2026-12-29)

## Corpus Check
- 707 files · ~604,481 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 13 file(s) not represented in the graph (top: (none) 6, .example 3, .css 3)

## Summary
- 6314 nodes · 15806 edges · 233 communities (200 shown, 33 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 669 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `948b7135`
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
- families/index.ts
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
- TerminalLogs
- compilerOptions
- Web Layout and Error Pages
- ref_react
- v1/mcp.ts
- prompts.ts
- CLI Build TypeScript Config
- Metro and NativeWind Setup
- output.ts
- Bench
- v1/launch.ts
- device-auth.service.ts
- design-tokens/tsconfig.build.json
- Welcome TypeScript Config
- logger/tsconfig.build.json
- Server TypeScript Config
- Design Tokens TypeScript Config
- cli/tsconfig.json
- v1/device-auth.ts
- Services TypeScript Config
- ref_matka_core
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
- runtime/history.ts
- Muted
- models/index.ts
- core/package.json
- payloads.ts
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
- ref_node_fs
- tracking/index.ts
- lab/dashboard.ts
- agent-probe/tsconfig.build.json
- Timeline
- agent-probe/tsconfig.json
- setup.ts
- v1/local.ts
- commands/sessions.ts
- v1/link.ts
- device-socket.ts
- Launches
- adapters/package.json
- words.ts
- ref_matka_client
- upgrade.ts
- Outbox
- ingestion.ts
- adapter.ts
- mcp-connection.service.ts
- design-tokens/src/index.ts
- mcp-connection.model.ts
- worker/package.json
- adapters/tsconfig.build.json
- adapters/tsconfig.json
- same
- queue/src/index.ts
- gate/src/main.ts
- client/package.json
- RemoteAnswers
- queue/package.json
- client/src/terminal.ts
- intervention.model.ts
- until
- mcp.routes.ts
- lab/mcp.ts
- LogStore
- PendingBytes
- session.service.ts
- v1/terminal.ts
- local/hook.ts
- AccountPage.tsx
- v1/batch.ts
- mcp/world.ts
- fleet.ts
- Live.tsx
- until
- Health.tsx
- real.ts
- SessionRegistry
- lab/launch.ts
- new/NewAgent.tsx
- DevicePrincipal
- cli-package.mjs
- mobile.ts
- gate/tsconfig.json
- package.json
- layout.tsx
- DeviceLink
- ingestion.integration.test.ts
- app.ts
- Agents.tsx
- ref_matka_client
- StorageError
- grok.ts
- ref_node_path
- ConnectionPrincipal
- intervention.service.ts
- InterventionBook
- screens.test.tsx
- Phone
- transcript.model.ts
- screens/Session.tsx
- src/agents.ts
- src/reader.ts
- tracking.test.ts
- Signals
- eslint.config.js
- live.test.ts
- auth/service.ts
- logs/store.ts
- routes/index.ts
- client/tsconfig.build.json
- mcp/tsconfig.build.json
- antigravity.ts
- client/tsconfig.json
- dependencies
- mcp/tsconfig.json
- ref_matka_protocol
- src/launches.ts
- worker-containers.ts
- env.d.ts
- jest.setup.cjs
- coordinator.ts
- launch.model.ts
- remote-agent.ts
- agents/setup.ts
- Receiver
- TerminalSanitizer
- launch/service.ts
- sharing.test.ts
- World
- LogDelivery
- v1/subagents.ts
- mcp-site.ts
- scripts
- message.service.ts
- src/intervention.ts
- lab/world.ts
- src/subagents.ts
- worker/tsconfig.build.json
- queue/tsconfig.build.json
- worker/tsconfig.json
- queue/tsconfig.json
- ref_react
- client/src/commands.ts
- batch-ingress.ts
- dependencies
- Question.tsx
- bootstrap.ts
- expo-router
- dashboard.test.tsx
- ref_node_os
- ref_node_process
- jest.nativewind.cjs
- capabilities.ts
- FakeSocket
- [id]/Session.tsx
- subagents.test.ts
- expo
- services/src/auth.ts
- launch.service.ts
- scripts
- adapters.test.ts
- jest
- @expo/dom-webview@~58.0.2
- @clerk/backend@^3.41.0
- scripts
- @matka/protocol@workspace:*
- @matka/queue@workspace:*
- @matka/services@workspace:*
- @matka/trpc@workspace:*
- ws@^8.23.4
- zod@^4
- BY_NAME
- effortProblem
- effortWords
- hasEffort
- launchModelProblem
- modeWords

## God Nodes (most connected - your core abstractions)
1. `Bench` - 106 edges
2. `until()` - 72 edges
3. `LogStore` - 68 edges
4. `same()` - 63 edges
5. `StorageError` - 62 edges
6. `buildHarness()` - 61 edges
7. `sleep()` - 60 edges
8. `check()` - 58 edges
9. `Muted()` - 55 edges
10. `until()` - 52 edges

## Surprising Connections (you probably didn't know these)
- `submit()` --indirect_call--> `entry()`  [INFERRED]
  apps/cli/src/ui/use-command-activity.ts → packages/client/test/agents.test.ts
- `selectSummaries()` --indirect_call--> `waiting()`  [INFERRED]
  packages/db/src/models/session.model.ts → scripts/gate/lab/real.ts
- `bundle()` --indirect_call--> `entry()`  [INFERRED]
  scripts/gate/src/families/web.ts → packages/client/test/agents.test.ts
- `deadlineScenario()` --calls--> `LogStore`  [EXTRACTED]
  scripts/gate/src/families/extension/output.ts → apps/cli/src/logs/store.ts
- `deliveryScenario()` --calls--> `LogStore`  [EXTRACTED]
  scripts/gate/src/families/extension/output.ts → apps/cli/src/logs/store.ts

## Import Cycles
- None detected.

## Communities (233 total, 33 thin omitted)

### Community 0 - "server/package.json"
Cohesion: 0.06
Nodes (61): approvalAudit, pendingInputs, deviceCredentials, devices, agentEnum, answerChannelEnum, approvalAuditActionEnum, auditActorTypeEnum (+53 more)

### Community 1 - "commands/registry.ts"
Cohesion: 0.07
Nodes (46): Pairing, READ_AT_ONCE, availableCommands(), Choice, Command, commands, execute(), findCommand() (+38 more)

### Community 2 - "src/tools.ts"
Cohesion: 0.05
Nodes (47): RFC-6750, RFC-9728, dependencies, @matka/core@workspace:*, @matka/protocol@workspace:*, @matka/services@workspace:*, @modelcontextprotocol/server@2.6.0, zod@^4 (+39 more)

### Community 3 - "CI Checks Workflow"
Cohesion: 0.06
Nodes (44): dependencies, @matka/design-tokens@workspace:*, @matka/welcome@workspace:*, react@19.3.1, react-dom@19.3.1, devDependencies, jsdom@^27, tailwindcss@^4.1.0 (+36 more)

### Community 4 - "scripts"
Cohesion: 0.07
Nodes (28): scripts, build, check, check:cli:package, check:desktop:native, db:down, db:generate, db:logs (+20 more)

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
Cohesion: 0.09
Nodes (30): devDependencies, @babel/core@^7.28.0, @babel/plugin-transform-react-jsx@^7.28.0, babel-preset-expo@~58.0.32, jest@^30, jest-expo@~58.0.18, react-dom@19.3.0, @react-native/jest-preset@0.88.2 (+22 more)

### Community 9 - "server.ts"
Cohesion: 0.05
Nodes (54): dependencies, @matka/core@workspace:*, @matka/protocol@workspace:*, @matka/services@workspace:*, @trpc/client@^11, @trpc/server@^11, devDependencies, @types/node@^24 (+46 more)

### Community 10 - "expo"
Cohesion: 0.11
Nodes (17): allowBackup, blockedPermissions, package, expo, android, backgroundColor, ios, name (+9 more)

### Community 11 - "families/index.ts"
Cohesion: 0.03
Nodes (79): fast-check, failing, failures, family, [name, seedText, countText, file], passed, [seed, count], started (+71 more)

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
Nodes (47): defaultDirectory(), ensurePrivateDirectory(), logsPath(), runHere(), runManaged(), attachTo(), builtEntry(), Detached (+39 more)

### Community 19 - "Design Tokens Package Manifest"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 20 - "Mobile Package Scripts"
Cohesion: 0.09
Nodes (27): dependencies, @matka/core@workspace:*, @matka/db@workspace:*, @matka/protocol@workspace:*, zod@^4, devDependencies, @types/node@^24, typescript@~5.9.3 (+19 more)

### Community 21 - "db/package.json"
Cohesion: 0.09
Nodes (25): devDependencies, drizzle-kit@^0.31.0, @types/node@^24, @types/pg@^8.15.0, typescript@~5.9.3, vitest@^4.0.0, exports, ./testing (+17 more)

### Community 23 - "compilerOptions"
Cohesion: 0.22
Nodes (8): compilerOptions, jsx, outDir, rewriteRelativeImportExtensions, rootDir, extends, include, ../../tsconfig.base.json

### Community 24 - "Web Layout and Error Pages"
Cohesion: 0.15
Nodes (12): compilerOptions, exactOptionalPropertyTypes, module, noFallthroughCasesInSwitch, noImplicitOverride, noImplicitReturns, noUncheckedIndexedAccess, resolveJsonModule (+4 more)

### Community 25 - "ref_react"
Cohesion: 0.14
Nodes (21): Notice(), RootLayout(), Screens(), codeWords, Outcome, SignInScreen(), advance(), attempt() (+13 more)

### Community 26 - "v1/mcp.ts"
Cohesion: 0.04
Nodes (52): AGENTS_PATH, connectionInputSchema, connectionListSchema, ConnectionView, connectionViewSchema, CreateConnectionInput, createConnectionInputSchema, cursor (+44 more)

### Community 27 - "prompts.ts"
Cohesion: 0.09
Nodes (27): answersTo(), decide, Decision, generationOf(), isTooLong(), kinds, Line, Link (+19 more)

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
Cohesion: 0.14
Nodes (52): activatedSessions(), Bench, activateOneOfTwo(), asyncRewakeIdle(), asyncRewakeRacesUserInput(), asyncRewakeTimeout(), childLineage(), Claude (+44 more)

### Community 32 - "v1/launch.ts"
Cohesion: 0.03
Nodes (59): byAgent, choices, KeptConversation, keptConversationSchema, LAUNCH_TTL_SECONDS, LAUNCH_VERSION, LaunchAgent, launchAgentSchema (+51 more)

### Community 33 - "device-auth.service.ts"
Cohesion: 0.12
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
Nodes (46): ApiErrorCode, apiErrorSchema, codePattern, decisionInputSchema, DecisionOutput, decisionOutputSchema, DEVICE_ACTIVATE_PATH, deviceCodeSchema (+38 more)

### Community 41 - "Services TypeScript Config"
Cohesion: 0.29
Nodes (6): compilerOptions, jsx, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 42 - "ref_matka_core"
Cohesion: 0.21
Nodes (14): AuthRuntime, healthController, createLiveController(), createStreamController(), streamLimits, createTrpcController(), humanAuth(), allowedOrigin() (+6 more)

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
Cohesion: 0.10
Nodes (48): isAlive(), JsonProcess, socketListener(), until(), activateOneOfTwo(), asyncStopHookDoesNotWake(), block, Client (+40 more)

### Community 62 - "db/src/index.ts"
Cohesion: 0.07
Nodes (36): dependencies, drizzle-orm@^0.44.0, pg@^8.16.0, connectDatabase(), ConnectDatabaseConfig, DatabaseHandle, DatabaseLogEvent, DatabaseLogger (+28 more)

### Community 63 - "runtime/history.ts"
Cohesion: 0.11
Nodes (23): canTellOpen(), directoryOf(), findHistory(), foldersIn(), foldersOfAll(), headOf(), headSchema, History (+15 more)

### Community 64 - "Muted"
Cohesion: 0.17
Nodes (34): NewAgentRoute(), newKey(), AgentProps, Asked, ChangeProps, Choices(), ControlProps, LaunchControls() (+26 more)

### Community 65 - "models/index.ts"
Cohesion: 0.07
Nodes (29): DeviceAuthRequestRow, activeCredential(), findActiveCredential(), findCredential(), insertCredential(), isCredentialActive(), isCredentialEnding(), isCredentialUnrevoked() (+21 more)

### Community 66 - "core/package.json"
Cohesion: 0.11
Nodes (21): dependencies, @matka/protocol@workspace:*, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports, ./tracking (+13 more)

### Community 67 - "payloads.ts"
Cohesion: 0.04
Nodes (64): agentHistory, files(), { findHistory, profileOf }, Kept, Of, { parseResume }, places, runRecords() (+56 more)

### Community 68 - "v1/intervention.ts"
Cohesion: 0.04
Nodes (41): AgentQuestion, agentQuestionSchema, CancelReason, cancelReasonSchema, COMMAND_SECONDS, DeviceFrame, deviceFrameSchema, INTERVENTION_VERSION (+33 more)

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
Cohesion: 0.10
Nodes (35): expo-secure-store@~58.0.4, AccountLayout(), unstable_settings, AccountRoute(), stackStyle, Account, AccountContext, AccountProvider() (+27 more)

### Community 73 - "v1/dashboard.ts"
Cohesion: 0.05
Nodes (43): ACTIVITY_PATH, ActivityEntry, activityEntrySchema, ActivityInput, activityInputSchema, activityPageSchema, AuditEntry, auditEntrySchema (+35 more)

### Community 74 - "core/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 75 - "gate/package.json"
Cohesion: 0.06
Nodes (46): axe-core, esbuild, devDependencies, axe-core@^4, @clerk/backend@^3.41.0, esbuild@^0.28.2, fast-check@^4, @matka/adapters@workspace:* (+38 more)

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

### Community 80 - "ref_node_fs"
Cohesion: 0.07
Nodes (32): Behavior, Experiment, firstPayloads(), HookRecord, Json, REAL, runLab(), sanitize() (+24 more)

### Community 81 - "tracking/index.ts"
Cohesion: 0.21
Nodes (11): Entry, Verdict, Change, iso(), limits, Options, Run, RunEnd (+3 more)

### Community 82 - "lab/dashboard.ts"
Cohesion: 0.07
Nodes (26): actions(), approve(), args, ask(), Evidence, Journey, journeys, only (+18 more)

### Community 83 - "agent-probe/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 84 - "Timeline"
Cohesion: 0.28
Nodes (4): Load, Page, seq(), Timeline

### Community 85 - "agent-probe/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 86 - "setup.ts"
Cohesion: 0.05
Nodes (99): backupLine(), doctor(), runDaemon(), setup(), SetupOptions, uninstall(), ask(), known() (+91 more)

### Community 87 - "v1/local.ts"
Cohesion: 0.03
Nodes (62): Activity, activitySchema, AgentKind, agentKindSchema, agentProcessSchema, agentSessionIdSchema, AgentStatus, change (+54 more)

### Community 88 - "commands/sessions.ts"
Cohesion: 0.04
Nodes (118): agents, agentWords, amount(), captureId(), captureLine(), captureNotice, confirm(), environmentOf() (+110 more)

### Community 89 - "v1/link.ts"
Cohesion: 0.05
Nodes (39): registerResponseSchema, launchCommandSchema, launchOfferRequestSchema, launchOfferResponseSchema, launchReportResponseSchema, launchReportSchema, actorSchema, Command (+31 more)

### Community 90 - "device-socket.ts"
Cohesion: 0.12
Nodes (25): Kind, line(), linkDefaults, LinkServices, messageLimit(), Peer, Speaker, speakLegacy() (+17 more)

### Community 91 - "Launches"
Cohesion: 0.11
Nodes (7): Launched, LaunchJournal, isUnchanged(), LaunchPolicy, Launches, Refusal, Run

### Community 92 - "adapters/package.json"
Cohesion: 0.11
Nodes (22): dependencies, @matka/protocol@workspace:*, zod@^4, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports (+14 more)

### Community 93 - "words.ts"
Cohesion: 0.07
Nodes (24): ago(), auditWords, choose(), chosen(), decisionNotes, endWords, eventWords(), formats (+16 more)

### Community 94 - "ref_matka_client"
Cohesion: 0.25
Nodes (8): session, show(), Command(), CommandList(), Picker(), Confirm(), Progress(), Steer()

### Community 95 - "upgrade.ts"
Cohesion: 0.03
Nodes (60): directStore(), attachLiveSocket(), Limits, reasons, Services, cleanups, principal, listen() (+52 more)

### Community 96 - "Outbox"
Cohesion: 0.08
Nodes (10): withdrawAll(), memoryName(), Outbox, parseMemory(), conversationOf(), Sharing, Uploader, open() (+2 more)

### Community 97 - "ingestion.ts"
Cohesion: 0.05
Nodes (36): ContinueRunRequest, continueRunRequestSchema, ContinueRunResponse, continueRunResponseSchema, EndRunRequest, endRunRequestSchema, EndRunResponse, endRunResponseSchema (+28 more)

### Community 98 - "adapter.ts"
Cohesion: 0.12
Nodes (17): Capabilities, HookFile, HookRegistration, Launch, Outcome, StateCommand, claudeCode, codex (+9 more)

### Community 99 - "mcp-connection.service.ts"
Cohesion: 0.12
Nodes (12): ADR-0001, RFC-8252, Assignment, atProvider(), knownScopes(), McpConnectionService, McpOptions, redirectUris (+4 more)

### Community 100 - "design-tokens/src/index.ts"
Cohesion: 0.33
Nodes (7): colors, motion, nativeTheme, panelWidth, radii, typeSize, unit

### Community 101 - "mcp-connection.model.ts"
Cohesion: 0.12
Nodes (9): AssignmentRow, endedConnection(), listConnections(), lockActiveConnection(), McpConnectionRow, owned(), OwnedConnection, revokeConnection() (+1 more)

### Community 102 - "worker/package.json"
Cohesion: 0.08
Nodes (32): dependencies, @matka/core@workspace:*, @matka/db@workspace:*, @matka/logger@workspace:*, @matka/protocol@workspace:*, @matka/queue@workspace:*, @matka/services@workspace:*, zod@^4 (+24 more)

### Community 103 - "adapters/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 104 - "adapters/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 105 - "same"
Cohesion: 0.08
Nodes (61): connectSocket(), device(), ask(), run(), until(), linkSocket(), askInput(), bash() (+53 more)

### Community 106 - "queue/src/index.ts"
Cohesion: 0.13
Nodes (16): CommandProducer, commandQueueNames, CommandQueueOptions, CommandWorkerOptions, CommandWorkers, refusalOf(), submissionId(), SubmissionState (+8 more)

### Community 107 - "gate/src/main.ts"
Cohesion: 0.06
Nodes (34): agentFamilies, extensionFamilies, families, mcpFamilies, fingerprint(), Batch, batch(), batchSize (+26 more)

### Community 108 - "client/package.json"
Cohesion: 0.09
Nodes (26): dependencies, @matka/protocol@workspace:*, @matka/trpc@workspace:*, @xterm/headless@6.0.0, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0 (+18 more)

### Community 109 - "RemoteAnswers"
Cohesion: 0.05
Nodes (28): canRun(), connectionOf(), isOffer(), RemoteAnswers, CodexThreads, codexThreads(), commandCalls, connected() (+20 more)

### Community 110 - "queue/package.json"
Cohesion: 0.13
Nodes (19): dependencies, bullmq@6.9.2, ioredis@6.2.0, @matka/protocol@workspace:*, zod@^4, devDependencies, @types/node@^24, typescript@~5.9.3 (+11 more)

### Community 111 - "client/src/terminal.ts"
Cohesion: 0.09
Nodes (13): gapWords, hex(), indexed(), Item, Output, OutputLine, OutputStream, palette (+5 more)

### Community 112 - "intervention.model.ts"
Cohesion: 0.05
Nodes (42): before(), Page, Position, position, AuditRow, cancellation, details, fate (+34 more)

### Community 113 - "until"
Cohesion: 0.12
Nodes (50): sleep(), claudeSettlesIn(), managed(), slowCloudRemote(), slowInterface(), slowResume(), slowSideQuestion(), childLineage() (+42 more)

### Community 114 - "mcp.routes.ts"
Cohesion: 0.28
Nodes (11): createMcpController(), logUnexpected(), mcpAuth(), check(), limitConnection(), rateLimit(), mcpRoutes(), McpEnv (+3 more)

### Community 115 - "lab/mcp.ts"
Cohesion: 0.07
Nodes (26): agents, args, ask(), audit(), bridges, Connected, Evidence, handedOff() (+18 more)

### Community 116 - "LogStore"
Cohesion: 0.13
Nodes (4): LogStore, noteSize(), transaction(), started()

### Community 117 - "PendingBytes"
Cohesion: 0.18
Nodes (5): PendingBytes, BatchProducer, BatchWorkers, NotYet, queue()

### Community 118 - "session.service.ts"
Cohesion: 0.10
Nodes (18): readEntry(), commandsSchema, payloadSchema, SessionService, toBody(), toSummary(), toTimeline(), TerminalService (+10 more)

### Community 119 - "v1/terminal.ts"
Cohesion: 0.05
Nodes (38): signalSchema, LIVE_PROTOCOL, liveCloseCodes, LiveMessage, liveMessageSchema, LiveRequest, liveRequestSchema, MAX_LIVE_BYTES (+30 more)

### Community 120 - "local/hook.ts"
Cohesion: 0.07
Nodes (26): ActivityFeed, agentProcess(), childrenOf(), lookUp(), Row, shellsOf(), handler(), describe() (+18 more)

### Community 121 - "AccountPage.tsx"
Cohesion: 0.09
Nodes (39): AccountPage(), CenteredPage(), NotConfigured(), pages, Agents(), AgentsPage(), metadata, ActivateDevice() (+31 more)

### Community 122 - "v1/batch.ts"
Cohesion: 0.07
Nodes (29): Batch, BATCH_VERSION, BatchKind, batchKindSchema, BatchRejection, batchRejectionSchema, BatchReply, batchReplySchema (+21 more)

### Community 123 - "mcp/world.ts"
Cohesion: 0.04
Nodes (62): everything, access, change, Choice, create, inbox, layout, mcpBrowser (+54 more)

### Community 124 - "fleet.ts"
Cohesion: 0.07
Nodes (37): expected(), add(), Agent, answer(), began, CLAUDES, clock(), closing (+29 more)

### Community 125 - "Live.tsx"
Cohesion: 0.14
Nodes (20): ControlProps, Controls(), Intervention(), Message(), Permission(), Question(), Questions(), TextArea() (+12 more)

### Community 126 - "until"
Cohesion: 0.16
Nodes (16): labRoot, matkaTracksOnlyA(), slowCloudSharesOnlyA(), bridge, cloudJourney(), connectOutside(), PORT, Session (+8 more)

### Community 127 - "Health.tsx"
Cohesion: 0.21
Nodes (3): root, Health(), Page()

### Community 128 - "real.ts"
Cohesion: 0.09
Nodes (38): api, approving(), began, bridges, check(), [, claims = ""], complete(), content() (+30 more)

### Community 129 - "SessionRegistry"
Cohesion: 0.19
Nodes (3): keyOf(), SessionRegistry, TrackingError

### Community 130 - "lab/launch.ts"
Cohesion: 0.08
Nodes (27): run(), installed(), out, root, binary, Command, direct(), events (+19 more)

### Community 131 - "new/NewAgent.tsx"
Cohesion: 0.22
Nodes (23): AgentProps, Asked, ChangeProps, Choices(), ControlProps, LaunchControls(), Receipt(), Resume() (+15 more)

### Community 132 - "DevicePrincipal"
Cohesion: 0.10
Nodes (24): batchDigest(), BatchOutcome, BatchService, Content, entryId(), isWithdrawn(), ReadBatch, readBatch() (+16 more)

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
Cohesion: 0.13
Nodes (19): devDependencies, eslint@^10.17.0, prettier@^3.7.0, turbo@2.11.17, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, engines (+11 more)

### Community 137 - "layout.tsx"
Cohesion: 0.24
Nodes (5): ErrorPage(), GlobalError(), metadata, theme, viewport

### Community 138 - "DeviceLink"
Cohesion: 0.06
Nodes (18): deliver(), idFrom(), sha256(), DeviceLink, isOlderServer(), LinkTimings, reasonOf(), retryAfter() (+10 more)

### Community 139 - "ingestion.integration.test.ts"
Cohesion: 0.23
Nodes (8): at(), bodies, Body, device(), event(), machine(), newRun(), statuses

### Community 140 - "app.ts"
Cohesion: 0.12
Nodes (21): AppOptions, createApp(), createHttpServer(), limits, NodeHandler, withAccessLog(), classify(), errorHandler() (+13 more)

### Community 141 - "Agents.tsx"
Cohesion: 0.10
Nodes (22): AccessFields(), Choice(), Grant, Group(), scopes, smallestGrant, Targets, toggled() (+14 more)

### Community 142 - "ref_matka_client"
Cohesion: 0.09
Nodes (21): device, enter(), press(), renderLive(), request, session, setup(), Activation() (+13 more)

### Community 143 - "StorageError"
Cohesion: 0.08
Nodes (33): Config, configSchema, credentialsSchema, origin, Store, launchesPath(), Outcome, rowSchema (+25 more)

### Community 144 - "grok.ts"
Cohesion: 0.12
Nodes (32): Adapter, blockPrompt(), common, createNormalizer(), Dialect, foreignFields, foreignVariables, Ignored (+24 more)

### Community 145 - "ref_node_path"
Cohesion: 0.05
Nodes (73): Body, ClientFailure, createDaemonClient(), exchange(), Options, answer(), Daemon, DaemonOptions (+65 more)

### Community 147 - "intervention.service.ts"
Cohesion: 0.13
Nodes (18): CommandService, decisionOf(), Delivery, InterventionService, metadataSchema, needsPerson(), reasonOf(), requestOf() (+10 more)

### Community 148 - "InterventionBook"
Cohesion: 0.15
Nodes (4): InterventionBook, add(), approve, shell

### Community 149 - "screens.test.tsx"
Cohesion: 0.10
Nodes (23): at(), event(), Fake, fakeApi(), fakeStream(), metrics, question(), session() (+15 more)

### Community 151 - "transcript.model.ts"
Cohesion: 0.08
Nodes (22): EventRow, NewEvent, listStartableDevices(), activeConnection, assigned(), ownerOf(), Reader, startableDevice() (+14 more)

### Community 152 - "screens/Session.tsx"
Cohesion: 0.19
Nodes (23): useAccount(), useScreenResource(), Device(), Devices(), answerText(), Earlier(), Event, Fact() (+15 more)

### Community 153 - "src/agents.ts"
Cohesion: 0.14
Nodes (11): actions, agentActionText(), clientNames, connectionStates, isChange(), messageStates, outcomes, SetupStep (+3 more)

### Community 154 - "src/reader.ts"
Cohesion: 0.15
Nodes (22): seen(), Advice, Api, deadline(), isLimited(), isOutage(), isSignedOut(), isUnreached() (+14 more)

### Community 155 - "tracking.test.ts"
Cohesion: 0.15
Nodes (9): end, observation(), prompt, resumed, send(), started, stop, tool (+1 more)

### Community 157 - "eslint.config.js"
Cohesion: 0.33
Nodes (4): database, transport, typescript-eslint@^8.50.0, typescript-eslint

### Community 158 - "live.test.ts"
Cohesion: 0.13
Nodes (12): listen(), getTicket(), run(), LiveConnection, LiveOptions, LiveState, pause(), Ticket (+4 more)

### Community 159 - "auth/service.ts"
Cohesion: 0.06
Nodes (42): openBrowser(), activationPage(), AuthDeps, AuthService, cancelled(), createAuthService(), finish(), undo() (+34 more)

### Community 160 - "logs/store.ts"
Cohesion: 0.09
Nodes (22): DELAYED_AFTER, deliveryDefaults, DeliveryOptions, Wait, isAlive(), LogOptions, batchRow, Body (+14 more)

### Community 162 - "routes/index.ts"
Cohesion: 0.22
Nodes (21): createAuthController(), PollRequest, createDeviceController(), createIngestionController(), createInterventionController(), Input, createMessageController(), deviceAuth() (+13 more)

### Community 163 - "client/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 164 - "mcp/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 165 - "antigravity.ts"
Cohesion: 0.14
Nodes (15): Meaning, antigravity, callSchema, common, stateSchema, translate(), cursor, answerLike() (+7 more)

### Community 166 - "client/tsconfig.json"
Cohesion: 0.29
Nodes (6): compilerOptions, lib, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 167 - "dependencies"
Cohesion: 0.07
Nodes (27): dependencies, @clerk/expo@^4.18.11, expo-constants@~58.0.16, expo-linking@~58.0.18, expo-router@~58.1.2, expo-splash-screen@~58.0.16, expo-system-ui@~58.0.7, @matka/client@workspace:* (+19 more)

### Community 168 - "mcp/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 169 - "ref_matka_protocol"
Cohesion: 0.05
Nodes (76): createAuthRuntime(), names, soon, baseEnv, compact, setup(), Peer, Services (+68 more)

### Community 170 - "src/launches.ts"
Cohesion: 0.19
Nodes (9): readSetting(), Setting, effortChoices(), effortHelp(), launchPromptProblem(), modelHelp(), modelSource(), exactly() (+1 more)

### Community 171 - "worker-containers.ts"
Cohesion: 0.09
Nodes (23): listenToOthers(), machine(), page(), process(), raw(), Server, settings, close (+15 more)

### Community 174 - "coordinator.ts"
Cohesion: 0.16
Nodes (9): Answer, Call, Coordinator, Json, Setup, strip(), connect(), standInSite() (+1 more)

### Community 176 - "launch.model.ts"
Cohesion: 0.08
Nodes (26): acceptPoll(), insertAuthRequest(), seconds(), insertIntervention(), listUndelivered(), lockDelivery(), abandonLaunches(), Closed (+18 more)

### Community 177 - "remote-agent.ts"
Cohesion: 0.08
Nodes (20): api, at, earlier, harness, main, offer, projectId, ready (+12 more)

### Community 178 - "agents/setup.ts"
Cohesion: 0.16
Nodes (13): agentSetup, { applyPlan, planSetup, planUninstall }, everything(), files, grouped(), Json, Of, programs (+5 more)

### Community 180 - "TerminalSanitizer"
Cohesion: 0.16
Nodes (7): HIDDEN, secretSpans(), Span, Mark, TerminalSanitizer, clean(), sample

### Community 181 - "launch/service.ts"
Cohesion: 0.04
Nodes (82): Api, ApiError, ApiFailure, createApi(), call(), readBounded(), retryAfter(), Options (+74 more)

### Community 182 - "sharing.test.ts"
Cohesion: 0.20
Nodes (9): categories, SUBAGENT_DETAILS, toBody(), toRunEvent(), withoutSubagentDetails(), done, opened, uuid() (+1 more)

### Community 183 - "World"
Cohesion: 0.19
Nodes (6): idle(), print(), pair(), session(), journey(), World

### Community 184 - "LogDelivery"
Cohesion: 0.20
Nodes (4): LogDelivery, StoredBatch, deliver(), open()

### Community 185 - "v1/subagents.ts"
Cohesion: 0.13
Nodes (14): SessionAgent, subagentKindSchema, MAX_SUBAGENT_EVENTS, MAX_SUBAGENTS, Subagent, SubagentCoverage, subagentCoverageSchema, SubagentList (+6 more)

### Community 186 - "mcp-site.ts"
Cohesion: 0.11
Nodes (22): playwright-core, Api, clerkSite(), Site, Someone, pair(), chromiumPath(), clerk() (+14 more)

### Community 187 - "scripts"
Cohesion: 0.33
Nodes (6): scripts, build, lint, lint:fix, test, typecheck

### Community 188 - "message.service.ts"
Cohesion: 0.25
Nodes (5): digest(), isOpen(), MessageService, toView(), sessionChange()

### Community 189 - "src/intervention.ts"
Cohesion: 0.15
Nodes (21): askSchema, clean(), createDescriber(), decision(), DescribeOptions, describePermission(), describeQuestion(), field() (+13 more)

### Community 190 - "lab/world.ts"
Cohesion: 0.06
Nodes (40): ClaudeHost, CodexOptions, configure(), events, hookToml(), installedHooks(), Transport, oneDaemon() (+32 more)

### Community 191 - "src/subagents.ts"
Cohesion: 0.17
Nodes (8): coverage, SubagentNode, subagentNotes(), subagentStates, SubagentTree, times(), toolWords, agentNames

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

### Community 196 - "ref_react"
Cohesion: 0.23
Nodes (8): label(), labels, TabsLayout(), sortQuestions(), useTimeLeft(), Inbox(), QuestionRow, summary()

### Community 197 - "client/src/commands.ts"
Cohesion: 0.13
Nodes (6): about, AgentCommand, agentCommands, CommandCatalog, own, settings

### Community 198 - "batch-ingress.ts"
Cohesion: 0.17
Nodes (10): About, accepted(), BatchIngress, BatchStore, Budget, head(), ingressDefaults, later() (+2 more)

### Community 200 - "dependencies"
Cohesion: 0.13
Nodes (15): dependencies, hono@^4, @hono/node-server@^1.19.0, @matka/core@workspace:*, @matka/db@workspace:*, @matka/logger@workspace:*, @matka/mcp@workspace:*, morgan@^1.12.1 (+7 more)

### Community 201 - "Question.tsx"
Cohesion: 0.25
Nodes (12): Answer(), ControlProps, Controls(), Intervention(), latest(), Message(), Permission(), Questions() (+4 more)

### Community 202 - "bootstrap.ts"
Cohesion: 0.05
Nodes (42): attachShutdown(), defaultDeps, listen(), ServerRuntimeDeps, startServer(), ClerkConfig, connect(), createClerkOAuthClients() (+34 more)

### Community 203 - "expo-router"
Cohesion: 0.24
Nodes (8): ActivityRoute(), OutputRoute(), QuestionRoute(), SessionRoute(), ActivityScreen(), Entry(), NotFound(), expo-router

### Community 204 - "dashboard.test.tsx"
Cohesion: 0.12
Nodes (19): Activity(), ActivityView(), Events(), outcomes, Place(), Questions(), what(), ActivityPage() (+11 more)

### Community 205 - "ref_node_os"
Cohesion: 0.06
Nodes (32): Arrival, Machine, Order, Report, limits, limits, out, problems (+24 more)

### Community 206 - "ref_node_process"
Cohesion: 0.14
Nodes (9): rootEnv, packageDir, rootEnv, rootEnv, android, env, mobile, repo (+1 more)

### Community 207 - "jest.nativewind.cjs"
Cohesion: 0.29
Nodes (6): css, {
  cssToReactNativeRuntime,
}, { execFileSync }, { StyleSheet }, react-native-css-interop@0.2.7, react-native-css-interop

### Community 208 - "capabilities.ts"
Cohesion: 0.20
Nodes (8): capabilities, CapabilityRecord, evidence, known, note, recordSchema, { agents }, root

### Community 210 - "[id]/Session.tsx"
Cohesion: 0.13
Nodes (30): Device(), DeviceList(), useAnswered(), LiveStatus(), useResource(), final, Follow(), OpenQuestions() (+22 more)

### Community 211 - "subagents.test.ts"
Cohesion: 0.23
Nodes (6): Seen, SubagentRow, subagentsOf(), of(), parents(), states()

### Community 212 - "expo"
Cohesion: 0.29
Nodes (6): { getDefaultConfig }, { withNativeWind }, expo@58.1.5, nativewind@^4.2.1, expo, nativewind

### Community 213 - "services/src/auth.ts"
Cohesion: 0.15
Nodes (11): AuthService, Submitted, HumanPrincipal, HumanVerifier, OAuthVerifier, Principal, VerifiedOAuthToken, OUTPUT_START (+3 more)

### Community 214 - "launch.service.ts"
Cohesion: 0.09
Nodes (14): isFinal(), LaunchDelivery, LaunchService, rank, refuse(), SILENCE, stateOf(), Wanted (+6 more)

### Community 215 - "scripts"
Cohesion: 0.29
Nodes (7): scripts, build, dev, lint, lint:fix, test, typecheck

### Community 216 - "adapters.test.ts"
Cohesion: 0.16
Nodes (10): hasMarkOfOther(), isRunByOther(), renaming(), eventOf(), fixture(), fixtures, guests, hosts (+2 more)

### Community 217 - "jest"
Cohesion: 0.40
Nodes (5): jest, preset, setupFiles, setupFilesAfterEnv, testMatch

### Community 218 - "@expo/dom-webview@~58.0.2"
Cohesion: 0.33
Nodes (4): @expo/dom-webview@~58.0.2, react-native-screens@~4.31.0, @expo/dom-webview, react-native-screens

### Community 220 - "scripts"
Cohesion: 0.20
Nodes (10): scripts, android, build, compat, dev, ios, lint, lint:fix (+2 more)

## Knowledge Gaps
- **49 isolated node(s):** `./tsconfig.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `./tsconfig.json`, `./tsconfig.json` (+44 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 2494 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **33 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `drizzle-orm` connect `server/package.json` to `models/index.ts`, `mcp-connection.model.ts`, `intervention.model.ts`, `launch.model.ts`, `db/package.json`, `transcript.model.ts`, `db/src/index.ts`?**
  _High betweenness centrality (0.030) - this node is a cross-community bridge._
- **What connects `./tsconfig.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json` to the rest of the system?**
  _49 weakly-connected nodes found - possible missing edges._
- **Should `server/package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.06172839506172839 - nodes in this community are weakly interconnected._
- **Why does `ClaudeHost` connect `lab/world.ts` to `ref_node_fs`, `lab/codex.ts`, `Bench`?**
  _High betweenness centrality (0.021) - this node is a cross-community bridge._
- **Should `commands/registry.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06639839034205232 - nodes in this community are weakly interconnected._
- **Should `src/tools.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.050505050505050504 - nodes in this community are weakly interconnected._
- **Should `CI Checks Workflow` be split into smaller, more focused modules?**
  _Cohesion score 0.05893719806763285 - nodes in this community are weakly interconnected._