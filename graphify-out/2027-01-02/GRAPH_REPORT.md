# Graph Report - Matka  (2027-01-02)

## Corpus Check
- 716 files · ~615,136 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 15 file(s) not represented in the graph (top: (none) 7, .example 4, .css 3)

## Summary
- 6519 nodes · 16085 edges · 239 communities (213 shown, 26 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 668 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `0797feb9`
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
- daemon.ts
- compilerOptions
- Web Layout and Error Pages
- ref_react
- v1/mcp.ts
- commands/runs.ts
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
- commands/logs.ts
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
- logs.test.ts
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
- Login.tsx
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
- deploy
- grok.ts
- runtime.test.ts
- ConnectionPrincipal
- intervention.service.ts
- InterventionBook
- screens.test.tsx
- Phone
- transcript.model.ts
- ref_matka_logger
- src/agents.ts
- src/reader.ts
- tracking.test.ts
- Signals
- eslint.config.js
- live.test.ts
- auth/service.ts
- prompts.ts
- routes/index.ts
- client/tsconfig.build.json
- mcp/tsconfig.build.json
- antigravity.ts
- client/tsconfig.json
- logs/service.ts
- mcp/tsconfig.json
- ref_matka_protocol
- src/launches.ts
- worker-containers.ts
- env.d.ts
- jest.setup.cjs
- device-auth-request.model.ts
- launch.model.ts
- remote-agent.ts
- World
- Receiver
- TerminalSanitizer
- launch/service.ts
- sharing.test.ts
- server/src/config.ts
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
- src/index.tsx
- client/src/commands.ts
- v1/live.ts
- with
- Question.tsx
- bootstrap.ts
- expo-router
- account.test.tsx
- ref_node_os
- worker
- server
- capabilities.ts
- FakeSocket
- [id]/Session.tsx
- subagents.test.ts
- ingestion-cli.integration.test.ts
- LiveTickets
- launch.service.ts
- release.yml
- adapters.test.ts
- scripts
- trpc.controller.ts
- build
- web
- redis
- android
- env
- healthcheck
- cli
- event.model.ts
- BY_NAME
- effortProblem
- effortWords
- hasEffort
- launchModelProblem
- modeWords
- launch/journal.ts
- services
- driver
- deploy.sh
- redis
- version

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
- `run()` --indirect_call--> `direct()`  [INFERRED]
  apps/cli/test/sessions.test.tsx → scripts/agent-probe/lab/launch.ts
- `selectSummaries()` --indirect_call--> `waiting()`  [INFERRED]
  packages/db/src/models/session.model.ts → scripts/gate/lab/real.ts
- `deliveryScenario()` --calls--> `LogStore`  [EXTRACTED]
  scripts/gate/src/families/extension/output.ts → apps/cli/src/logs/store.ts
- `terminalScenario()` --calls--> `socketFor()`  [EXTRACTED]
  scripts/gate/src/families/extension/runs.ts → apps/cli/src/runtime/tmux.ts

## Import Cycles
- None detected.

## Communities (239 total, 26 thin omitted)

### Community 0 - "server/package.json"
Cohesion: 0.07
Nodes (62): approvalAudit, pendingInputs, deviceCredentials, devices, agentEnum, answerChannelEnum, approvalAuditActionEnum, auditActorTypeEnum (+54 more)

### Community 1 - "commands/registry.ts"
Cohesion: 0.05
Nodes (62): AuthService, Pairing, availableCommands(), Choice, Command, commands, Context, execute() (+54 more)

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
Cohesion: 0.06
Nodes (48): dependencies, @clerk/nextjs@^7.15.3, @matka/client@workspace:*, @matka/design-tokens@workspace:*, @matka/protocol@workspace:*, @matka/trpc@workspace:*, @matka/welcome@workspace:*, next@16.5.3 (+40 more)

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
Nodes (54): dependencies, @matka/core@workspace:*, @matka/protocol@workspace:*, @matka/services@workspace:*, @trpc/client@^11, @trpc/server@^11, devDependencies, @types/node@^24 (+46 more)

### Community 10 - "expo"
Cohesion: 0.11
Nodes (17): allowBackup, blockedPermissions, package, expo, android, backgroundColor, ios, name (+9 more)

### Community 11 - "families/index.ts"
Cohesion: 0.02
Nodes (93): fast-check, failing, failures, family, [name, seedText, countText, file], passed, [seed, count], started (+85 more)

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
Nodes (44): bin, matka, defaultServer, dependencies, ink@8.0.0, @matka/adapters@workspace:*, @matka/core@workspace:*, @matka/protocol@workspace:* (+36 more)

### Community 16 - "server/package.json"
Cohesion: 0.05
Nodes (53): dependencies, @clerk/backend@^3.41.0, hono@^4, @hono/node-server@^1.19.0, @matka/core@workspace:*, @matka/db@workspace:*, @matka/logger@workspace:*, @matka/mcp@workspace:* (+45 more)

### Community 17 - "redaction.ts"
Cohesion: 0.07
Nodes (36): dependencies, winston@^3.19.0, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports, @types/node (+28 more)

### Community 18 - "manager.ts"
Cohesion: 0.10
Nodes (43): defaultDirectory(), ensurePrivateDirectory(), runHere(), runManaged(), attachTo(), builtEntry(), Detached, ensureDetached() (+35 more)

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
Nodes (44): Store, exchange(), answer(), bind(), clearStaleSocket(), DaemonOptions, Ending, Handle (+36 more)

### Community 23 - "compilerOptions"
Cohesion: 0.22
Nodes (8): compilerOptions, jsx, outDir, rewriteRelativeImportExtensions, rootDir, extends, include, ../../tsconfig.base.json

### Community 24 - "Web Layout and Error Pages"
Cohesion: 0.15
Nodes (12): compilerOptions, exactOptionalPropertyTypes, module, noFallthroughCasesInSwitch, noImplicitOverride, noImplicitReturns, noUncheckedIndexedAccess, resolveJsonModule (+4 more)

### Community 25 - "ref_react"
Cohesion: 0.09
Nodes (29): react-native-safe-area-context@~5.11.1, @testing-library/react-native@^14.1.1, Notice(), RootLayout(), Screens(), stackStyle, tokenCache, codeWords (+21 more)

### Community 26 - "v1/mcp.ts"
Cohesion: 0.04
Nodes (52): AGENTS_PATH, connectionInputSchema, connectionListSchema, ConnectionView, connectionViewSchema, CreateConnectionInput, createConnectionInputSchema, cursor (+44 more)

### Community 27 - "commands/runs.ts"
Cohesion: 0.10
Nodes (41): agents, agentWords, captureNotice, announce(), Conversation, firstPrompt(), parseResume(), pause() (+33 more)

### Community 28 - "CLI Build TypeScript Config"
Cohesion: 0.20
Nodes (9): compilerOptions, jsx, module, moduleResolution, types, extends, include, ../../tsconfig.base.json (+1 more)

### Community 29 - "Metro and NativeWind Setup"
Cohesion: 0.22
Nodes (8): compilerOptions, jsx, module, moduleResolution, types, extends, include, ../../tsconfig.base.json

### Community 30 - "output.ts"
Cohesion: 0.09
Nodes (23): answers, answerTo(), cleaning, Cleaning, dangerous, deadline, Deadline, delivery (+15 more)

### Community 31 - "Bench"
Cohesion: 0.13
Nodes (54): activatedSessions(), Bench, socketListener(), activateOneOfTwo(), asyncRewakeIdle(), asyncRewakeRacesUserInput(), asyncRewakeTimeout(), childLineage() (+46 more)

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
Cohesion: 0.20
Nodes (17): PollRequest, healthController, Input, createLiveController(), createStreamController(), streamLimits, humanAuth(), allowedOrigin() (+9 more)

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
Nodes (50): JsonProcess, until(), activateOneOfTwo(), asyncStopHookDoesNotWake(), block, childLineage(), Client, configure() (+42 more)

### Community 62 - "db/src/index.ts"
Cohesion: 0.06
Nodes (39): { Client }, { drizzle }, { migrate }, require, connectDatabase(), ConnectDatabaseConfig, DatabaseHandle, DatabaseLogEvent (+31 more)

### Community 63 - "runtime/history.ts"
Cohesion: 0.08
Nodes (34): describe(), handleHook(), HookOptions, HookOutput, problem(), readInput(), runHook(), withProfile() (+26 more)

### Community 64 - "Muted"
Cohesion: 0.12
Nodes (56): NewAgentRoute(), useAccount(), useScreenResource(), newKey(), Device(), Devices(), AgentProps, Asked (+48 more)

### Community 65 - "models/index.ts"
Cohesion: 0.12
Nodes (22): activeCredential(), findActiveCredential(), findCredential(), insertCredential(), isCredentialActive(), isCredentialEnding(), isCredentialUnrevoked(), listActiveCredentials() (+14 more)

### Community 66 - "core/package.json"
Cohesion: 0.11
Nodes (21): dependencies, @matka/protocol@workspace:*, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports, ./tracking (+13 more)

### Community 67 - "payloads.ts"
Cohesion: 0.03
Nodes (84): agentHistory, files(), { findHistory, profileOf }, Kept, Of, { parseResume }, places, runRecords() (+76 more)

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
Nodes (37): AccountLayout(), unstable_settings, AccountRoute(), label(), labels, TabsLayout(), Account, AccountContext (+29 more)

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
Cohesion: 0.06
Nodes (38): About, accepted(), BatchIngress, BatchStore, Budget, head(), ingressDefaults, later() (+30 more)

### Community 80 - "ref_node_fs"
Cohesion: 0.06
Nodes (47): Behavior, Experiment, firstPayloads(), isAlive(), Json, labRoot, REAL, runLab() (+39 more)

### Community 81 - "tracking/index.ts"
Cohesion: 0.17
Nodes (13): Entry, Verdict, Change, iso(), limits, Options, Run, RunEnd (+5 more)

### Community 82 - "lab/dashboard.ts"
Cohesion: 0.06
Nodes (41): playwright-core, actions(), approve(), args, ask(), Evidence, Journey, journeys (+33 more)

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
Nodes (97): backupLine(), doctor(), runDaemon(), setup(), SetupOptions, uninstall(), ask(), known() (+89 more)

### Community 87 - "v1/local.ts"
Cohesion: 0.03
Nodes (62): Activity, activitySchema, AgentKind, agentKindSchema, agentProcessSchema, agentSessionIdSchema, AgentStatus, change (+54 more)

### Community 88 - "commands/sessions.ts"
Cohesion: 0.07
Nodes (61): block(), failures, messages(), pairingChanged(), Result, Also, canAnswer(), connections (+53 more)

### Community 89 - "v1/link.ts"
Cohesion: 0.05
Nodes (39): remoteResponseSchema, launchCommandSchema, launchOfferRequestSchema, launchOfferResponseSchema, launchReportResponseSchema, launchReportSchema, actorSchema, Command (+31 more)

### Community 90 - "device-socket.ts"
Cohesion: 0.10
Nodes (28): Kind, line(), linkDefaults, LinkServices, messageLimit(), Peer, Speaker, speakLegacy() (+20 more)

### Community 91 - "Launches"
Cohesion: 0.11
Nodes (8): Launched, LaunchJournal, isUnchanged(), isWithin(), LaunchPolicy, Launches, Refusal, Run

### Community 92 - "adapters/package.json"
Cohesion: 0.11
Nodes (22): dependencies, @matka/protocol@workspace:*, zod@^4, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports (+14 more)

### Community 93 - "words.ts"
Cohesion: 0.07
Nodes (24): ago(), auditWords, choose(), chosen(), decisionNotes, endWords, eventWords(), formats (+16 more)

### Community 94 - "commands/logs.ts"
Cohesion: 0.14
Nodes (24): amount(), captureId(), captureLine(), confirm(), environmentOf(), findCapture(), keep(), logLine() (+16 more)

### Community 95 - "upgrade.ts"
Cohesion: 0.04
Nodes (45): testAuthority(), approve, asking(), connect(), Server, api, bridge, frames (+37 more)

### Community 96 - "Outbox"
Cohesion: 0.06
Nodes (25): withdrawAll(), BlockReason, blockReasonSchema, Conversation, Job, Memory, memoryName(), memorySchema (+17 more)

### Community 97 - "ingestion.ts"
Cohesion: 0.05
Nodes (36): ContinueRunRequest, continueRunRequestSchema, ContinueRunResponse, continueRunResponseSchema, EndRunRequest, endRunRequestSchema, EndRunResponse, endRunResponseSchema (+28 more)

### Community 98 - "adapter.ts"
Cohesion: 0.10
Nodes (24): Capabilities, common, Dialect, foreignFields, foreignVariables, hasMarkOfOther(), HookFile, HookRegistration (+16 more)

### Community 99 - "mcp-connection.service.ts"
Cohesion: 0.10
Nodes (18): ADR-0001, RFC-8252, AuthService, Assignment, atProvider(), knownScopes(), McpConnectionService, McpOptions (+10 more)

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
Cohesion: 0.07
Nodes (63): listenToOthers(), connectSocket(), device(), ask(), run(), until(), linkSocket(), askInput() (+55 more)

### Community 106 - "queue/src/index.ts"
Cohesion: 0.13
Nodes (16): CommandProducer, commandQueueNames, CommandQueueOptions, CommandWorkerOptions, CommandWorkers, refusalOf(), submissionId(), SubmissionState (+8 more)

### Community 107 - "logs.test.ts"
Cohesion: 0.07
Nodes (26): batchRow, Body, bodyLength(), Capture, captureRow, digestOf(), logLimits, LogLimits (+18 more)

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
Nodes (43): before(), Page, Position, position, AuditRow, cancellation, details, fate (+35 more)

### Community 113 - "until"
Cohesion: 0.11
Nodes (52): subagentsOf(), HookRecord, sleep(), claudeSettlesIn(), managed(), slowCloudRemote(), slowInterface(), slowResume() (+44 more)

### Community 114 - "mcp.routes.ts"
Cohesion: 0.30
Nodes (10): createMcpController(), mcpAuth(), check(), limitConnection(), rateLimit(), mcpRoutes(), McpEnv, ClientIp (+2 more)

### Community 115 - "lab/mcp.ts"
Cohesion: 0.07
Nodes (28): Answer, Call, Coordinator, Json, Setup, strip(), agents, args (+20 more)

### Community 116 - "LogStore"
Cohesion: 0.14
Nodes (3): LogStore, transaction(), deadlineScenario()

### Community 117 - "PendingBytes"
Cohesion: 0.18
Nodes (5): PendingBytes, BatchProducer, BatchWorkers, NotYet, queue()

### Community 118 - "session.service.ts"
Cohesion: 0.13
Nodes (18): toView(), commandsSchema, payloadSchema, SessionService, toBody(), toMachine(), toSummary(), toTimeline() (+10 more)

### Community 119 - "v1/terminal.ts"
Cohesion: 0.07
Nodes (25): afterRecord(), count, encoder, LogSettings, logSettingsSchema, MAX_LOG_TEXT, MAX_TERMINAL_RECORDS, MAX_TERMINAL_TEXT (+17 more)

### Community 120 - "local/hook.ts"
Cohesion: 0.09
Nodes (16): ActivityFeed, agentProcess(), childrenOf(), lookUp(), Row, shellsOf(), handler(), keyOf() (+8 more)

### Community 121 - "AccountPage.tsx"
Cohesion: 0.08
Nodes (46): AccountPage(), CenteredPage(), NotConfigured(), pages, Activity(), ActivityPage(), metadata, readView() (+38 more)

### Community 122 - "v1/batch.ts"
Cohesion: 0.07
Nodes (29): Batch, BATCH_VERSION, BatchKind, batchKindSchema, BatchRejection, batchRejectionSchema, BatchReply, batchReplySchema (+21 more)

### Community 123 - "mcp/world.ts"
Cohesion: 0.04
Nodes (63): permission, allScopes, everything, access, change, Choice, create, inbox (+55 more)

### Community 124 - "fleet.ts"
Cohesion: 0.07
Nodes (36): expected(), add(), Agent, answer(), began, CLAUDES, clock(), closing (+28 more)

### Community 125 - "Live.tsx"
Cohesion: 0.13
Nodes (24): session, show(), ControlProps, Controls(), Intervention(), Message(), Permission(), Question() (+16 more)

### Community 126 - "until"
Cohesion: 0.32
Nodes (7): matkaTracksOnlyA(), slowCloudSharesOnlyA(), cloudJourney(), matkaSetupNeedsReview(), matkaTracksOnlyA(), Matka, oneDaemon()

### Community 127 - "Login.tsx"
Cohesion: 0.07
Nodes (31): root, Health(), Brand(), columns, Frame(), sections, AccountActions, AuthLink() (+23 more)

### Community 128 - "real.ts"
Cohesion: 0.09
Nodes (38): api, approving(), began, bridges, check(), [, claims = ""], complete(), content() (+30 more)

### Community 129 - "SessionRegistry"
Cohesion: 0.19
Nodes (3): keyOf(), SessionRegistry, TrackingError

### Community 130 - "lab/launch.ts"
Cohesion: 0.09
Nodes (23): installed(), out, root, binary, Command, direct(), events, failed (+15 more)

### Community 131 - "new/NewAgent.tsx"
Cohesion: 0.22
Nodes (21): AgentProps, Asked, ChangeProps, Choices(), ControlProps, LaunchControls(), Receipt(), Resume() (+13 more)

### Community 132 - "DevicePrincipal"
Cohesion: 0.10
Nodes (24): batchDigest(), BatchOutcome, BatchService, Content, entryId(), isWithdrawn(), ReadBatch, readBatch() (+16 more)

### Community 133 - "cli-package.mjs"
Cohesion: 0.26
Nodes (13): backgroundWorks(), folder(), internal, offline(), online(), outAt, pack(), read() (+5 more)

### Community 134 - "mobile.ts"
Cohesion: 0.07
Nodes (29): actions(), args, ask(), Evidence, Journey, journeys, only, opened (+21 more)

### Community 135 - "gate/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, jsx, lib, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 136 - "package.json"
Cohesion: 0.13
Nodes (19): devDependencies, eslint@^10.17.0, prettier@^3.7.0, turbo@2.11.17, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, engines (+11 more)

### Community 137 - "layout.tsx"
Cohesion: 0.20
Nodes (7): ErrorPage(), GlobalError(), metadata, theme, viewport, @clerk/ui@^1.48.0, @clerk/ui

### Community 138 - "DeviceLink"
Cohesion: 0.10
Nodes (10): deliver(), idFrom(), sha256(), DeviceLink, isOlderServer(), reasonOf(), retryAfter(), becomes() (+2 more)

### Community 139 - "ingestion.integration.test.ts"
Cohesion: 0.23
Nodes (8): at(), bodies, Body, device(), event(), machine(), newRun(), statuses

### Community 140 - "app.ts"
Cohesion: 0.14
Nodes (17): AppOptions, createApp(), createHttpServer(), limits, NodeHandler, withAccessLog(), notFoundHandler(), nodeTrace() (+9 more)

### Community 141 - "Agents.tsx"
Cohesion: 0.10
Nodes (22): AccessFields(), Choice(), Grant, Group(), scopes, smallestGrant, Targets, toggled() (+14 more)

### Community 142 - "ref_matka_client"
Cohesion: 0.08
Nodes (18): renderLive(), ask, machine, noLaunches, noMessages, now, setup(), shell (+10 more)

### Community 143 - "deploy"
Cohesion: 0.06
Nodes (32): concurrency, cancel-in-progress, group, environment, if, name, runs-on, steps (+24 more)

### Community 144 - "grok.ts"
Cohesion: 0.11
Nodes (29): Adapter, blockPrompt(), createNormalizer(), kindOf(), localOnly, Meaning, named(), Payload (+21 more)

### Community 145 - "runtime.test.ts"
Cohesion: 0.11
Nodes (32): createDaemonClient(), rowSchema, InstallOptions, daemon(), events, files, Guest, guests (+24 more)

### Community 147 - "intervention.service.ts"
Cohesion: 0.13
Nodes (17): CommandService, decisionOf(), Delivery, InterventionService, metadataSchema, needsPerson(), reasonOf(), requestOf() (+9 more)

### Community 148 - "InterventionBook"
Cohesion: 0.15
Nodes (4): InterventionBook, add(), approve, shell

### Community 149 - "screens.test.tsx"
Cohesion: 0.13
Nodes (17): at(), event(), Fake, fakeApi(), fakeStream(), metrics, question(), session() (+9 more)

### Community 151 - "transcript.model.ts"
Cohesion: 0.16
Nodes (10): expireTerminalText(), insertTerminalEntry(), isTerminal, removeTerminalText(), removeText(), source(), streamOf, TERMINAL_BLOCK (+2 more)

### Community 152 - "ref_matka_logger"
Cohesion: 0.16
Nodes (6): configSchema, WorkerConfig, parsed, CommandRelay, startWorker(), env

### Community 153 - "src/agents.ts"
Cohesion: 0.13
Nodes (12): actions, agentActionText(), clientNames, connectionStates, isChange(), messageStates, outcomes, SetupStep (+4 more)

### Community 154 - "src/reader.ts"
Cohesion: 0.15
Nodes (22): seen(), Advice, Api, deadline(), isLimited(), isOutage(), isSignedOut(), isUnreached() (+14 more)

### Community 155 - "tracking.test.ts"
Cohesion: 0.15
Nodes (9): end, observation(), prompt, resumed, send(), started, stop, tool (+1 more)

### Community 156 - "Signals"
Cohesion: 0.12
Nodes (6): readEntry(), OUTPUT_START, TerminalService, Listener, Signals, Topic

### Community 157 - "eslint.config.js"
Cohesion: 0.33
Nodes (4): database, transport, typescript-eslint@^8.50.0, typescript-eslint

### Community 158 - "live.test.ts"
Cohesion: 0.13
Nodes (12): listen(), getTicket(), run(), LiveConnection, LiveOptions, LiveState, pause(), Ticket (+4 more)

### Community 159 - "auth/service.ts"
Cohesion: 0.10
Nodes (35): openBrowser(), activationPage(), AuthDeps, cancelled(), createAuthService(), finish(), undo(), guarded() (+27 more)

### Community 160 - "prompts.ts"
Cohesion: 0.09
Nodes (27): Command, answersTo(), decide, Decision, generationOf(), isTooLong(), kinds, Line (+19 more)

### Community 162 - "routes/index.ts"
Cohesion: 0.27
Nodes (17): AuthRuntime, createAuthController(), createDeviceController(), createIngestionController(), createInterventionController(), createMessageController(), deviceAuth(), rateLimitDevice() (+9 more)

### Community 163 - "client/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 164 - "mcp/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 165 - "antigravity.ts"
Cohesion: 0.16
Nodes (13): antigravity, callSchema, common, stateSchema, translate(), answerLike(), byLevel(), clean() (+5 more)

### Community 166 - "client/tsconfig.json"
Cohesion: 0.29
Nodes (6): compilerOptions, lib, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 168 - "mcp/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 169 - "ref_matka_protocol"
Cohesion: 0.05
Nodes (75): createAuthRuntime(), attachLiveSocket(), names, soon, compact, setup(), Peer, Services (+67 more)

### Community 170 - "src/launches.ts"
Cohesion: 0.19
Nodes (9): readSetting(), Setting, effortChoices(), effortHelp(), launchPromptProblem(), modelHelp(), modelSource(), exactly() (+1 more)

### Community 171 - "worker-containers.ts"
Cohesion: 0.18
Nodes (15): close, connected(), container(), deliver(), docker(), during(), exec, Machine (+7 more)

### Community 174 - "device-auth-request.model.ts"
Cohesion: 0.09
Nodes (13): acceptPoll(), DeviceAuthRequestRow, insertAuthRequest(), seconds(), insertIntervention(), listUndelivered(), lockDelivery(), abandonLaunches() (+5 more)

### Community 176 - "launch.model.ts"
Cohesion: 0.09
Nodes (25): listDevicesByOwner(), Closed, closed, findLaunchOfSession(), getLaunch(), isUndeliveredLaunch(), listLaunches(), listStartableDevices() (+17 more)

### Community 177 - "remote-agent.ts"
Cohesion: 0.13
Nodes (9): api, at, earlier, harness, main, offer, projectId, ready (+1 more)

### Community 178 - "World"
Cohesion: 0.16
Nodes (7): idle(), print(), ask(), pair(), session(), journey(), World

### Community 179 - "Receiver"
Cohesion: 0.42
Nodes (3): Gap, Receiver, runCapture()

### Community 180 - "TerminalSanitizer"
Cohesion: 0.14
Nodes (11): HIDDEN, isRandom(), redact(), rules, secretSpans(), Span, VALUE, Mark (+3 more)

### Community 181 - "launch/service.ts"
Cohesion: 0.04
Nodes (77): Api, ApiError, ApiFailure, createApi(), call(), readBounded(), retryAfter(), Options (+69 more)

### Community 182 - "sharing.test.ts"
Cohesion: 0.20
Nodes (9): categories, SUBAGENT_DETAILS, toBody(), toRunEvent(), withoutSubagentDetails(), done, opened, uuid() (+1 more)

### Community 183 - "server/src/config.ts"
Cohesion: 0.15
Nodes (15): authSchema(), base, clerkIssuer(), decodePepper(), integer(), LOCAL_WEB_ORIGINS, MCP_PATH, parseConfig() (+7 more)

### Community 184 - "LogDelivery"
Cohesion: 0.11
Nodes (9): DELAYED_AFTER, deliveryDefaults, DeliveryOptions, LogDelivery, Wait, isAlive(), LogOptions, TerminalLogs (+1 more)

### Community 185 - "v1/subagents.ts"
Cohesion: 0.13
Nodes (14): SessionAgent, subagentKindSchema, MAX_SUBAGENT_EVENTS, MAX_SUBAGENTS, Subagent, SubagentCoverage, subagentCoverageSchema, SubagentList (+6 more)

### Community 186 - "Stack"
Cohesion: 0.20
Nodes (6): clerkSite(), assertBuilt(), assertFree(), docker(), freePort(), Stack

### Community 187 - "scripts"
Cohesion: 0.33
Nodes (6): scripts, build, lint, lint:fix, test, typecheck

### Community 188 - "message.service.ts"
Cohesion: 0.25
Nodes (4): digest(), isOpen(), MessageService, sessionChange()

### Community 189 - "src/intervention.ts"
Cohesion: 0.18
Nodes (17): askSchema, clean(), createDescriber(), decision(), DescribeOptions, describePermission(), describeQuestion(), field() (+9 more)

### Community 190 - "lab/world.ts"
Cohesion: 0.06
Nodes (32): ClaudeHost, hookToml(), programs, scripted, signedIn, signInAt(), answerAsGoogle(), bridge (+24 more)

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

### Community 197 - "client/src/commands.ts"
Cohesion: 0.13
Nodes (6): about, AgentCommand, agentCommands, CommandCatalog, own, settings

### Community 198 - "v1/live.ts"
Cohesion: 0.12
Nodes (13): signalSchema, LIVE_PROTOCOL, liveCloseCodes, LiveMessage, liveMessageSchema, LiveRequest, liveRequestSchema, MAX_LIVE_BYTES (+5 more)

### Community 200 - "with"
Cohesion: 0.21
Nodes (14): steps, steps, name, run, uses, with, working-directory, steps (+6 more)

### Community 201 - "Question.tsx"
Cohesion: 0.16
Nodes (17): QuestionRoute(), useTimeLeft(), Inbox(), QuestionRow, summary(), Answer(), ControlProps, Controls() (+9 more)

### Community 202 - "bootstrap.ts"
Cohesion: 0.07
Nodes (28): attachShutdown(), defaultDeps, listen(), ServerRuntimeDeps, startServer(), ClerkConfig, connect(), createClerkOAuthClients() (+20 more)

### Community 203 - "expo-router"
Cohesion: 0.23
Nodes (9): ActivityRoute(), OutputRoute(), SessionRoute(), ActivityScreen(), Entry(), NotFound(), Line, OutputScreen() (+1 more)

### Community 204 - "account.test.tsx"
Cohesion: 0.23
Nodes (10): device, enter(), press(), request, session, Activation(), attempt(), decide() (+2 more)

### Community 205 - "ref_node_os"
Cohesion: 0.03
Nodes (64): LogRecord, parseLog(), Arrival, Machine, Order, Report, fingerprint(), limits (+56 more)

### Community 206 - "worker"
Cohesion: 0.17
Nodes (12): DATABASE_URL, REDIS_URL, worker, cap_drop, dns, environment, image, mem_limit (+4 more)

### Community 207 - "server"
Cohesion: 0.17
Nodes (12): HOST, NODE_ENV, PORT, dns, env_file, environment, image, mem_limit (+4 more)

### Community 208 - "capabilities.ts"
Cohesion: 0.18
Nodes (8): capabilities, CapabilityRecord, evidence, known, note, recordSchema, { agents }, root

### Community 210 - "[id]/Session.tsx"
Cohesion: 0.10
Nodes (41): ActivityView(), Events(), outcomes, Place(), Questions(), what(), Device(), DeviceList() (+33 more)

### Community 211 - "subagents.test.ts"
Cohesion: 0.32
Nodes (3): of(), parents(), states()

### Community 212 - "ingestion-cli.integration.test.ts"
Cohesion: 0.25
Nodes (8): directStore(), Agent, daemon(), fixtures, hook(), listen(), pair(), start()

### Community 214 - "launch.service.ts"
Cohesion: 0.09
Nodes (14): isFinal(), LaunchDelivery, LaunchService, rank, refuse(), SILENCE, stateOf(), Wanted (+6 more)

### Community 215 - "release.yml"
Cohesion: 0.18
Nodes (10): concurrency, cancel-in-progress, group, env, EXPO_NO_TELEMETRY, jobs, name, on (+2 more)

### Community 216 - "adapters.test.ts"
Cohesion: 0.24
Nodes (8): renaming(), eventOf(), fixture(), fixtures, guests, hosts, normalize(), Payload

### Community 217 - "scripts"
Cohesion: 0.20
Nodes (10): scripts, android, build, compat, dev, ios, lint, lint:fix (+2 more)

### Community 218 - "trpc.controller.ts"
Cohesion: 0.33
Nodes (7): createTrpcController(), classify(), errorHandler(), frameworkCodes, logUnexpected(), responses, bearerToken()

### Community 219 - "build"
Cohesion: 0.31
Nodes (9): NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY, NEXT_PUBLIC_MATKA_API_URL, args, context, dockerfile, target, build, build (+1 more)

### Community 220 - "web"
Cohesion: 0.22
Nodes (9): CLERK_SECRET_KEY, NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY, web, environment, image, mem_limit, ports, restart (+1 more)

### Community 221 - "redis"
Cohesion: 0.22
Nodes (9): REDIS_PASSWORD, command, environment, image, mem_limit, restart, tmpfs, volumes (+1 more)

### Community 222 - "android"
Cohesion: 0.22
Nodes (9): environment, name, needs, permissions, runs-on, timeout-minutes, android, permissions (+1 more)

### Community 223 - "env"
Cohesion: 0.22
Nodes (9): CI, EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY, EXPO_PUBLIC_MATKA_API_URL, GH_REPO, GH_TOKEN, KEYSTORE, KS_PASS, NODE_ENV (+1 more)

### Community 224 - "healthcheck"
Cohesion: 0.54
Nodes (8): interval, retries, start_period, test, timeout, healthcheck, healthcheck, healthcheck

### Community 225 - "cli"
Cohesion: 0.25
Nodes (8): environment, name, needs, permissions, runs-on, timeout-minutes, cli, id-token

### Community 226 - "event.model.ts"
Cohesion: 0.25
Nodes (3): EventRow, NewEvent, events

### Community 233 - "launch/journal.ts"
Cohesion: 0.50
Nodes (3): launchesPath(), Outcome, rowSchema

### Community 234 - "services"
Cohesion: 0.40
Nodes (4): name, services, volumes, redis_data

### Community 235 - "driver"
Cohesion: 0.40
Nodes (5): driver, logging, logging, logging, logging

### Community 236 - "deploy.sh"
Cohesion: 0.80
Nodes (4): fail(), restore(), say(), deploy.sh script

### Community 237 - "redis"
Cohesion: 0.50
Nodes (4): redis, condition, depends_on, depends_on

### Community 238 - "version"
Cohesion: 0.50
Nodes (4): version, name, runs-on, timeout-minutes

## Knowledge Gaps
- **49 isolated node(s):** `../../tsconfig.base.json`, `../../tsconfig.base.json`, `matka`, `../../tsconfig.base.json`, `expo/tsconfig.base` (+44 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 2604 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **26 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `drizzle-orm` connect `server/package.json` to `models/index.ts`, `event.model.ts`, `mcp-connection.model.ts`, `device-auth-request.model.ts`, `intervention.model.ts`, `launch.model.ts`, `db/package.json`, `transcript.model.ts`, `db/src/index.ts`?**
  _High betweenness centrality (0.032) - this node is a cross-community bridge._
- **What connects `../../tsconfig.base.json`, `../../tsconfig.base.json`, `matka` to the rest of the system?**
  _49 weakly-connected nodes found - possible missing edges._
- **Should `server/package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.06582278481012659 - nodes in this community are weakly interconnected._
- **Why does `hono` connect `ref_matka_core` to `routes/index.ts`, `app.ts`, `server/package.json`, `mcp.routes.ts`, `trpc.controller.ts`?**
  _High betweenness centrality (0.023) - this node is a cross-community bridge._
- **Should `commands/registry.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05459770114942529 - nodes in this community are weakly interconnected._
- **Why does `RemoteAnswers` connect `RemoteAnswers` to `Outbox`, `launch/service.ts`, `daemon.ts`?**
  _High betweenness centrality (0.021) - this node is a cross-community bridge._
- **Should `src/tools.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.050505050505050504 - nodes in this community are weakly interconnected._