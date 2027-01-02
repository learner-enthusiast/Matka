# Graph Report - ask  (2027-01-02)

## Corpus Check
- 814 files · ~657,779 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 30 file(s) not represented in the graph (top: .markdown 13, (none) 9, .example 4)

## Summary
- 7154 nodes · 18066 edges · 258 communities (227 shown, 31 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 749 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `7e149742`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- server/package.json
- commands/registry.ts
- src/tools.ts
- CI Checks Workflow
- scripts
- web/package.json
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
- next
- compilerOptions
- Web Layout and Error Pages
- ref_react
- v1/mcp.ts
- command.tsx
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
- host.ts
- health.service.ts
- matka
- lab/codex.ts
- db/src/index.ts
- local/hook.ts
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
- adapters/src/index.ts
- mcp-connection.service.ts
- commands/runs.ts
- mcp-connection.model.ts
- worker/package.json
- adapters/tsconfig.build.json
- adapters/tsconfig.json
- same
- queue/src/index.ts
- logs/store.ts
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
- WithApi.tsx
- v1/batch.ts
- gate/src/main.ts
- fleet.ts
- Dashboard.tsx
- until
- mcp/protocol.ts
- real.ts
- SessionRegistry
- downloads/page.tsx
- host/questions.ts
- DevicePrincipal
- cli-package.mjs
- mobile.ts
- gate/tsconfig.json
- package.json
- ref_matka_design_tokens
- DeviceLink
- ingestion.integration.test.ts
- app.ts
- Access.tsx
- logs.test.ts
- deploy
- grok.ts
- ref_vitest
- ConnectionPrincipal
- intervention.service.ts
- InterventionBook
- screens.test.tsx
- Phone
- launch.model.ts
- ref_matka_logger
- src/agents.ts
- src/reader.ts
- tracking.test.ts
- Loading
- eslint.config.js
- live.test.ts
- auth/service.ts
- prompts.ts
- routes/index.ts
- client/tsconfig.build.json
- mcp/tsconfig.build.json
- antigravity.ts
- client/tsconfig.json
- Host
- mcp/tsconfig.json
- ref_matka_protocol
- src/launches.ts
- worker-containers.ts
- env.d.ts
- jest.setup.cjs
- intervention.model.ts
- dashboard.test.tsx
- web.ts
- Stack
- Receiver
- TerminalSanitizer
- ref_node_crypto
- sharing.test.ts
- batch-ingress.ts
- LogDelivery
- v1/subagents.ts
- web.ts
- scripts
- message.service.ts
- src/intervention.ts
- lab/launch.ts
- src/subagents.ts
- worker/tsconfig.build.json
- queue/tsconfig.build.json
- worker/tsconfig.json
- queue/tsconfig.json
- components.json
- client/src/commands.ts
- LogDelivery
- with
- Question.tsx
- bootstrap.ts
- expo-router
- app/page.tsx
- ref_node_os
- worker
- server
- capabilities.ts
- FakeSocket
- [id]/Session.tsx
- subagents.test.ts
- ingestion-cli.integration.test.ts
- link.test.ts
- launch.service.ts
- concurrency
- transcript.model.ts
- scripts
- Login.tsx
- build
- web
- redis
- android
- env
- healthcheck
- cli
- World
- BY_NAME
- effortProblem
- effortWords
- hasEffort
- launchModelProblem
- modeWords
- src/index.tsx
- services
- driver
- deploy.sh
- redis
- devDependencies
- lab/world.ts
- host/tools.ts
- toast.tsx
- link/connection.ts
- ask-tool.ts
- ref_node_process
- ref_node_os
- empty.tsx
- steps
- acp-agent.mjs
- workflow_run
- Acp
- scripts
- BatchLink
- design-tokens/src/index.ts
- scripts
- lab/hook.ts
- engines
- markdown.d.ts

## God Nodes (most connected - your core abstractions)
1. `Bench` - 108 edges
2. `until()` - 74 edges
3. `LogStore` - 68 edges
4. `same()` - 63 edges
5. `StorageError` - 62 edges
6. `buildHarness()` - 61 edges
7. `sleep()` - 61 edges
8. `check()` - 58 edges
9. `Muted()` - 55 edges
10. `RemoteAnswers` - 53 edges

## Surprising Connections (you probably didn't know these)
- `run()` --indirect_call--> `direct()`  [INFERRED]
  apps/cli/test/sessions.test.tsx → scripts/agent-probe/lab/launch.ts
- `probe()` --indirect_call--> `asking()`  [INFERRED]
  scripts/agent-probe/lab/hosted.ts → apps/server/test/link.integration.test.ts
- `useMotion()` --indirect_call--> `still()`  [INFERRED]
  apps/web/app/dashboard/Charts.tsx → scripts/agent-probe/lab/newcomers.ts
- `probe()` --calls--> `Store`  [EXTRACTED]
  scripts/agent-probe/lab/hosted.ts → apps/cli/src/auth/store.ts
- `probe()` --calls--> `createDaemonClient()`  [EXTRACTED]
  scripts/agent-probe/lab/hosted.ts → apps/cli/src/local/client.ts

## Import Cycles
- None detected.

## Communities (258 total, 31 thin omitted)

### Community 0 - "server/package.json"
Cohesion: 0.05
Nodes (66): EventRow, NewEvent, approvalAudit, pendingInputs, deviceAuthRequests, devices, agentEnum, answerChannelEnum (+58 more)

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
Nodes (29): scripts, build, check, check:cli:package, check:code, check:desktop:native, db:down, db:generate (+21 more)

### Community 5 - "web/package.json"
Cohesion: 0.04
Nodes (68): dependencies, @base-ui/react@^1.10.0, class-variance-authority@^0.7.1, @clerk/nextjs@^7.15.3, @clerk/ui@^1.48.0, cmdk@^1.1.1, cn@^0.5.2, @fontsource-variable/anek-latin@^6.0.3 (+60 more)

### Community 6 - "connection.ts"
Cohesion: 0.05
Nodes (43): name, runs-on, steps, timeout-minutes, env, EXPO_NO_TELEMETRY, NEXT_TELEMETRY_DISABLED, name (+35 more)

### Community 7 - "compilerOptions"
Cohesion: 0.12
Nodes (16): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+8 more)

