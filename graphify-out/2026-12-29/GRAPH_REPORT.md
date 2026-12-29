# Graph Report - Matka  (2026-12-29)

## Corpus Check
- 697 files · ~589,517 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 13 file(s) not represented in the graph (top: (none) 6, .example 3, .css 3)

## Summary
- 6231 nodes · 15597 edges · 226 communities (203 shown, 23 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 665 edges (avg confidence: 0.85)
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
- mcp.service.ts
- Question.tsx
- device.model.ts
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
- families/protocol.ts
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
- device-auth-request.model.ts
- client/package.json
- RemoteAnswers
- queue/package.json
- client/src/terminal.ts
- intervention.model.ts
- until
- agents/setup.ts
- lab/mcp.ts
- LogStore
- PendingBytes
- session.service.ts
- v1/terminal.ts
- daemon.ts
- AccountPage.tsx
- v1/batch.ts
- Question.tsx
- fleet.ts
- Button
- Matka
- Health.tsx
- real.ts
- SessionRegistry
- ref_node_fs
- launch.ts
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
- runtime/runs.ts
- grok.ts
- runtime.test.ts
- ConnectionPrincipal
- intervention.service.ts
- InterventionBook
- screens.test.tsx
- Phone
- auth/store.ts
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
- sharing.test.tsx
- client/tsconfig.json
- worker/src/main.ts
- mcp/tsconfig.json
- ref_matka_protocol
- src/launches.ts
- worker-containers.ts
- env.d.ts
- jest.setup.cjs
- storage.ts
- launch.model.ts
- remote-agent.ts
- codex-thread.ts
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
- newcomers.ts
- src/subagents.ts
- worker/tsconfig.build.json
- queue/tsconfig.build.json
- worker/tsconfig.json
- queue/tsconfig.json
- commands/logs.ts
- client/src/commands.ts
- batch-ingress.ts
- launch/service.ts
- Runs
- bootstrap.ts
- expo-router
- dashboard.test.tsx
- ref_node_os
- ref_node_process
- coordinator.ts
- capabilities.ts
- FakeSocket
- [id]/Session.tsx
- subagents.test.ts
- transcript.model.ts
- LiveTickets
- launch.service.ts
- producer.ts
- adapters.test.ts
- message.model.ts
- remote-lab.ts
- scripts
- scripts
- BatchLink
- scripts
- CommandRelay
- client/src/index.ts
- lab/hook.ts

## God Nodes (most connected - your core abstractions)
1. `Bench` - 106 edges
2. `until()` - 72 edges
3. `LogStore` - 68 edges
4. `same()` - 63 edges
5. `StorageError` - 62 edges
6. `buildHarness()` - 61 edges
7. `sleep()` - 60 edges
8. `check()` - 58 edges
9. `Muted()` - 53 edges
10. `until()` - 52 edges

## Surprising Connections (you probably didn't know these)
- `submit()` --indirect_call--> `entry()`  [INFERRED]
  apps/cli/src/ui/use-command-activity.ts → packages/client/test/agents.test.ts
- `selectSummaries()` --indirect_call--> `waiting()`  [INFERRED]
  packages/db/src/models/session.model.ts → scripts/gate/lab/real.ts
- `deadlineScenario()` --calls--> `LogStore`  [EXTRACTED]
  scripts/gate/src/families/extension/output.ts → apps/cli/src/logs/store.ts
- `deliveryScenario()` --calls--> `LogStore`  [EXTRACTED]
  scripts/gate/src/families/extension/output.ts → apps/cli/src/logs/store.ts
- `next()` --calls--> `device()`  [EXTRACTED]
  scripts/gate/src/families/extension/prompts.ts → apps/server/test/helpers/device.ts

## Import Cycles
- None detected.

## Communities (226 total, 23 thin omitted)

### Community 0 - "server/package.json"
Cohesion: 0.06
Nodes (61): approvalAudit, pendingInputs, deviceCredentials, devices, agentEnum, answerChannelEnum, approvalAuditActionEnum, auditActorTypeEnum (+53 more)

### Community 1 - "commands/registry.ts"
Cohesion: 0.06
Nodes (55): AuthService, Pairing, availableCommands(), Choice, Command, commands, Context, execute() (+47 more)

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
Nodes (76): css, {
  cssToReactNativeRuntime,
}, { execFileSync }, { StyleSheet }, { getDefaultConfig }, { withNativeWind }, dependencies, @clerk/expo@^4.18.11 (+68 more)

### Community 9 - "server.ts"
Cohesion: 0.05
Nodes (54): dependencies, @matka/core@workspace:*, @matka/protocol@workspace:*, @matka/services@workspace:*, @trpc/client@^11, @trpc/server@^11, devDependencies, @types/node@^24 (+46 more)

### Community 10 - "expo"
Cohesion: 0.11
Nodes (17): allowBackup, blockedPermissions, package, expo, android, backgroundColor, ios, name (+9 more)

### Community 11 - "families/index.ts"
Cohesion: 0.02
Nodes (127): permission, allScopes, everything, fast-check, failing, failures, family, [name, seedText, countText, file] (+119 more)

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
Nodes (44): bin, matka, dependencies, ink@8.0.0, @matka/adapters@workspace:*, @matka/core@workspace:*, @matka/protocol@workspace:*, react@19.3.1 (+36 more)

### Community 16 - "server/package.json"
Cohesion: 0.05
Nodes (53): dependencies, @clerk/backend@^3.41.0, hono@^4, @hono/node-server@^1.19.0, @matka/core@workspace:*, @matka/db@workspace:*, @matka/logger@workspace:*, @matka/mcp@workspace:* (+45 more)

### Community 17 - "redaction.ts"
Cohesion: 0.07
Nodes (36): dependencies, winston@^3.19.0, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports, @types/node (+28 more)

### Community 18 - "manager.ts"
Cohesion: 0.11
Nodes (44): defaultDirectory(), attachTo(), builtEntry(), Detached, forgetOutput(), keepOutput(), privateSockets(), reconcile() (+36 more)

### Community 19 - "Design Tokens Package Manifest"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 20 - "Mobile Package Scripts"
Cohesion: 0.09
Nodes (27): dependencies, @matka/core@workspace:*, @matka/db@workspace:*, @matka/protocol@workspace:*, zod@^4, devDependencies, @types/node@^24, typescript@~5.9.3 (+19 more)

### Community 21 - "db/package.json"
Cohesion: 0.15
Nodes (16): devDependencies, drizzle-kit@^0.31.0, @types/node@^24, @types/pg@^8.15.0, typescript@~5.9.3, vitest@^4.0.0, exports, ./testing (+8 more)

### Community 23 - "compilerOptions"
Cohesion: 0.22
Nodes (8): compilerOptions, jsx, outDir, rewriteRelativeImportExtensions, rootDir, extends, include, ../../tsconfig.base.json

### Community 24 - "Web Layout and Error Pages"
Cohesion: 0.15
Nodes (12): compilerOptions, exactOptionalPropertyTypes, module, noFallthroughCasesInSwitch, noImplicitOverride, noImplicitReturns, noUncheckedIndexedAccess, resolveJsonModule (+4 more)

### Community 25 - "ref_react"
Cohesion: 0.11
Nodes (21): react-native-safe-area-context@~5.11.1, @testing-library/react-native@^14.1.1, codeWords, Outcome, SignInScreen(), advance(), attempt(), begin() (+13 more)

### Community 26 - "v1/mcp.ts"
Cohesion: 0.04
Nodes (52): AGENTS_PATH, connectionInputSchema, connectionListSchema, ConnectionView, connectionViewSchema, CreateConnectionInput, createConnectionInputSchema, cursor (+44 more)

### Community 27 - "prompts.ts"
Cohesion: 0.10
Nodes (26): answersTo(), decide, Decision, generationOf(), isTooLong(), kinds, Line, Link (+18 more)

### Community 28 - "CLI Build TypeScript Config"
Cohesion: 0.20
Nodes (9): compilerOptions, jsx, module, moduleResolution, types, extends, include, ../../tsconfig.base.json (+1 more)

### Community 29 - "Metro and NativeWind Setup"
Cohesion: 0.22
Nodes (8): compilerOptions, jsx, module, moduleResolution, types, extends, include, ../../tsconfig.base.json

### Community 30 - "output.ts"
Cohesion: 0.09
Nodes (25): started(), answers, answerTo(), cleaning, Cleaning, dangerous, deadline, Deadline (+17 more)

### Community 31 - "Bench"
Cohesion: 0.14
Nodes (52): activatedSessions(), Bench, activateOneOfTwo(), asyncRewakeIdle(), asyncRewakeRacesUserInput(), asyncRewakeTimeout(), childLineage(), Claude (+44 more)

### Community 32 - "v1/launch.ts"
Cohesion: 0.04
Nodes (48): byAgent, choices, LAUNCH_TTL_SECONDS, LAUNCH_VERSION, LaunchAgent, launchAgentSchema, LaunchCommand, LaunchControls (+40 more)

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
Cohesion: 0.15
Nodes (26): AuthRuntime, healthController, createLiveController(), createMcpController(), createStreamController(), streamLimits, createTrpcController(), logUnexpected() (+18 more)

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
Cohesion: 0.19
Nodes (11): endedConnection(), listConnections(), BatchJob, jobId(), queueFor(), queuesOf(), rejectionOf(), rejectionText() (+3 more)

### Community 51 - "db/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 61 - "lab/codex.ts"
Cohesion: 0.11
Nodes (43): isAlive(), JsonProcess, socketListener(), until(), activateOneOfTwo(), asyncStopHookDoesNotWake(), block, childLineage() (+35 more)

### Community 62 - "db/src/index.ts"
Cohesion: 0.06
Nodes (39): dependencies, drizzle-orm@^0.44.0, pg@^8.16.0, connectDatabase(), ConnectDatabaseConfig, DatabaseHandle, DatabaseLogEvent, DatabaseLogger (+31 more)

### Community 63 - "mcp.service.ts"
Cohesion: 0.13
Nodes (5): Page, Services, WRITES_PER_MINUTE, TerminalService, RateLimiter

### Community 64 - "Question.tsx"
Cohesion: 0.12
Nodes (52): useAccount(), useScreenResource(), newKey(), Device(), Devices(), Choices(), ControlProps, LaunchControls() (+44 more)

### Community 65 - "device.model.ts"
Cohesion: 0.22
Nodes (10): DeviceRow, findOwnedMachineId(), getOwnedDevice(), lockDeviceForIngestion(), lockOwnedDevice(), markDeviceRevoked(), markDeviceSeen(), owned() (+2 more)

### Community 66 - "core/package.json"
Cohesion: 0.11
Nodes (21): dependencies, @matka/protocol@workspace:*, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports, ./tracking (+13 more)

### Community 67 - "payloads.ts"
Cohesion: 0.04
Nodes (67): agentHistory, files(), { findHistory, profileOf }, Kept, Of, { parseResume }, places, runRecords() (+59 more)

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
Cohesion: 0.08
Nodes (45): expo-secure-store@~58.0.4, AccountLayout(), unstable_settings, AccountRoute(), label(), labels, TabsLayout(), Notice() (+37 more)

### Community 73 - "v1/dashboard.ts"
Cohesion: 0.05
Nodes (43): ACTIVITY_PATH, ActivityEntry, activityEntrySchema, ActivityInput, activityInputSchema, activityPageSchema, AuditEntry, auditEntrySchema (+35 more)

### Community 74 - "core/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 75 - "gate/package.json"
Cohesion: 0.08
Nodes (33): axe-core, esbuild, devDependencies, axe-core@^4, @clerk/backend@^3.41.0, esbuild@^0.28.2, fast-check@^4, @matka/adapters@workspace:* (+25 more)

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

### Community 80 - "families/protocol.ts"
Cohesion: 0.08
Nodes (23): exchange(), FrameDecoder, FrameTooLarge, agent, answered, anyAgent, command, fixtures (+15 more)

### Community 81 - "tracking/index.ts"
Cohesion: 0.21
Nodes (11): Entry, Verdict, Change, iso(), limits, Options, Run, RunEnd (+3 more)

### Community 82 - "lab/dashboard.ts"
Cohesion: 0.06
Nodes (42): playwright-core, actions(), approve(), args, ask(), Evidence, Journey, journeys (+34 more)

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
Nodes (92): backupLine(), doctor(), setup(), SetupOptions, uninstall(), assertPrivate(), checkPrivateDirectory(), ensurePrivateDirectory() (+84 more)

### Community 87 - "v1/local.ts"
Cohesion: 0.03
Nodes (62): Activity, activitySchema, AgentKind, agentKindSchema, agentProcessSchema, agentSessionIdSchema, AgentStatus, change (+54 more)

### Community 88 - "commands/sessions.ts"
Cohesion: 0.05
Nodes (99): ApiFailure, agents, agentWords, captureNotice, block(), failures, messages(), pairingChanged() (+91 more)

### Community 89 - "v1/link.ts"
Cohesion: 0.05
Nodes (39): registerResponseSchema, launchCommandSchema, launchOfferRequestSchema, launchOfferResponseSchema, launchReportResponseSchema, launchReportSchema, actorSchema, Command (+31 more)

### Community 90 - "device-socket.ts"
Cohesion: 0.09
Nodes (28): Kind, line(), linkDefaults, LinkServices, messageLimit(), Peer, Speaker, speakLegacy() (+20 more)

### Community 91 - "Launches"
Cohesion: 0.11
Nodes (10): Launched, launchesPath(), LaunchJournal, Outcome, rowSchema, isUnchanged(), LaunchPolicy, Launches (+2 more)

### Community 92 - "adapters/package.json"
Cohesion: 0.11
Nodes (22): dependencies, @matka/protocol@workspace:*, zod@^4, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports (+14 more)

### Community 93 - "words.ts"
Cohesion: 0.07
Nodes (22): auditWords, choose(), chosen(), decisionNotes, endWords, eventWords(), formats, kindWords (+14 more)

### Community 94 - "ref_matka_client"
Cohesion: 0.25
Nodes (8): session, show(), Command(), CommandList(), Picker(), Confirm(), Progress(), Steer()

### Community 95 - "upgrade.ts"
Cohesion: 0.04
Nodes (36): attachLiveSocket(), listen(), Command, testAuthority(), approve, asking(), connect(), Server (+28 more)

### Community 96 - "Outbox"
Cohesion: 0.11
Nodes (9): withdrawAll(), memoryName(), Outbox, outboxPath(), parseMemory(), conversationOf(), Sharing, open() (+1 more)

### Community 97 - "ingestion.ts"
Cohesion: 0.05
Nodes (36): ContinueRunRequest, continueRunRequestSchema, ContinueRunResponse, continueRunResponseSchema, EndRunRequest, endRunRequestSchema, EndRunResponse, endRunResponseSchema (+28 more)

### Community 98 - "adapter.ts"
Cohesion: 0.09
Nodes (23): Capabilities, common, Dialect, foreignFields, foreignVariables, hasMarkOfOther(), HookFile, HookRegistration (+15 more)

### Community 99 - "mcp-connection.service.ts"
Cohesion: 0.09
Nodes (21): ADR-0001, RFC-8252, AuthService, Submitted, Assignment, atProvider(), knownScopes(), McpConnectionService (+13 more)

### Community 100 - "design-tokens/src/index.ts"
Cohesion: 0.33
Nodes (7): colors, motion, nativeTheme, panelWidth, radii, typeSize, unit

### Community 101 - "mcp-connection.model.ts"
Cohesion: 0.10
Nodes (17): listDevicesByOwner(), listStartableDevices(), AssignmentRow, lockActiveConnection(), owned(), OwnedConnection, revokeConnection(), updateConnection() (+9 more)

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
Nodes (58): connectSocket(), device(), ask(), run(), until(), linkSocket(), askInput(), bash() (+50 more)

### Community 106 - "queue/src/index.ts"
Cohesion: 0.14
Nodes (13): CommandProducer, commandQueueNames, CommandQueueOptions, CommandWorkerOptions, CommandWorkers, refusalOf(), submissionId(), SubmissionState (+5 more)

### Community 107 - "device-auth-request.model.ts"
Cohesion: 0.09
Nodes (13): acceptPoll(), DeviceAuthRequestRow, insertAuthRequest(), seconds(), insertIntervention(), listUndelivered(), lockDelivery(), abandonLaunches() (+5 more)

### Community 108 - "client/package.json"
Cohesion: 0.09
Nodes (26): dependencies, @matka/protocol@workspace:*, @matka/trpc@workspace:*, @xterm/headless@6.0.0, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0 (+18 more)

### Community 109 - "RemoteAnswers"
Cohesion: 0.10
Nodes (5): canRun(), isOffer(), RemoteAnswers, Journal, journalScenario()

### Community 110 - "queue/package.json"
Cohesion: 0.14
Nodes (18): dependencies, bullmq@6.9.2, @matka/protocol@workspace:*, zod@^4, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0 (+10 more)

### Community 111 - "client/src/terminal.ts"
Cohesion: 0.09
Nodes (13): gapWords, hex(), indexed(), Item, Output, OutputLine, OutputStream, palette (+5 more)

### Community 112 - "intervention.model.ts"
Cohesion: 0.06
Nodes (36): before(), position, AuditRow, cancellation, details, fate, findOwnedIntervention(), getIntervention() (+28 more)

### Community 113 - "until"
Cohesion: 0.11
Nodes (52): firstPayloads(), HookRecord, sleep(), claudeSettlesIn(), managed(), slowCloudRemote(), slowInterface(), slowResume() (+44 more)

### Community 114 - "agents/setup.ts"
Cohesion: 0.16
Nodes (13): agentSetup, { applyPlan, planSetup, planUninstall }, everything(), files, grouped(), Json, Of, programs (+5 more)

### Community 115 - "lab/mcp.ts"
Cohesion: 0.08
Nodes (22): Coordinator, agents, args, audit(), bridges, connect(), Connected, Evidence (+14 more)

### Community 117 - "PendingBytes"
Cohesion: 0.23
Nodes (4): PendingBytes, BatchProducer, BatchWorkers, queue()

### Community 118 - "session.service.ts"
Cohesion: 0.14
Nodes (16): commandsSchema, payloadSchema, SessionService, toBody(), toSummary(), toTimeline(), decode(), decodePosition() (+8 more)

### Community 119 - "v1/terminal.ts"
Cohesion: 0.05
Nodes (38): signalSchema, LIVE_PROTOCOL, liveCloseCodes, LiveMessage, liveMessageSchema, LiveRequest, liveRequestSchema, MAX_LIVE_BYTES (+30 more)

### Community 120 - "daemon.ts"
Cohesion: 0.07
Nodes (32): runDaemon(), LaunchOptions, ActivityFeed, answer(), bind(), clearStaleSocket(), DaemonOptions, Ending (+24 more)

### Community 121 - "AccountPage.tsx"
Cohesion: 0.09
Nodes (41): AccountPage(), CenteredPage(), NotConfigured(), pages, Agents(), AgentsPage(), metadata, ActivateDevice() (+33 more)

### Community 122 - "v1/batch.ts"
Cohesion: 0.07
Nodes (29): Batch, BATCH_VERSION, BatchKind, batchKindSchema, BatchRejection, batchRejectionSchema, BatchReply, batchReplySchema (+21 more)

### Community 123 - "Question.tsx"
Cohesion: 0.18
Nodes (16): useTimeLeft(), Inbox(), QuestionRow, summary(), Answer(), ControlProps, Controls(), Intervention() (+8 more)

### Community 124 - "fleet.ts"
Cohesion: 0.07
Nodes (37): expected(), add(), Agent, answer(), began, CLAUDES, clock(), closing (+29 more)

### Community 125 - "Button"
Cohesion: 0.14
Nodes (31): ControlProps, Controls(), Intervention(), Message(), Permission(), Question(), Questions(), TextArea() (+23 more)

### Community 126 - "Matka"
Cohesion: 0.12
Nodes (24): matkaTracksOnlyA(), slowCloudSharesOnlyA(), cloudJourney(), configure(), installedHooks(), codexSettlesIn(), configure(), matkaSetupNeedsReview() (+16 more)

### Community 127 - "Health.tsx"
Cohesion: 0.21
Nodes (3): root, Health(), Page()

### Community 128 - "real.ts"
Cohesion: 0.09
Nodes (38): api, approving(), began, bridges, check(), [, claims = ""], complete(), content() (+30 more)

### Community 129 - "SessionRegistry"
Cohesion: 0.19
Nodes (3): keyOf(), SessionRegistry, TrackingError

### Community 130 - "ref_node_fs"
Cohesion: 0.04
Nodes (59): Behavior, Experiment, Json, labRoot, REAL, events, bridge, connectOutside() (+51 more)

### Community 131 - "launch.ts"
Cohesion: 0.10
Nodes (19): run(), binary, Command, direct(), events, failed, file, guests (+11 more)

### Community 132 - "DevicePrincipal"
Cohesion: 0.09
Nodes (25): batchDigest(), BatchOutcome, BatchService, Content, entryId(), isWithdrawn(), ReadBatch, readBatch() (+17 more)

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

### Community 140 - "app.ts"
Cohesion: 0.12
Nodes (22): AppOptions, createApp(), createHttpServer(), limits, NodeHandler, withAccessLog(), classify(), errorHandler() (+14 more)

### Community 141 - "Agents.tsx"
Cohesion: 0.10
Nodes (22): AccessFields(), Choice(), Grant, Group(), scopes, smallestGrant, Targets, toggled() (+14 more)

### Community 142 - "ref_matka_client"
Cohesion: 0.10
Nodes (19): device, enter(), press(), renderLive(), request, session, setup(), Activation() (+11 more)

### Community 143 - "runtime/runs.ts"
Cohesion: 0.23
Nodes (8): journalPath(), Outcome, rowSchema, isBusy(), openDatabase(), prepareFile(), sqlite(), whenFree()

### Community 144 - "grok.ts"
Cohesion: 0.14
Nodes (21): Adapter, blockPrompt(), createNormalizer(), localOnly, Meaning, Payload, promptMeaning(), read() (+13 more)

### Community 145 - "runtime.test.ts"
Cohesion: 0.07
Nodes (48): agentProcess(), childrenOf(), lookUp(), Row, shellsOf(), createDaemonClient(), describe(), handleHook() (+40 more)

### Community 147 - "intervention.service.ts"
Cohesion: 0.13
Nodes (18): CommandService, decisionOf(), Delivery, InterventionService, metadataSchema, needsPerson(), reasonOf(), requestOf() (+10 more)

### Community 148 - "InterventionBook"
Cohesion: 0.15
Nodes (4): InterventionBook, add(), approve, shell

### Community 149 - "screens.test.tsx"
Cohesion: 0.14
Nodes (17): at(), event(), Fake, fakeApi(), fakeStream(), metrics, question(), session() (+9 more)

### Community 151 - "auth/store.ts"
Cohesion: 0.08
Nodes (27): Api, Options, Renewal, Config, configSchema, Credentials, credentialsSchema, origin (+19 more)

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
Cohesion: 0.08
Nodes (36): openBrowser(), activationPage(), AuthDeps, cancelled(), createAuthService(), finish(), undo(), guarded() (+28 more)

### Community 160 - "logs/store.ts"
Cohesion: 0.07
Nodes (28): DELAYED_AFTER, deliveryDefaults, DeliveryOptions, Wait, isAlive(), LogOptions, batchRow, Body (+20 more)

### Community 162 - "routes/index.ts"
Cohesion: 0.22
Nodes (20): createAuthController(), PollRequest, createDeviceController(), createIngestionController(), createInterventionController(), Input, createMessageController(), deviceAuth() (+12 more)

### Community 163 - "client/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 164 - "mcp/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 165 - "sharing.test.tsx"
Cohesion: 0.11
Nodes (22): ApiError, createApi(), call(), readBounded(), retryAfter(), deliver(), idFrom(), linkApi() (+14 more)

### Community 166 - "client/tsconfig.json"
Cohesion: 0.29
Nodes (6): compilerOptions, lib, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 167 - "worker/src/main.ts"
Cohesion: 0.32
Nodes (4): configSchema, WorkerConfig, parsed, env

### Community 168 - "mcp/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 169 - "ref_matka_protocol"
Cohesion: 0.05
Nodes (73): names, soon, compact, setup(), Peer, Services, setup(), Client (+65 more)

### Community 170 - "src/launches.ts"
Cohesion: 0.25
Nodes (5): launchPromptProblem(), modeWords, reasons, agentNames, messageProblem()

### Community 171 - "worker-containers.ts"
Cohesion: 0.18
Nodes (15): close, connected(), container(), deliver(), docker(), during(), exec, Machine (+7 more)

### Community 174 - "storage.ts"
Cohesion: 0.09
Nodes (23): BlockReason, blockReasonSchema, Memory, memorySchema, NewEvent, outboxLimits, runRow, RunSummary (+15 more)

### Community 176 - "launch.model.ts"
Cohesion: 0.07
Nodes (30): Page, Position, activeCredential(), findActiveCredential(), findCredential(), insertCredential(), isCredentialActive(), isCredentialEnding() (+22 more)

### Community 177 - "remote-agent.ts"
Cohesion: 0.15
Nodes (7): api, at, harness, main, offer, ready, results

### Community 178 - "codex-thread.ts"
Cohesion: 0.10
Nodes (22): CodexThreads, codexThreads(), commandCalls, connected(), controlSocket(), idle(), itemsSchema, MessageFate (+14 more)

### Community 179 - "Receiver"
Cohesion: 0.39
Nodes (3): Gap, Receiver, runCapture()

### Community 180 - "TerminalSanitizer"
Cohesion: 0.14
Nodes (10): HIDDEN, isRandom(), rules, secretSpans(), Span, VALUE, Mark, TerminalSanitizer (+2 more)

### Community 181 - "uploader.test.ts"
Cohesion: 0.12
Nodes (10): Uploader, add(), agree(), begin(), event(), Overrides, Reply, scripted() (+2 more)

### Community 182 - "sharing.test.ts"
Cohesion: 0.20
Nodes (9): categories, SUBAGENT_DETAILS, toBody(), toRunEvent(), withoutSubagentDetails(), done, opened, uuid() (+1 more)

### Community 183 - "World"
Cohesion: 0.16
Nodes (7): idle(), print(), ask(), pair(), session(), journey(), World

### Community 184 - "LogDelivery"
Cohesion: 0.22
Nodes (3): LogDelivery, StoredBatch, deliver()

### Community 185 - "v1/subagents.ts"
Cohesion: 0.13
Nodes (14): SessionAgent, subagentKindSchema, MAX_SUBAGENT_EVENTS, MAX_SUBAGENTS, Subagent, SubagentCoverage, subagentCoverageSchema, SubagentList (+6 more)

### Community 186 - "Stack"
Cohesion: 0.19
Nodes (8): Session, clerkSite(), assertBuilt(), assertFree(), docker(), freePort(), Stack, until()

### Community 187 - "scripts"
Cohesion: 0.33
Nodes (6): scripts, build, lint, lint:fix, test, typecheck

### Community 188 - "message.service.ts"
Cohesion: 0.25
Nodes (5): digest(), isOpen(), MessageService, toView(), sessionChange()

### Community 189 - "src/intervention.ts"
Cohesion: 0.11
Nodes (28): claudeCode, codex, copilot, cursor, gemini, grok, adapters, askSchema (+20 more)

### Community 190 - "newcomers.ts"
Cohesion: 0.13
Nodes (12): runLab(), sanitize(), ClaudeHost, hookToml(), ask(), command(), meet(), Newcomer (+4 more)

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
Cohesion: 0.14
Nodes (21): amount(), captureId(), captureLine(), confirm(), environmentOf(), findCapture(), keep(), logLine() (+13 more)

### Community 197 - "client/src/commands.ts"
Cohesion: 0.18
Nodes (4): about, AgentCommand, agentCommands, CommandCatalog

### Community 198 - "batch-ingress.ts"
Cohesion: 0.17
Nodes (10): About, accepted(), BatchIngress, BatchStore, Budget, head(), ingressDefaults, later() (+2 more)

### Community 200 - "launch/service.ts"
Cohesion: 0.08
Nodes (44): launch(), LAUNCH_USAGE, parseAllow(), refuse(), terms(), hasHooks(), offerAll(), offerOf() (+36 more)

### Community 201 - "Runs"
Cohesion: 0.23
Nodes (6): logsPath(), noteSize(), runHere(), runManaged(), nameOf(), Runs

### Community 202 - "bootstrap.ts"
Cohesion: 0.05
Nodes (44): createAuthRuntime(), attachShutdown(), defaultDeps, listen(), ServerRuntimeDeps, startServer(), ClerkConfig, connect() (+36 more)

### Community 203 - "expo-router"
Cohesion: 0.24
Nodes (8): ActivityRoute(), OutputRoute(), QuestionRoute(), SessionRoute(), ActivityScreen(), Entry(), NotFound(), expo-router

### Community 204 - "dashboard.test.tsx"
Cohesion: 0.12
Nodes (18): Activity(), ActivityView(), Events(), outcomes, Place(), Questions(), what(), ActivityPage() (+10 more)

### Community 205 - "ref_node_os"
Cohesion: 0.03
Nodes (62): Arrival, Machine, Order, Report, fingerprint(), limits, limits, out (+54 more)

### Community 206 - "ref_node_process"
Cohesion: 0.28
Nodes (4): rootEnv, packageDir, rootEnv, rootEnv

### Community 207 - "coordinator.ts"
Cohesion: 0.18
Nodes (12): answerAsGoogle(), isAnswer(), Json, ModelRequest, sse(), startModel(), Step, Answer (+4 more)

### Community 208 - "capabilities.ts"
Cohesion: 0.20
Nodes (8): capabilities, CapabilityRecord, evidence, known, note, recordSchema, { agents }, root

### Community 210 - "[id]/Session.tsx"
Cohesion: 0.11
Nodes (34): Device(), DeviceList(), useAnswered(), Listener, Live, LiveContext, LiveStatus(), Resource (+26 more)

### Community 211 - "subagents.test.ts"
Cohesion: 0.23
Nodes (6): Seen, SubagentRow, subagentsOf(), of(), parents(), states()

### Community 212 - "transcript.model.ts"
Cohesion: 0.15
Nodes (11): expireTerminalText(), insertTerminalEntry(), isTerminal, removeTerminalText(), removeText(), source(), streamOf, TERMINAL_BLOCK (+3 more)

### Community 214 - "launch.service.ts"
Cohesion: 0.13
Nodes (10): isFinal(), LaunchDelivery, LaunchService, rank, refuse(), SILENCE, stateOf(), Wanted (+2 more)

### Community 215 - "producer.ts"
Cohesion: 0.21
Nodes (11): ioredis@6.2.0, batchJobSchema, QueueKind, queueKinds, queueNames, Enqueued, JobState, QueueOptions (+3 more)

### Community 216 - "adapters.test.ts"
Cohesion: 0.20
Nodes (8): renaming(), eventOf(), fixture(), fixtures, guests, hosts, normalize(), Payload

### Community 217 - "message.model.ts"
Cohesion: 0.19
Nodes (6): getMessage(), isQueued, listMessages(), MessageDetails, selectMessages(), takeMessages()

### Community 218 - "remote-lab.ts"
Cohesion: 0.21
Nodes (11): bridge, file(), harness, kinds, LIMIT, look(), pause(), probe (+3 more)

### Community 219 - "scripts"
Cohesion: 0.17
Nodes (12): scripts, gate, lab, lab:mcp, lab:remote, lint, lint:fix, load (+4 more)

### Community 220 - "scripts"
Cohesion: 0.20
Nodes (10): scripts, android, build, compat, dev, ios, lint, lint:fix (+2 more)

### Community 222 - "scripts"
Cohesion: 0.22
Nodes (9): scripts, build, db:generate, db:migrate, db:studio, lint, lint:fix, test (+1 more)

### Community 224 - "client/src/index.ts"
Cohesion: 0.29
Nodes (3): Page, ago(), relative()

### Community 225 - "lab/hook.ts"
Cohesion: 0.33
Nodes (4): Behavior, file, [lab = "", label = ""], payload

## Knowledge Gaps
- **43 isolated node(s):** `./tsconfig.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `./tsconfig.json`, `./tsconfig.json` (+38 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 2454 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **23 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `drizzle-orm` connect `server/package.json` to `device.model.ts`, `mcp-connection.model.ts`, `device-auth-request.model.ts`, `launch.model.ts`, `intervention.model.ts`, `transcript.model.ts`, `db/package.json`, `message.model.ts`, `db/src/index.ts`?**
  _High betweenness centrality (0.038) - this node is a cross-community bridge._
- **What connects `./tsconfig.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json` to the rest of the system?**
  _43 weakly-connected nodes found - possible missing edges._
- **Should `server/package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.06323396567299007 - nodes in this community are weakly interconnected._
- **Why does `next` connect `AccountPage.tsx` to `Mobile Package Dev Dependencies`, `dashboard.test.tsx`, `[id]/Session.tsx`, `Button`, `Health.tsx`?**
  _High betweenness centrality (0.023) - this node is a cross-community bridge._
- **Should `commands/registry.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06234177215189873 - nodes in this community are weakly interconnected._
- **Why does `react-native` connect `lib/account.tsx` to `Question.tsx`, `mobile/package.json`, `expo-router`, `screens.test.tsx`, `ref_react`, `Question.tsx`?**
  _High betweenness centrality (0.015) - this node is a cross-community bridge._
- **Should `src/tools.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.050505050505050504 - nodes in this community are weakly interconnected._