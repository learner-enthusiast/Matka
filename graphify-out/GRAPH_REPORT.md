# Graph Report - Matka  (2026-12-29)

## Corpus Check
- 707 files · ~599,216 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 13 file(s) not represented in the graph (top: (none) 6, .example 3, .css 3)

## Summary
- 6285 nodes · 15740 edges · 218 communities (197 shown, 21 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 667 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `3c06213c`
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
- Question.tsx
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
- Terminal
- tracking/index.ts
- lab/dashboard.ts
- agent-probe/tsconfig.build.json
- app/_layout.tsx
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
- intervention.model.ts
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
- daemon.ts
- AccountPage.tsx
- v1/batch.ts
- mcp/protocol.ts
- fleet.ts
- Live.tsx
- until
- Health.tsx
- real.ts
- SessionRegistry
- ref_node_fs
- new/NewAgent.tsx
- DevicePrincipal
- cli-package.mjs
- mobile.ts
- gate/tsconfig.json
- package.json
- layout.tsx
- DeviceLink
- ingestion.integration.test.ts
- ref_node_http
- Agents.tsx
- ref_matka_client
- StorageError
- grok.ts
- runtime.test.ts
- ConnectionPrincipal
- intervention.service.ts
- InterventionBook
- screens.test.tsx
- Phone
- answers.ts
- ingestion-cli.integration.test.ts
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
- extension/runs.ts
- mcp/tsconfig.json
- ref_matka_protocol
- src/launches.ts
- worker-containers.ts
- env.d.ts
- jest.setup.cjs
- families/api.ts
- launch.model.ts
- remote-agent.ts
- clerk.test.ts
- Receiver
- TerminalSanitizer
- uploader.test.ts
- sharing.test.ts
- World
- LogDelivery
- v1/subagents.ts
- Stack
- scripts
- message.service.ts
- src/intervention.ts
- lab/world.ts
- src/subagents.ts
- worker/tsconfig.build.json
- queue/tsconfig.build.json
- worker/tsconfig.json
- queue/tsconfig.json
- commands/logs.ts
- client/src/commands.ts
- batch-ingress.ts
- launch/service.ts
- .read
- bootstrap.ts
- expo-router
- dashboard.test.tsx
- ref_node_os
- ref_node_process
- capabilities.ts
- FakeSocket
- [id]/Session.tsx
- subagents.test.ts
- services/src/auth.ts
- launch.service.ts
- adapters.test.ts
- remote-lab.ts
- scripts
- BatchLink
- client/src/index.ts

## God Nodes (most connected - your core abstractions)
1. `Bench` - 106 edges
2. `until()` - 72 edges
3. `LogStore` - 68 edges
4. `same()` - 63 edges
5. `StorageError` - 62 edges
6. `buildHarness()` - 61 edges
7. `sleep()` - 60 edges
8. `check()` - 58 edges
9. `Muted()` - 54 edges
10. `until()` - 52 edges

## Surprising Connections (you probably didn't know these)
- `submit()` --indirect_call--> `entry()`  [INFERRED]
  apps/cli/src/ui/use-command-activity.ts → packages/client/test/agents.test.ts
- `selectSummaries()` --indirect_call--> `waiting()`  [INFERRED]
  packages/db/src/models/session.model.ts → scripts/gate/lab/real.ts
- `run()` --indirect_call--> `direct()`  [INFERRED]
  apps/cli/test/sessions.test.tsx → scripts/agent-probe/lab/launch.ts
- `deadlineScenario()` --calls--> `LogStore`  [EXTRACTED]
  scripts/gate/src/families/extension/output.ts → apps/cli/src/logs/store.ts
- `deliveryScenario()` --calls--> `LogStore`  [EXTRACTED]
  scripts/gate/src/families/extension/output.ts → apps/cli/src/logs/store.ts

## Import Cycles
- None detected.

## Communities (218 total, 21 thin omitted)

### Community 0 - "server/package.json"
Cohesion: 0.06
Nodes (67): EventRow, NewEvent, approvalAudit, pendingInputs, deviceCredentials, devices, agentEnum, answerChannelEnum (+59 more)

### Community 1 - "commands/registry.ts"
Cohesion: 0.05
Nodes (67): AuthService, Pairing, availableCommands(), Choice, Command, commands, Context, execute() (+59 more)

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
Cohesion: 0.03
Nodes (79): css, {
  cssToReactNativeRuntime,
}, { execFileSync }, { StyleSheet }, { getDefaultConfig }, { withNativeWind }, dependencies, @clerk/expo@^4.18.11 (+71 more)

### Community 9 - "server.ts"
Cohesion: 0.05
Nodes (54): dependencies, @matka/core@workspace:*, @matka/protocol@workspace:*, @matka/services@workspace:*, @trpc/client@^11, @trpc/server@^11, devDependencies, @types/node@^24 (+46 more)

### Community 10 - "expo"
Cohesion: 0.11
Nodes (17): allowBackup, blockedPermissions, package, expo, android, backgroundColor, ios, name (+9 more)

### Community 11 - "families/index.ts"
Cohesion: 0.02
Nodes (109): fast-check, failing, failures, family, [name, seedText, countText, file], passed, [seed, count], started (+101 more)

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
Cohesion: 0.09
Nodes (45): defaultDirectory(), logsPath(), runHere(), runManaged(), attachTo(), builtEntry(), Detached, ensureDetached() (+37 more)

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
Cohesion: 0.12
Nodes (21): codeWords, Outcome, SignInScreen(), advance(), attempt(), begin(), sendFirstCode(), show() (+13 more)

### Community 26 - "v1/mcp.ts"
Cohesion: 0.04
Nodes (52): AGENTS_PATH, connectionInputSchema, connectionListSchema, ConnectionView, connectionViewSchema, CreateConnectionInput, createConnectionInputSchema, cursor (+44 more)

### Community 27 - "prompts.ts"
Cohesion: 0.10
Nodes (19): decide, Decision, generationOf(), kinds, Line, Link, attempt(), Outcome (+11 more)

### Community 28 - "CLI Build TypeScript Config"
Cohesion: 0.20
Nodes (9): compilerOptions, jsx, module, moduleResolution, types, extends, include, ../../tsconfig.base.json (+1 more)

### Community 29 - "Metro and NativeWind Setup"
Cohesion: 0.22
Nodes (8): compilerOptions, jsx, module, moduleResolution, types, extends, include, ../../tsconfig.base.json

### Community 30 - "output.ts"
Cohesion: 0.08
Nodes (26): piece(), started(), answers, answerTo(), cleaning, Cleaning, dangerous, deadline (+18 more)

### Community 31 - "Bench"
Cohesion: 0.14
Nodes (52): activatedSessions(), Bench, activateOneOfTwo(), asyncRewakeIdle(), asyncRewakeRacesUserInput(), asyncRewakeTimeout(), childLineage(), Claude (+44 more)

### Community 32 - "v1/launch.ts"
Cohesion: 0.04
Nodes (55): byAgent, choices, KeptConversation, keptConversationSchema, LAUNCH_TTL_SECONDS, LAUNCH_VERSION, LaunchAgent, launchAgentSchema (+47 more)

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
Cohesion: 0.22
Nodes (18): healthController, createLiveController(), createStreamController(), streamLimits, humanAuth(), allowedOrigin(), browserCors(), check() (+10 more)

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
Nodes (42): sleep(), socketListener(), activateOneOfTwo(), asyncStopHookDoesNotWake(), block, childLineage(), Client, field() (+34 more)

### Community 62 - "db/src/index.ts"
Cohesion: 0.06
Nodes (38): dependencies, drizzle-orm@^0.44.0, pg@^8.16.0, connectDatabase(), ConnectDatabaseConfig, DatabaseHandle, DatabaseLogEvent, DatabaseLogger (+30 more)

### Community 63 - "runtime/history.ts"
Cohesion: 0.08
Nodes (34): describe(), handleHook(), HookOptions, HookOutput, problem(), readInput(), runHook(), withProfile() (+26 more)

### Community 64 - "Question.tsx"
Cohesion: 0.13
Nodes (53): NewAgentRoute(), useAccount(), useScreenResource(), newKey(), Device(), Devices(), AgentProps, ChangeModel() (+45 more)

### Community 65 - "models/index.ts"
Cohesion: 0.08
Nodes (24): DeviceAuthRequestRow, activeCredential(), findActiveCredential(), findCredential(), insertCredential(), isCredentialActive(), isCredentialEnding(), isCredentialUnrevoked() (+16 more)

### Community 66 - "core/package.json"
Cohesion: 0.11
Nodes (21): dependencies, @matka/protocol@workspace:*, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports, ./tracking (+13 more)

### Community 67 - "payloads.ts"
Cohesion: 0.04
Nodes (75): agentLife, { createDaemonClient }, forget, goOn(), { handleHook }, ids, Model, moment (+67 more)

### Community 68 - "v1/intervention.ts"
Cohesion: 0.04
Nodes (41): AgentQuestion, agentQuestionSchema, CancelReason, COMMAND_SECONDS, DeviceFrame, deviceFrameSchema, INTERVENTION_VERSION, InterventionDecision (+33 more)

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
Nodes (42): AccountLayout(), AccountRoute(), label(), labels, TabsLayout(), Account, AccountContext, AccountProvider() (+34 more)

### Community 73 - "v1/dashboard.ts"
Cohesion: 0.05
Nodes (43): ACTIVITY_PATH, ActivityEntry, activityEntrySchema, ActivityInput, activityInputSchema, activityPageSchema, AuditEntry, auditEntrySchema (+35 more)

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

### Community 80 - "Terminal"
Cohesion: 0.21
Nodes (20): claudeSettlesIn(), managed(), slowCloudRemote(), slowInterface(), slowResume(), slowSideQuestion(), codexSettlesIn(), slowCloudRemote() (+12 more)

### Community 81 - "tracking/index.ts"
Cohesion: 0.17
Nodes (13): Entry, Verdict, Change, iso(), limits, Options, Run, RunEnd (+5 more)

### Community 82 - "lab/dashboard.ts"
Cohesion: 0.07
Nodes (41): playwright-core, actions(), approve(), args, ask(), Evidence, Journey, journeys (+33 more)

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
Cohesion: 0.05
Nodes (96): backupLine(), doctor(), runDaemon(), setup(), SetupOptions, uninstall(), ask(), modelsOf() (+88 more)

### Community 87 - "v1/local.ts"
Cohesion: 0.03
Nodes (62): Activity, activitySchema, AgentKind, agentKindSchema, agentProcessSchema, agentSessionIdSchema, AgentStatus, change (+54 more)

### Community 88 - "commands/sessions.ts"
Cohesion: 0.05
Nodes (97): ApiFailure, agents, agentWords, block(), failures, messages(), pairingChanged(), Result (+89 more)

### Community 89 - "v1/link.ts"
Cohesion: 0.05
Nodes (39): decideInputSchema, launchCommandSchema, launchOfferRequestSchema, launchOfferResponseSchema, launchReportResponseSchema, launchReportSchema, actorSchema, Command (+31 more)

### Community 90 - "device-socket.ts"
Cohesion: 0.09
Nodes (30): Kind, line(), linkDefaults, LinkServices, messageLimit(), Peer, Speaker, speakLegacy() (+22 more)

### Community 91 - "Launches"
Cohesion: 0.12
Nodes (6): Launched, LaunchJournal, LaunchPolicy, Launches, Refusal, Run

### Community 92 - "adapters/package.json"
Cohesion: 0.11
Nodes (22): dependencies, @matka/protocol@workspace:*, zod@^4, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports (+14 more)

### Community 93 - "words.ts"
Cohesion: 0.08
Nodes (22): auditWords, choose(), chosen(), decisionNotes, endWords, eventWords(), formats, kindWords (+14 more)

### Community 94 - "ref_matka_client"
Cohesion: 0.16
Nodes (12): session, show(), Command(), CommandList(), Picker(), Confirm(), Progress(), Steer() (+4 more)

### Community 95 - "upgrade.ts"
Cohesion: 0.05
Nodes (38): cleanups, principal, Command, linkSocket(), testAuthority(), world(), approve, asking() (+30 more)

### Community 96 - "Outbox"
Cohesion: 0.10
Nodes (9): withdrawAll(), memoryName(), Outbox, outboxPath(), parseMemory(), conversationOf(), Sharing, open() (+1 more)

### Community 97 - "ingestion.ts"
Cohesion: 0.05
Nodes (36): ContinueRunRequest, continueRunRequestSchema, ContinueRunResponse, continueRunResponseSchema, EndRunRequest, endRunRequestSchema, EndRunResponse, endRunResponseSchema (+28 more)

### Community 98 - "adapter.ts"
Cohesion: 0.11
Nodes (23): Capabilities, common, Dialect, foreignFields, foreignVariables, hasMarkOfOther(), HookFile, HookRegistration (+15 more)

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
Cohesion: 0.06
Nodes (73): listenToOthers(), connectSocket(), device(), ask(), run(), until(), askInput(), bash() (+65 more)

### Community 106 - "queue/src/index.ts"
Cohesion: 0.13
Nodes (16): CommandProducer, commandQueueNames, CommandQueueOptions, CommandWorkerOptions, CommandWorkers, refusalOf(), submissionId(), SubmissionState (+8 more)

### Community 107 - "intervention.model.ts"
Cohesion: 0.07
Nodes (20): acceptPoll(), insertAuthRequest(), seconds(), AuditRow, cancellation, details, fate, getIntervention() (+12 more)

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
Cohesion: 0.07
Nodes (34): before(), Page, Position, position, findOwnedIntervention(), listAudit(), listMcpAudit(), getMessage() (+26 more)

### Community 113 - "until"
Cohesion: 0.10
Nodes (40): subagentsOf(), HookRecord, askingInSilence, childLineage(), collected, copyOf(), enter(), Guest (+32 more)

### Community 114 - "mcp.routes.ts"
Cohesion: 0.18
Nodes (15): AppOptions, createMcpController(), createTrpcController(), classify(), errorHandler(), frameworkCodes, logUnexpected(), notFoundHandler() (+7 more)

### Community 115 - "lab/mcp.ts"
Cohesion: 0.06
Nodes (29): Answer, Call, Coordinator, Json, Setup, strip(), agents, args (+21 more)

### Community 116 - "LogStore"
Cohesion: 0.13
Nodes (5): bodyLength(), LogStore, missing(), noteSize(), transaction()

### Community 117 - "PendingBytes"
Cohesion: 0.18
Nodes (5): PendingBytes, BatchProducer, BatchWorkers, NotYet, queue()

### Community 118 - "session.service.ts"
Cohesion: 0.10
Nodes (18): readEntry(), commandsSchema, payloadSchema, SessionService, toBody(), toSummary(), toTimeline(), TerminalService (+10 more)

### Community 119 - "v1/terminal.ts"
Cohesion: 0.05
Nodes (38): signalSchema, LIVE_PROTOCOL, liveCloseCodes, LiveMessage, liveMessageSchema, LiveRequest, liveRequestSchema, MAX_LIVE_BYTES (+30 more)

### Community 120 - "daemon.ts"
Cohesion: 0.08
Nodes (31): LaunchOptions, ActivityFeed, exchange(), answer(), bind(), clearStaleSocket(), DaemonOptions, Ending (+23 more)

### Community 121 - "AccountPage.tsx"
Cohesion: 0.11
Nodes (34): AccountPage(), CenteredPage(), NotConfigured(), pages, Agents(), AgentsPage(), metadata, ActivateDevice() (+26 more)

### Community 122 - "v1/batch.ts"
Cohesion: 0.07
Nodes (29): Batch, BATCH_VERSION, BatchKind, batchKindSchema, BatchRejection, batchRejectionSchema, BatchReply, batchReplySchema (+21 more)

### Community 123 - "mcp/protocol.ts"
Cohesion: 0.09
Nodes (19): args, cursor, envelope, Field, fields, key, limit, mcpProtocol (+11 more)

### Community 124 - "fleet.ts"
Cohesion: 0.07
Nodes (37): expected(), add(), Agent, answer(), began, CLAUDES, clock(), closing (+29 more)

### Community 125 - "Live.tsx"
Cohesion: 0.12
Nodes (24): ControlProps, Controls(), Intervention(), Message(), Permission(), Question(), Questions(), TextArea() (+16 more)

### Community 126 - "until"
Cohesion: 0.12
Nodes (29): Json, labRoot, until(), matkaTracksOnlyA(), slowCloudSharesOnlyA(), bridge, cloudJourney(), connectOutside() (+21 more)

### Community 127 - "Health.tsx"
Cohesion: 0.11
Nodes (8): root, connection(), message, query(), setup(), client, Health(), Page()

### Community 128 - "real.ts"
Cohesion: 0.09
Nodes (38): api, approving(), began, bridges, check(), [, claims = ""], complete(), content() (+30 more)

### Community 129 - "SessionRegistry"
Cohesion: 0.19
Nodes (3): keyOf(), SessionRegistry, TrackingError

### Community 130 - "ref_node_fs"
Cohesion: 0.04
Nodes (50): agentProcess(), childrenOf(), lookUp(), Row, shellsOf(), event(), start(), clock() (+42 more)

### Community 131 - "new/NewAgent.tsx"
Cohesion: 0.28
Nodes (16): AgentProps, ChangeModel(), Choices(), ControlProps, LaunchControls(), Receipt(), Resume(), Stop() (+8 more)

### Community 132 - "DevicePrincipal"
Cohesion: 0.10
Nodes (24): batchDigest(), BatchOutcome, BatchService, Content, entryId(), isWithdrawn(), ReadBatch, readBatch() (+16 more)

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
Cohesion: 0.13
Nodes (19): devDependencies, eslint@^10.17.0, prettier@^3.7.0, turbo@2.11.17, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, engines (+11 more)

### Community 137 - "layout.tsx"
Cohesion: 0.24
Nodes (5): ErrorPage(), GlobalError(), metadata, theme, viewport

### Community 138 - "DeviceLink"
Cohesion: 0.06
Nodes (23): account(), DeviceLink, isOlderServer(), linkDefaults, LinkListener, LinkTimings, Outgoing, priority (+15 more)

### Community 139 - "ingestion.integration.test.ts"
Cohesion: 0.23
Nodes (8): at(), bodies, Body, device(), event(), machine(), newRun(), statuses

### Community 140 - "ref_node_http"
Cohesion: 0.21
Nodes (10): limits, NodeHandler, withAccessLog(), nodeTrace(), REQUEST_ID_HEADER, requestId, RequestTrace, startTrace() (+2 more)

### Community 141 - "Agents.tsx"
Cohesion: 0.12
Nodes (29): ActivityView(), Events(), outcomes, Place(), Questions(), what(), AccessFields(), Choice() (+21 more)

### Community 142 - "ref_matka_client"
Cohesion: 0.09
Nodes (22): device, enter(), press(), renderLive(), request, session, setup(), Activation() (+14 more)

### Community 143 - "StorageError"
Cohesion: 0.09
Nodes (27): Config, configSchema, credentialsSchema, origin, Store, launchesPath(), Outcome, rowSchema (+19 more)

### Community 144 - "grok.ts"
Cohesion: 0.12
Nodes (27): Adapter, blockPrompt(), createNormalizer(), kindOf(), localOnly, named(), Payload, projectLabel() (+19 more)

### Community 145 - "runtime.test.ts"
Cohesion: 0.07
Nodes (41): createDaemonClient(), rowSchema, daemon(), status(), events, files, Guest, guests (+33 more)

### Community 147 - "intervention.service.ts"
Cohesion: 0.13
Nodes (18): CommandService, decisionOf(), Delivery, InterventionService, metadataSchema, needsPerson(), reasonOf(), requestOf() (+10 more)

### Community 148 - "InterventionBook"
Cohesion: 0.15
Nodes (4): InterventionBook, add(), approve, shell

### Community 149 - "screens.test.tsx"
Cohesion: 0.13
Nodes (18): at(), event(), Fake, fakeApi(), fakeStream(), metrics, question(), session() (+10 more)

### Community 151 - "answers.ts"
Cohesion: 0.10
Nodes (23): Api, ApiError, createApi(), call(), readBounded(), retryAfter(), Options, Renewal (+15 more)

### Community 152 - "ingestion-cli.integration.test.ts"
Cohesion: 0.25
Nodes (8): directStore(), Agent, daemon(), fixtures, hook(), listen(), pair(), start()

### Community 153 - "src/agents.ts"
Cohesion: 0.17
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
Cohesion: 0.10
Nodes (35): openBrowser(), activationPage(), AuthDeps, cancelled(), createAuthService(), finish(), undo(), guarded() (+27 more)

### Community 160 - "logs/store.ts"
Cohesion: 0.12
Nodes (17): DELAYED_AFTER, deliveryDefaults, DeliveryOptions, Wait, isAlive(), LogOptions, batchRow, Body (+9 more)

### Community 162 - "routes/index.ts"
Cohesion: 0.17
Nodes (23): AuthRuntime, createAuthController(), PollRequest, createDeviceController(), createIngestionController(), createInterventionController(), Input, createMessageController() (+15 more)

### Community 163 - "client/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 164 - "mcp/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 165 - "antigravity.ts"
Cohesion: 0.17
Nodes (12): Meaning, antigravity, callSchema, common, stateSchema, translate(), answerLike(), clean() (+4 more)

### Community 166 - "client/tsconfig.json"
Cohesion: 0.29
Nodes (6): compilerOptions, lib, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 167 - "extension/runs.ts"
Cohesion: 0.13
Nodes (12): agent, awkward, { end, findTmux, host, isAlive, socketFor }, identity, ManagedRun, Model, Of, runs (+4 more)

### Community 168 - "mcp/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 169 - "ref_matka_protocol"
Cohesion: 0.05
Nodes (77): names, soon, compact, setup(), Peer, Services, setup(), Client (+69 more)

### Community 170 - "src/launches.ts"
Cohesion: 0.13
Nodes (10): BY_ID, BY_NAME, keptChoices(), launchPromptProblem(), modelHelp(), modelSource(), modeWords, reasons (+2 more)

### Community 171 - "worker-containers.ts"
Cohesion: 0.08
Nodes (21): close, connected(), container(), deliver(), docker(), during(), exec, Machine (+13 more)

### Community 174 - "families/api.ts"
Cohesion: 0.14
Nodes (12): access, Actor, actors, api, decide, ingest, listing, machine (+4 more)

### Community 176 - "launch.model.ts"
Cohesion: 0.06
Nodes (33): listDevicesByOwner(), Closed, closed, findLaunchOfSession(), getLaunch(), isUndeliveredLaunch(), listLaunches(), listStartableDevices() (+25 more)

### Community 177 - "remote-agent.ts"
Cohesion: 0.13
Nodes (9): api, at, earlier, harness, main, offer, projectId, ready (+1 more)

### Community 178 - "clerk.test.ts"
Cohesion: 0.28
Nodes (8): encode(), instance, now(), other, settings, token(), verifier, withApp

### Community 179 - "Receiver"
Cohesion: 0.36
Nodes (3): Gap, Receiver, runCapture()

### Community 180 - "TerminalSanitizer"
Cohesion: 0.14
Nodes (11): HIDDEN, isRandom(), redact(), rules, secretSpans(), Span, VALUE, Mark (+3 more)

### Community 181 - "uploader.test.ts"
Cohesion: 0.07
Nodes (27): Credentials, BlockReason, blockReasonSchema, Conversation, Job, Memory, memorySchema, NewEvent (+19 more)

### Community 182 - "sharing.test.ts"
Cohesion: 0.20
Nodes (9): categories, SUBAGENT_DETAILS, toBody(), toRunEvent(), withoutSubagentDetails(), done, opened, uuid() (+1 more)

### Community 183 - "World"
Cohesion: 0.15
Nodes (8): idle(), print(), ask(), pair(), session(), journey(), pair(), World

### Community 184 - "LogDelivery"
Cohesion: 0.20
Nodes (4): LogDelivery, StoredBatch, deliver(), open()

### Community 185 - "v1/subagents.ts"
Cohesion: 0.13
Nodes (14): SessionAgent, subagentKindSchema, MAX_SUBAGENT_EVENTS, MAX_SUBAGENTS, Subagent, SubagentCoverage, subagentCoverageSchema, SubagentList (+6 more)

### Community 186 - "Stack"
Cohesion: 0.20
Nodes (6): assertBuilt(), assertFree(), docker(), freePort(), Stack, until()

### Community 187 - "scripts"
Cohesion: 0.33
Nodes (6): scripts, build, lint, lint:fix, test, typecheck

### Community 188 - "message.service.ts"
Cohesion: 0.25
Nodes (5): digest(), isOpen(), MessageService, toView(), sessionChange()

### Community 189 - "src/intervention.ts"
Cohesion: 0.18
Nodes (17): askSchema, clean(), createDescriber(), decision(), DescribeOptions, describePermission(), describeQuestion(), field() (+9 more)

### Community 190 - "lab/world.ts"
Cohesion: 0.04
Nodes (50): Behavior, Experiment, firstPayloads(), isAlive(), JsonProcess, REAL, runLab(), sanitize() (+42 more)

### Community 191 - "src/subagents.ts"
Cohesion: 0.18
Nodes (7): coverage, SubagentNode, subagentNotes(), subagentStates, SubagentTree, times(), toolWords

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
Nodes (22): amount(), captureId(), captureLine(), captureNotice, confirm(), environmentOf(), findCapture(), keep() (+14 more)

### Community 197 - "client/src/commands.ts"
Cohesion: 0.17
Nodes (5): about, AgentCommand, agentCommands, CommandCatalog, agentNames

### Community 198 - "batch-ingress.ts"
Cohesion: 0.17
Nodes (10): About, accepted(), BatchIngress, BatchStore, Budget, head(), ingressDefaults, later() (+2 more)

### Community 200 - "launch/service.ts"
Cohesion: 0.17
Nodes (23): launch(), LAUNCH_USAGE, parseAllow(), refuse(), terms(), offerAll(), checkFolder(), DEFAULT_LIMIT (+15 more)

### Community 202 - "bootstrap.ts"
Cohesion: 0.06
Nodes (38): createApp(), createAuthRuntime(), attachShutdown(), defaultDeps, listen(), ServerRuntimeDeps, startServer(), ClerkConfig (+30 more)

### Community 203 - "expo-router"
Cohesion: 0.21
Nodes (10): ActivityRoute(), OutputRoute(), QuestionRoute(), SessionRoute(), ActivityScreen(), Entry(), NotFound(), Line (+2 more)

### Community 204 - "dashboard.test.tsx"
Cohesion: 0.13
Nodes (12): Activity(), ActivityPage(), metadata, readView(), View, ask, machine, noLaunches (+4 more)

### Community 205 - "ref_node_os"
Cohesion: 0.03
Nodes (66): Arrival, Machine, Order, Report, agentFamilies, extensionFamilies, families, mcpFamilies (+58 more)

### Community 206 - "ref_node_process"
Cohesion: 0.28
Nodes (4): rootEnv, packageDir, rootEnv, rootEnv

### Community 208 - "capabilities.ts"
Cohesion: 0.18
Nodes (8): capabilities, CapabilityRecord, evidence, known, note, recordSchema, { agents }, root

### Community 210 - "[id]/Session.tsx"
Cohesion: 0.16
Nodes (23): Device(), DeviceList(), LiveStatus(), useResource(), Answers(), answerText(), Facts(), Part (+15 more)

### Community 211 - "subagents.test.ts"
Cohesion: 0.32
Nodes (3): of(), parents(), states()

### Community 213 - "services/src/auth.ts"
Cohesion: 0.15
Nodes (11): AuthService, Submitted, HumanPrincipal, HumanVerifier, OAuthVerifier, Principal, VerifiedOAuthToken, OUTPUT_START (+3 more)

### Community 214 - "launch.service.ts"
Cohesion: 0.09
Nodes (14): isFinal(), LaunchDelivery, LaunchService, rank, refuse(), SILENCE, stateOf(), Wanted (+6 more)

### Community 216 - "adapters.test.ts"
Cohesion: 0.20
Nodes (8): renaming(), eventOf(), fixture(), fixtures, guests, hosts, normalize(), Payload

### Community 218 - "remote-lab.ts"
Cohesion: 0.21
Nodes (11): bridge, file(), harness, kinds, LIMIT, look(), pause(), probe (+3 more)

### Community 220 - "scripts"
Cohesion: 0.20
Nodes (10): scripts, android, build, compat, dev, ios, lint, lint:fix (+2 more)

### Community 224 - "client/src/index.ts"
Cohesion: 0.29
Nodes (3): Page, ago(), relative()

## Knowledge Gaps
- **43 isolated node(s):** `./tsconfig.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `./tsconfig.json`, `./tsconfig.json` (+38 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 2480 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **21 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `drizzle-orm` connect `server/package.json` to `models/index.ts`, `mcp-connection.model.ts`, `intervention.model.ts`, `intervention.model.ts`, `launch.model.ts`, `db/package.json`, `db/src/index.ts`?**
  _High betweenness centrality (0.038) - this node is a cross-community bridge._
- **What connects `./tsconfig.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json` to the rest of the system?**
  _43 weakly-connected nodes found - possible missing edges._
- **Should `server/package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.056679151061173536 - nodes in this community are weakly interconnected._
- **Why does `Phone` connect `Phone` to `runtime.test.ts`, `ref_node_fs`, `mobile.ts`?**
  _High betweenness centrality (0.019) - this node is a cross-community bridge._
- **Should `commands/registry.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.050284031138228484 - nodes in this community are weakly interconnected._
- **Why does `typescript-eslint` connect `eslint.config.js` to `package.json`?**
  _High betweenness centrality (0.016) - this node is a cross-community bridge._
- **Should `src/tools.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.050505050505050504 - nodes in this community are weakly interconnected._