### Community 8 - "mobile/package.json"
Cohesion: 0.03
Nodes (76): css, {
  cssToReactNativeRuntime,
}, { execFileSync }, { StyleSheet }, { getDefaultConfig }, { withNativeWind }, dependencies, expo@58.1.5 (+68 more)

### Community 9 - "server.ts"
Cohesion: 0.05
Nodes (54): dependencies, @matka/core@workspace:*, @matka/protocol@workspace:*, @matka/services@workspace:*, @trpc/client@^11, @trpc/server@^11, devDependencies, @types/node@^24 (+46 more)

### Community 10 - "expo"
Cohesion: 0.09
Nodes (21): backgroundColor, foregroundImage, adaptiveIcon, allowBackup, blockedPermissions, package, expo, android (+13 more)

### Community 11 - "families/index.ts"
Cohesion: 0.03
Nodes (87): fast-check, failing, failures, family, [name, seedText, countText, file], passed, [seed, count], started (+79 more)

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
Cohesion: 0.11
Nodes (23): bin, matka-cli, defaultServer, dependencies, ink@8.0.0, @matka/adapters@workspace:*, @matka/core@workspace:*, @matka/protocol@workspace:* (+15 more)

### Community 16 - "server/package.json"
Cohesion: 0.05
Nodes (53): dependencies, @clerk/backend@^3.41.0, hono@^4, @hono/node-server@^1.19.0, @matka/core@workspace:*, @matka/db@workspace:*, @matka/logger@workspace:*, @matka/protocol@workspace:* (+45 more)

### Community 17 - "redaction.ts"
Cohesion: 0.07
Nodes (36): dependencies, winston@^3.19.0, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports, @types/node (+28 more)

### Community 18 - "manager.ts"
Cohesion: 0.08
Nodes (52): runHosted(), defaultDirectory(), logsPath(), noteSize(), runManaged(), attachTo(), builtEntry(), Detached (+44 more)

### Community 19 - "Design Tokens Package Manifest"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 20 - "Mobile Package Scripts"
Cohesion: 0.09
Nodes (27): dependencies, @matka/core@workspace:*, @matka/db@workspace:*, @matka/protocol@workspace:*, zod@^4, devDependencies, @types/node@^24, typescript@~5.9.3 (+19 more)

### Community 21 - "db/package.json"
Cohesion: 0.08
Nodes (28): dependencies, drizzle-orm@^0.44.0, pg@^8.16.0, devDependencies, drizzle-kit@^0.31.0, @types/node@^24, @types/pg@^8.15.0, typescript@~5.9.3 (+20 more)

### Community 22 - "next"
Cohesion: 0.04
Nodes (69): AccountLayout(), links, Account(), MainNav(), pages, TabBar(), useCurrent(), metadata (+61 more)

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
Nodes (52): AGENTS_PATH, connectionInputSchema, connectionListSchema, ConnectionView, connectionViewSchema, CreateConnectionInput, createConnectionInputSchema, cursor (+44 more)

### Community 27 - "command.tsx"
Cohesion: 0.06
Nodes (43): excerpt(), find(), Search(), Entry, Start, Menu(), Button(), look (+35 more)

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
Cohesion: 0.13
Nodes (54): activatedSessions(), Bench, activateOneOfTwo(), asyncRewakeIdle(), asyncRewakeRacesUserInput(), asyncRewakeTimeout(), childLineage(), Claude (+46 more)

### Community 32 - "v1/launch.ts"
Cohesion: 0.03
Nodes (59): byAgent, choices, KeptConversation, keptConversationSchema, LAUNCH_TTL_SECONDS, LAUNCH_VERSION, LaunchAgent, launchAgentSchema (+51 more)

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

### Community 42 - "ref_matka_core"
Cohesion: 0.27
Nodes (11): createLiveController(), createStreamController(), streamLimits, humanAuth(), allowedOrigin(), browserCors(), liveLimits, liveRoutes() (+3 more)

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

### Community 56 - "host.ts"
Cohesion: 0.11
Nodes (22): Answer, askCallSchema, Asked, chunkSchema, HostOptions, hostOptionsSchema, OpenRequest, permissionSchema (+14 more)

### Community 61 - "lab/codex.ts"
Cohesion: 0.16
Nodes (43): isAlive(), until(), activateOneOfTwo(), asyncStopHookDoesNotWake(), block, Client, field(), collected (+35 more)

### Community 62 - "db/src/index.ts"
Cohesion: 0.06
Nodes (39): { Client }, { drizzle }, { migrate }, require, connectDatabase(), ConnectDatabaseConfig, DatabaseHandle, DatabaseLogEvent (+31 more)

### Community 63 - "local/hook.ts"
Cohesion: 0.19
Nodes (16): agentProcess(), childrenOf(), lookUp(), Row, shellsOf(), describe(), handleHook(), HookOptions (+8 more)

### Community 64 - "Muted"
Cohesion: 0.12
Nodes (57): useAccount(), useScreenResource(), newKey(), ActivityScreen(), Entry(), Device(), Devices(), AgentProps (+49 more)

### Community 65 - "models/index.ts"
Cohesion: 0.08
Nodes (28): acceptPoll(), DeviceAuthRequestRow, insertAuthRequest(), activeCredential(), findActiveCredential(), findCredential(), insertCredential(), isCredentialActive() (+20 more)

### Community 66 - "core/package.json"
Cohesion: 0.11
Nodes (21): dependencies, @matka/protocol@workspace:*, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports, ./tracking (+13 more)

### Community 67 - "payloads.ts"
Cohesion: 0.03
Nodes (76): agentHistory, files(), { findHistory, profileOf }, Kept, Of, { parseResume }, places, runRecords() (+68 more)

### Community 68 - "v1/intervention.ts"
Cohesion: 0.04
Nodes (41): AgentQuestion, agentQuestionSchema, CancelReason, cancelReasonSchema, COMMAND_SECONDS, DeviceFrame, deviceFrameSchema, hosted (+33 more)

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
Nodes (35): listenToOthers(), events(), { LogDelivery }, { LogStore, logAccount }, { Runs }, sharedRun(), soon, world() (+27 more)

### Community 80 - "ref_node_fs"
Cohesion: 0.04
Nodes (64): Behavior, Experiment, firstPayloads(), HookRecord, Json, labRoot, REAL, runLab() (+56 more)

### Community 81 - "tracking/index.ts"
Cohesion: 0.17
Nodes (13): Entry, Verdict, Change, iso(), limits, Options, Run, RunEnd (+5 more)

### Community 82 - "lab/dashboard.ts"
Cohesion: 0.07
Nodes (30): actions(), approve(), args, ask(), Evidence, idle(), Journey, journeys (+22 more)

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
Nodes (97): backupLine(), doctor(), setup(), SetupOptions, uninstall(), ask(), known(), KnownModels (+89 more)

### Community 87 - "v1/local.ts"
Cohesion: 0.03
Nodes (60): Activity, activitySchema, agentProcessSchema, agentSessionIdSchema, AgentStatus, change, ControlAction, controlActionSchema (+52 more)

### Community 88 - "commands/sessions.ts"
Cohesion: 0.07
Nodes (62): Store, block(), failures, messages(), pairingChanged(), Result, Also, canAnswer() (+54 more)

### Community 89 - "v1/link.ts"
Cohesion: 0.05
Nodes (40): launchCommandSchema, launchOfferRequestSchema, launchOfferResponseSchema, launchReportResponseSchema, launchReportSchema, actorSchema, cliVersionSchema, Command (+32 more)

### Community 90 - "device-socket.ts"
Cohesion: 0.12
Nodes (24): Kind, line(), linkDefaults, LinkServices, messageLimit(), Peer, Speaker, speakLegacy() (+16 more)

### Community 91 - "Launches"
Cohesion: 0.07
Nodes (29): Launched, LaunchJournal, isUnchanged(), LaunchPolicy, Launches, Refusal, canTellOpen(), directoryOf() (+21 more)

### Community 92 - "adapters/package.json"
Cohesion: 0.11
Nodes (22): dependencies, @matka/protocol@workspace:*, zod@^4, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports (+14 more)

### Community 93 - "words.ts"
Cohesion: 0.07
Nodes (24): ago(), auditWords, choose(), chosen(), decisionNotes, endWords, eventWords(), formats (+16 more)

### Community 94 - "commands/logs.ts"
Cohesion: 0.13
Nodes (24): amount(), captureId(), captureLine(), confirm(), environmentOf(), findCapture(), keep(), logLine() (+16 more)

### Community 95 - "upgrade.ts"
Cohesion: 0.07
Nodes (22): testAuthority(), approve, asking(), connect(), Server, abort, authority, directory (+14 more)

### Community 96 - "Outbox"
Cohesion: 0.06
Nodes (23): BlockReason, blockReasonSchema, Conversation, Job, Memory, memoryName(), memorySchema, NewEvent (+15 more)

### Community 97 - "ingestion.ts"
Cohesion: 0.05
Nodes (36): ContinueRunRequest, continueRunRequestSchema, ContinueRunResponse, continueRunResponseSchema, EndRunRequest, endRunRequestSchema, EndRunResponse, endRunResponseSchema (+28 more)

### Community 98 - "adapters/src/index.ts"
Cohesion: 0.08
Nodes (28): one(), Capabilities, hasMarkOfOther(), HookFile, HookRegistration, isRunByOther(), Launch, Outcome (+20 more)

### Community 99 - "mcp-connection.service.ts"
Cohesion: 0.08
Nodes (21): ADR-0001, RFC-8252, AuthService, Assignment, atProvider(), knownScopes(), McpConnectionService, McpOptions (+13 more)

### Community 100 - "commands/runs.ts"
Cohesion: 0.10
Nodes (42): agents, agentWords, captureNotice, announce(), Conversation, firstPrompt(), parseResume(), pause() (+34 more)

### Community 101 - "mcp-connection.model.ts"
Cohesion: 0.12
Nodes (10): AssignmentRow, endedConnection(), insertConnection(), listConnections(), lockActiveConnection(), McpAuditDetails, owned(), OwnedConnection (+2 more)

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
Nodes (62): connectSocket(), device(), ask(), run(), until(), linkSocket(), askInput(), bash() (+54 more)

### Community 106 - "queue/src/index.ts"
Cohesion: 0.13
Nodes (16): CommandProducer, commandQueueNames, CommandQueueOptions, CommandWorkerOptions, CommandWorkers, refusalOf(), submissionId(), SubmissionState (+8 more)

### Community 107 - "logs/store.ts"
Cohesion: 0.17
Nodes (11): batchRow, Body, Capture, captureRow, digestOf(), logLimits, LogLimits, Piece (+3 more)

### Community 108 - "client/package.json"
Cohesion: 0.09
Nodes (26): dependencies, @matka/protocol@workspace:*, @matka/trpc@workspace:*, @xterm/headless@6.0.0, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0 (+18 more)

### Community 109 - "RemoteAnswers"
Cohesion: 0.05
Nodes (30): canRun(), connectionOf(), isOffer(), RemoteAnswers, askedSchema, CodexThreads, codexThreads(), commandCalls (+22 more)

### Community 110 - "queue/package.json"
Cohesion: 0.13
Nodes (19): dependencies, bullmq@6.9.2, ioredis@6.2.0, @matka/protocol@workspace:*, zod@^4, devDependencies, @types/node@^24, typescript@~5.9.3 (+11 more)

### Community 111 - "client/src/terminal.ts"
Cohesion: 0.09
Nodes (13): gapWords, hex(), indexed(), Item, Output, OutputLine, OutputStream, palette (+5 more)

### Community 112 - "intervention.model.ts"
Cohesion: 0.07
Nodes (35): before(), Page, Position, position, findOwnedIntervention(), listAudit(), listMcpAudit(), getMessage() (+27 more)

### Community 113 - "until"
Cohesion: 0.11
Nodes (52): subagentsOf(), sleep(), claudeSettlesIn(), managed(), slowCloudRemote(), slowInterface(), slowResume(), slowSideQuestion() (+44 more)

### Community 114 - "mcp.routes.ts"
Cohesion: 0.25
Nodes (12): @matka/mcp@workspace:*, createMcpController(), createTrpcController(), logUnexpected(), mcpAuth(), check(), limitConnection(), rateLimit() (+4 more)

### Community 115 - "lab/mcp.ts"
Cohesion: 0.07
Nodes (24): Coordinator, strip(), agents, args, audit(), bridges, connect(), Connected (+16 more)

### Community 116 - "LogStore"
Cohesion: 0.14
Nodes (4): bodyLength(), LogStore, missing(), transaction()

### Community 117 - "PendingBytes"
Cohesion: 0.18
Nodes (5): PendingBytes, BatchProducer, BatchWorkers, NotYet, queue()

### Community 118 - "session.service.ts"
Cohesion: 0.10
Nodes (19): readEntry(), commandsSchema, payloadSchema, SessionService, toBody(), toMachine(), toSummary(), toTimeline() (+11 more)

### Community 119 - "v1/terminal.ts"
Cohesion: 0.05
Nodes (38): signalSchema, LIVE_PROTOCOL, liveCloseCodes, LiveMessage, liveMessageSchema, LiveRequest, liveRequestSchema, MAX_LIVE_BYTES (+30 more)

### Community 120 - "local/hook.ts"
Cohesion: 0.07
Nodes (24): runDaemon(), ActivityFeed, handler(), inode(), startDaemon(), stop(), keyOf(), Options (+16 more)

### Community 121 - "WithApi.tsx"
Cohesion: 0.06
Nodes (53): ActivityPage(), metadata, AgentsPage(), metadata, ActivatePage(), metadata, DevicesPage(), metadata (+45 more)

### Community 122 - "v1/batch.ts"
Cohesion: 0.07
Nodes (29): Batch, BATCH_VERSION, BatchKind, batchKindSchema, BatchRejection, batchRejectionSchema, BatchReply, batchReplySchema (+21 more)

### Community 123 - "gate/src/main.ts"
Cohesion: 0.06
Nodes (34): agentFamilies, extensionFamilies, families, mcpFamilies, fingerprint(), Batch, batch(), batchSize (+26 more)

### Community 124 - "fleet.ts"
Cohesion: 0.07
Nodes (37): expected(), add(), Agent, answer(), began, CLAUDES, clock(), closing (+29 more)

### Community 125 - "Dashboard.tsx"
Cohesion: 0.05
Nodes (71): DashboardPage(), metadata, CountUp(), axis, clock, date, endColors, Ends() (+63 more)

### Community 126 - "until"
Cohesion: 0.27
Nodes (9): matkaTracksOnlyA(), slowCloudSharesOnlyA(), cloudJourney(), installedHooks(), matkaSetupNeedsReview(), matkaTracksOnlyA(), slowKeptOutput(), Matka (+1 more)

### Community 127 - "mcp/protocol.ts"
Cohesion: 0.09
Nodes (20): allowed(), args, cursor, envelope, Field, fields, key, limit (+12 more)

### Community 128 - "real.ts"
Cohesion: 0.09
Nodes (38): api, approving(), began, bridges, check(), [, claims = ""], complete(), content() (+30 more)

### Community 129 - "SessionRegistry"
Cohesion: 0.19
Nodes (3): keyOf(), SessionRegistry, TrackingError

### Community 130 - "downloads/page.tsx"
Cohesion: 0.07
Nodes (44): choose(), Commands(), Copy(), listeners, Look, Prompt(), read(), split() (+36 more)

### Community 131 - "host/questions.ts"
Cohesion: 0.13
Nodes (20): choice, choices, clean(), cursor(), cursorSchema, dialects, Field, fieldSchema (+12 more)

### Community 132 - "DevicePrincipal"
Cohesion: 0.08
Nodes (26): batchDigest(), BatchOutcome, BatchService, Content, entryId(), isWithdrawn(), ReadBatch, readBatch() (+18 more)

### Community 133 - "cli-package.mjs"
Cohesion: 0.26
Nodes (14): backgroundWorks(), folder(), internal, offline(), online(), outAt, pack(), read() (+6 more)

### Community 134 - "mobile.ts"
Cohesion: 0.07
Nodes (23): actions(), args, ask(), Evidence, Journey, journeys, only, opened (+15 more)

### Community 135 - "gate/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, jsx, lib, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 136 - "package.json"
Cohesion: 0.14
Nodes (18): devDependencies, eslint@^10.17.0, prettier@^3.7.0, turbo@2.11.17, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, @types/node (+10 more)

### Community 139 - "ingestion.integration.test.ts"
Cohesion: 0.23
Nodes (8): at(), bodies, Body, device(), event(), machine(), newRun(), statuses

### Community 140 - "app.ts"
Cohesion: 0.11
Nodes (22): AppOptions, createApp(), createHttpServer(), limits, NodeHandler, withAccessLog(), classify(), errorHandler() (+14 more)

### Community 141 - "Access.tsx"
Cohesion: 0.31
Nodes (8): AccessFields(), Choice(), Grant, Group(), scopes, smallestGrant, Targets, toggled()

### Community 142 - "logs.test.ts"
Cohesion: 0.15
Nodes (11): deliver(), files(), open(), piece(), size, started(), texts(), agent() (+3 more)

### Community 143 - "deploy"
Cohesion: 0.06
Nodes (32): concurrency, cancel-in-progress, group, environment, if, name, runs-on, steps (+24 more)

### Community 144 - "grok.ts"
Cohesion: 0.11
Nodes (32): Adapter, blockPrompt(), common, createNormalizer(), Dialect, foreignFields, foreignVariables, Ignored (+24 more)

### Community 145 - "ref_vitest"
Cohesion: 0.06
Nodes (51): LinkListener, Body, createDaemonClient(), exchange(), Options, answer(), serve(), receive() (+43 more)

### Community 147 - "intervention.service.ts"
Cohesion: 0.13
Nodes (16): CommandService, decisionOf(), Delivery, InterventionService, metadataSchema, needsPerson(), reasonOf(), requestOf() (+8 more)

### Community 148 - "InterventionBook"
Cohesion: 0.15
Nodes (4): InterventionBook, add(), approve, shell

### Community 149 - "screens.test.tsx"
Cohesion: 0.13
Nodes (17): at(), event(), Fake, fakeApi(), fakeStream(), metrics, question(), session() (+9 more)

### Community 151 - "launch.model.ts"
Cohesion: 0.09
Nodes (24): abandonLaunches(), Closed, closed, findLaunchOfSession(), getLaunch(), insertLaunch(), isUndeliveredLaunch(), listLaunches() (+16 more)

### Community 152 - "ref_matka_logger"
Cohesion: 0.13
Nodes (8): Expiring, startSweeper(), configSchema, WorkerConfig, parsed, CommandRelay, startWorker(), env

### Community 153 - "src/agents.ts"
Cohesion: 0.14
Nodes (11): actions, agentActionText(), clientNames, connectionStates, isChange(), messageStates, outcomes, SetupStep (+3 more)

### Community 154 - "src/reader.ts"
Cohesion: 0.15
Nodes (22): seen(), Advice, Api, deadline(), isLimited(), isOutage(), isSignedOut(), isUnreached() (+14 more)

### Community 155 - "tracking.test.ts"
Cohesion: 0.15
Nodes (9): end, observation(), prompt, resumed, send(), started, stop, tool (+1 more)

### Community 156 - "Loading"
Cohesion: 0.13
Nodes (17): PageLoading(), PageLoading(), PageLoading(), PageLoading(), PageLoading(), PageLoading(), PageLoading(), PageLoading() (+9 more)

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
Cohesion: 0.06
Nodes (38): Command, answersTo(), decide, Decision, generationOf(), isTooLong(), kinds, Line (+30 more)

### Community 162 - "routes/index.ts"
Cohesion: 0.20
Nodes (24): AuthRuntime, createAuthController(), PollRequest, createDeviceController(), healthController, createIngestionController(), createInterventionController(), Input (+16 more)

### Community 163 - "client/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 164 - "mcp/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 165 - "antigravity.ts"
Cohesion: 0.13
Nodes (16): hostedOnly, Meaning, antigravity, callSchema, common, stateSchema, translate(), cursor (+8 more)

### Community 166 - "client/tsconfig.json"
Cohesion: 0.29
Nodes (6): compilerOptions, lib, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 168 - "mcp/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 169 - "ref_matka_protocol"
Cohesion: 0.04
Nodes (79): names, soon, compact, setup(), Peer, Services, setup(), Client (+71 more)

### Community 170 - "src/launches.ts"
Cohesion: 0.19
Nodes (9): readSetting(), Setting, effortChoices(), effortHelp(), launchPromptProblem(), modelHelp(), modelSource(), exactly() (+1 more)

### Community 171 - "worker-containers.ts"
Cohesion: 0.18
Nodes (15): close, connected(), container(), deliver(), docker(), during(), exec, Machine (+7 more)

### Community 174 - "intervention.model.ts"
Cohesion: 0.09
Nodes (12): AuditRow, cancellation, details, fate, getIntervention(), insertIntervention(), isOpen, listInterventions() (+4 more)

### Community 176 - "dashboard.test.tsx"
Cohesion: 0.05
Nodes (25): renderLive(), connection(), message, query(), setup(), session, show(), show() (+17 more)

### Community 177 - "web.ts"
Cohesion: 0.13
Nodes (9): api, at, earlier, harness, main, offer, projectId, ready (+1 more)

### Community 178 - "Stack"
Cohesion: 0.20
Nodes (5): assertBuilt(), assertFree(), docker(), freePort(), Stack

### Community 179 - "Receiver"
Cohesion: 0.36
Nodes (3): Gap, Receiver, runCapture()

### Community 180 - "TerminalSanitizer"
Cohesion: 0.14
Nodes (11): HIDDEN, isRandom(), redact(), rules, secretSpans(), Span, VALUE, Mark (+3 more)

### Community 181 - "ref_node_crypto"
Cohesion: 0.04
Nodes (93): Api, ApiError, ApiFailure, createApi(), call(), readBounded(), retryAfter(), Options (+85 more)

### Community 182 - "sharing.test.ts"
Cohesion: 0.20
Nodes (9): categories, SUBAGENT_DETAILS, toBody(), toRunEvent(), withoutSubagentDetails(), done, opened, uuid() (+1 more)

### Community 183 - "batch-ingress.ts"
Cohesion: 0.17
Nodes (10): About, accepted(), BatchIngress, BatchStore, Budget, head(), ingressDefaults, later() (+2 more)

### Community 185 - "v1/subagents.ts"
Cohesion: 0.13
Nodes (14): SessionAgent, subagentKindSchema, MAX_SUBAGENT_EVENTS, MAX_SUBAGENTS, Subagent, SubagentCoverage, subagentCoverageSchema, SubagentList (+6 more)

### Community 186 - "web.ts"
Cohesion: 0.04
Nodes (54): attachLiveSocket(), Limits, reasons, Services, cleanups, principal, listen(), playwright-core (+46 more)

### Community 187 - "scripts"
Cohesion: 0.33
Nodes (6): scripts, build, lint, lint:fix, test, typecheck

### Community 188 - "message.service.ts"
Cohesion: 0.13
Nodes (9): digest(), isOpen(), MessageService, toView(), Listener, publish(), sessionChange(), Signals (+1 more)

### Community 189 - "src/intervention.ts"
Cohesion: 0.18
Nodes (18): askSchema, clean(), createDescriber(), decision(), DescribeOptions, describePermission(), describeQuestion(), describeTool() (+10 more)

### Community 190 - "lab/launch.ts"
Cohesion: 0.10
Nodes (18): binary, Command, direct(), events, failed, file, guests, hosts (+10 more)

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

### Community 196 - "components.json"
Cohesion: 0.10
Nodes (19): aliases, components, hooks, lib, ui, utils, iconLibrary, registries (+11 more)

### Community 197 - "client/src/commands.ts"
Cohesion: 0.13
Nodes (6): about, AgentCommand, agentCommands, CommandCatalog, own, settings

### Community 198 - "LogDelivery"
Cohesion: 0.17
Nodes (8): DELAYED_AFTER, deliveryDefaults, DeliveryOptions, LogDelivery, Wait, isAlive(), LogOptions, StoredBatch

### Community 200 - "with"
Cohesion: 0.25
Nodes (8): with, distribution, fetch-depth, java-version, node-version, persist-credentials, ref, registry-url

### Community 201 - "Question.tsx"
Cohesion: 0.17
Nodes (17): sortQuestions(), useTimeLeft(), Inbox(), QuestionRow, summary(), Answer(), ControlProps, Controls() (+9 more)

### Community 202 - "bootstrap.ts"
Cohesion: 0.06
Nodes (42): createAuthRuntime(), attachShutdown(), defaultDeps, listen(), ServerRuntimeDeps, startServer(), ClerkConfig, connect() (+34 more)

### Community 203 - "expo-router"
Cohesion: 0.20
Nodes (9): ActivityRoute(), NewAgentRoute(), OutputRoute(), QuestionRoute(), SessionRoute(), NotFound(), Line, OutputScreen() (+1 more)

### Community 204 - "app/page.tsx"
Cohesion: 0.12
Nodes (24): Feature(), Features(), sessions, levels, Levels(), Motion(), PotArt(), Answer (+16 more)

### Community 205 - "ref_node_os"
Cohesion: 0.07
Nodes (28): limits, limits, out, problems, report, seconds, times, out (+20 more)

### Community 206 - "worker"
Cohesion: 0.17
Nodes (12): DATABASE_URL, REDIS_URL, worker, cap_drop, dns, environment, image, mem_limit (+4 more)

### Community 207 - "server"
Cohesion: 0.17
Nodes (12): HOST, NODE_ENV, PORT, dns, env_file, environment, image, mem_limit (+4 more)

### Community 208 - "capabilities.ts"
Cohesion: 0.20
Nodes (8): capabilities, CapabilityRecord, evidence, known, note, recordSchema, { agents }, root

### Community 210 - "[id]/Session.tsx"
Cohesion: 0.05
Nodes (128): Activity(), ActivityView(), Events(), outcomes, Place(), Questions(), what(), Agent() (+120 more)

### Community 211 - "subagents.test.ts"
Cohesion: 0.32
Nodes (3): of(), parents(), states()

### Community 212 - "ingestion-cli.integration.test.ts"
Cohesion: 0.25
Nodes (8): directStore(), Agent, daemon(), fixtures, hook(), listen(), pair(), start()

### Community 213 - "link.test.ts"
Cohesion: 0.12
Nodes (9): LinkTimings, becomes(), credentials(), fast, Frame, Gateway, open(), Refusal (+1 more)

### Community 214 - "launch.service.ts"
Cohesion: 0.10
Nodes (13): isFinal(), LaunchDelivery, LaunchService, rank, refuse(), SILENCE, stateOf(), Wanted (+5 more)

### Community 215 - "concurrency"
Cohesion: 0.67
Nodes (4): concurrency, concurrency, cancel-in-progress, group

### Community 216 - "transcript.model.ts"
Cohesion: 0.15
Nodes (11): expireTerminalText(), getLogSettings(), insertTerminalEntry(), isTerminal, removeTerminalText(), removeText(), source(), streamOf (+3 more)

### Community 217 - "scripts"
Cohesion: 0.20
Nodes (10): scripts, android, build, compat, dev, ios, lint, lint:fix (+2 more)

### Community 218 - "Login.tsx"
Cohesion: 0.32
Nodes (10): AuthLink(), DialogLink(), KnownAccount(), KnownStart(), look(), Props, SessionsLink(), SignedOutActions() (+2 more)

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
Cohesion: 0.15
Nodes (13): environment, if, name, permissions, runs-on, timeout-minutes, env, EXPO_NO_TELEMETRY (+5 more)

### Community 223 - "env"
Cohesion: 0.17
Nodes (12): CI, COMMIT, EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY, EXPO_PUBLIC_MATKA_API_URL, GH_REPO, GH_TOKEN, KEYSTORE, KS_PASS (+4 more)

### Community 224 - "healthcheck"
Cohesion: 0.54
Nodes (8): interval, retries, start_period, test, timeout, healthcheck, healthcheck, healthcheck

### Community 225 - "cli"
Cohesion: 0.25
Nodes (8): environment, if, name, permissions, runs-on, timeout-minutes, cli, id-token

### Community 226 - "World"
Cohesion: 0.21
Nodes (5): print(), session(), journey(), pair(), World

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

### Community 238 - "devDependencies"
Cohesion: 0.14
Nodes (14): devDependencies, ink-testing-library@4.0.0, tsx@4.23.16, @types/node@^24, @types/react@19.3.4, @types/ws@^8.18.2, typescript@~5.9.3, vitest@^4.0.0 (+6 more)

### Community 239 - "lab/world.ts"
Cohesion: 0.05
Nodes (36): JsonProcess, ClaudeHost, configure(), hookToml(), answerAsGoogle(), bridge, effortOf(), isAnswer() (+28 more)

### Community 240 - "host/tools.ts"
Cohesion: 0.24
Nodes (9): merge(), nameOf(), names, record, show(), Shown, textOf(), ToolCall (+1 more)

### Community 241 - "toast.tsx"
Cohesion: 0.15
Nodes (19): FillingIcon(), Layout(), metadata, theme, variables, viewport, toast, Toast() (+11 more)

### Community 242 - "link/connection.ts"
Cohesion: 0.15
Nodes (12): account(), isOlderServer(), linkDefaults, Outgoing, priority, Reason, reasonOf(), results (+4 more)

### Community 243 - "ask-tool.ts"
Cohesion: 0.21
Nodes (11): ASK_TOOL, AskTool, callSchema, messageSchema, Open, startAskTool(), tool, Asked (+3 more)

### Community 244 - "ref_node_process"
Cohesion: 0.28
Nodes (4): rootEnv, packageDir, rootEnv, rootEnv

### Community 245 - "ref_node_os"
Cohesion: 0.07
Nodes (26): api, bridge, frames, installed, kinds, Observed, probe, Report (+18 more)

### Community 247 - "steps"
Cohesion: 0.39
Nodes (8): steps, steps, id, if, name, run, uses, working-directory

### Community 248 - "acp-agent.mjs"
Cohesion: 0.36
Nodes (10): ask(), call(), describe(), log(), questions, send(), turn(), update() (+2 more)

### Community 249 - "workflow_run"
Cohesion: 0.33
Nodes (6): on, workflow_dispatch, workflow_run, branches, types, workflows

### Community 250 - "Acp"
Cohesion: 0.29
Nodes (5): Acp, ACP_VERSION, AcpError, AcpHandlers, messageSchema

### Community 251 - "scripts"
Cohesion: 0.29
Nodes (7): scripts, build, dev, lint, lint:fix, test, typecheck

### Community 253 - "design-tokens/src/index.ts"
Cohesion: 0.33
Nodes (7): colors, motion, nativeTheme, panelWidth, radii, typeSize, unit

### Community 254 - "scripts"
Cohesion: 0.29
Nodes (7): scripts, build, dev, lint, lint:fix, test, typecheck

### Community 255 - "lab/hook.ts"
Cohesion: 0.33
Nodes (4): Behavior, file, [lab = "", label = ""], payload

## Knowledge Gaps
- **49 isolated node(s):** `../../tsconfig.base.json`, `../../tsconfig.base.json`, `matka`, `../../tsconfig.base.json`, `expo/tsconfig.base` (+44 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 2782 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **31 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `LogStore` connect `LogStore` to `LogDelivery`, `logs/store.ts`, `logs.test.ts`, `ref_vitest`, `manager.ts`, `Receiver`, `ref_node_crypto`, `output.ts`, `LogDelivery`, `commands/logs.ts`?**
  _High betweenness centrality (0.022) - this node is a cross-community bridge._
- **What connects `../../tsconfig.base.json`, `../../tsconfig.base.json`, `matka` to the rest of the system?**
  _49 weakly-connected nodes found - possible missing edges._
- **Should `server/package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.054706163401815576 - nodes in this community are weakly interconnected._
- **Why does `drizzle-orm` connect `server/package.json` to `models/index.ts`, `mcp-connection.model.ts`, `intervention.model.ts`, `intervention.model.ts`, `db/package.json`, `launch.model.ts`, `transcript.model.ts`, `db/src/index.ts`?**
  _High betweenness centrality (0.022) - this node is a cross-community bridge._
- **Should `commands/registry.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.054392236976506636 - nodes in this community are weakly interconnected._
- **Should `src/tools.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.050505050505050504 - nodes in this community are weakly interconnected._
- **Should `CI Checks Workflow` be split into smaller, more focused modules?**
  _Cohesion score 0.05893719806763285 - nodes in this community are weakly interconnected._