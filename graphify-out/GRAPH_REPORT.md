# Graph Report - Matka  (2027-01-02)

## Corpus Check
- 759 files · ~625,988 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 28 file(s) not represented in the graph (top: .markdown 13, (none) 7, .example 4)

## Summary
- 6782 nodes · 16710 edges · 258 communities (221 shown, 37 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 674 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `bce9af0d`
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
- content/index.ts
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
- bench.ts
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
- gate/src/main.ts
- fleet.ts
- Live.tsx
- until
- app/page.tsx
- real.ts
- SessionRegistry
- downloads/page.tsx
- new/NewAgent.tsx
- DevicePrincipal
- cli-package.mjs
- mobile.ts
- gate/tsconfig.json
- package.json
- global-error.tsx
- DeviceLink
- ingestion.integration.test.ts
- app.ts
- Agents.tsx
- launch.test.tsx
- deploy
- grok.ts
- ref_vitest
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
- TerminalService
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
- dashboard.test.tsx
- web.ts
- families/protocol.ts
- Receiver
- TerminalSanitizer
- daemon.ts
- sharing.test.ts
- batch-ingress.ts
- LogDelivery
- v1/subagents.ts
- Stack
- scripts
- message.service.ts
- src/intervention.ts
- ref_node_fs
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
- Live.tsx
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
- Button
- build
- web
- redis
- android
- env
- healthcheck
- cli
- Frame.tsx
- BY_NAME
- effortProblem
- effortWords
- hasEffort
- launchModelProblem
- modeWords
- Copy.tsx
- services
- driver
- deploy.sh
- redis
- dependencies
- ClaudeHost
- Coordinator
- Login.tsx
- Signals
- clerk.test.ts
- ref_node_process
- ActivateDevice.tsx
- steps
- scripts
- workflow_run
- @clerk/backend@^3.41.0
- @matka/protocol@workspace:*
- @matka/queue@workspace:*
- @matka/services@workspace:*
- @matka/trpc@workspace:*
- ws@^8.23.4
- zod@^4
- markdown.d.ts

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
- `bundle()` --indirect_call--> `entry()`  [INFERRED]
  scripts/gate/src/families/web.ts → packages/client/test/agents.test.ts
- `selectSummaries()` --indirect_call--> `waiting()`  [INFERRED]
  packages/db/src/models/session.model.ts → scripts/gate/lab/real.ts
- `deadlineScenario()` --calls--> `LogStore`  [EXTRACTED]
  scripts/gate/src/families/extension/output.ts → apps/cli/src/logs/store.ts

## Import Cycles
- None detected.

## Communities (258 total, 37 thin omitted)

### Community 0 - "server/package.json"
Cohesion: 0.06
Nodes (63): approvalAudit, pendingInputs, deviceCredentials, devices, agentEnum, answerChannelEnum, approvalAuditActionEnum, auditActorTypeEnum (+55 more)

### Community 1 - "commands/registry.ts"
Cohesion: 0.07
Nodes (49): Api, AuthService, Pairing, availableCommands(), Choice, Command, commands, Context (+41 more)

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
Cohesion: 0.04
Nodes (66): dependencies, class-variance-authority@^0.7.1, @clerk/nextjs@^7.15.3, @clerk/ui@^1.48.0, cmdk@^1.1.1, cn@^0.5.2, @fontsource-variable/bricolage-grotesque@^6.0.3, lucide-react@^1.98.0 (+58 more)

### Community 6 - "connection.ts"
Cohesion: 0.06
Nodes (36): name, runs-on, steps, timeout-minutes, env, EXPO_NO_TELEMETRY, NEXT_TELEMETRY_DISABLED, jobs (+28 more)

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
Cohesion: 0.02
Nodes (115): fast-check, failing, failures, family, [name, seedText, countText, file], passed, [seed, count], started (+107 more)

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
Nodes (44): bin, matka-cli, defaultServer, dependencies, ink@8.0.0, @matka/adapters@workspace:*, @matka/core@workspace:*, @matka/protocol@workspace:* (+36 more)

### Community 16 - "server/package.json"
Cohesion: 0.15
Nodes (18): devDependencies, @matka/client@workspace:*, @modelcontextprotocol/client@2.6.0, @types/morgan@^1.9.10, @types/node@^24, @types/ws@^8.18.2, typescript@~5.9.3, vitest@^4.0.0 (+10 more)

### Community 17 - "redaction.ts"
Cohesion: 0.07
Nodes (36): dependencies, winston@^3.19.0, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports, @types/node (+28 more)

### Community 18 - "manager.ts"
Cohesion: 0.08
Nodes (50): defaultDirectory(), runManaged(), attachTo(), builtEntry(), Detached, ensureDetached(), forgetOutput(), keepOutput() (+42 more)

### Community 19 - "Design Tokens Package Manifest"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 20 - "Mobile Package Scripts"
Cohesion: 0.09
Nodes (27): dependencies, @matka/core@workspace:*, @matka/db@workspace:*, @matka/protocol@workspace:*, zod@^4, devDependencies, @types/node@^24, typescript@~5.9.3 (+19 more)

### Community 21 - "db/package.json"
Cohesion: 0.09
Nodes (25): devDependencies, drizzle-kit@^0.31.0, @types/node@^24, @types/pg@^8.15.0, typescript@~5.9.3, vitest@^4.0.0, exports, ./testing (+17 more)

### Community 22 - "content/index.ts"
Cohesion: 0.06
Nodes (37): DocPage(), block(), headings, inline(), is(), Markdown(), Table(), Heading (+29 more)

### Community 23 - "compilerOptions"
Cohesion: 0.22
Nodes (8): compilerOptions, jsx, outDir, rewriteRelativeImportExtensions, rootDir, extends, include, ../../tsconfig.base.json

### Community 24 - "Web Layout and Error Pages"
Cohesion: 0.15
Nodes (12): compilerOptions, exactOptionalPropertyTypes, module, noFallthroughCasesInSwitch, noImplicitOverride, noImplicitReturns, noUncheckedIndexedAccess, resolveJsonModule (+4 more)

### Community 25 - "ref_react"
Cohesion: 0.09
Nodes (29): @clerk/expo@^4.18.11, react-native-safe-area-context@~5.11.1, @testing-library/react-native@^14.1.1, Notice(), RootLayout(), Screens(), codeWords, Outcome (+21 more)

### Community 26 - "v1/mcp.ts"
Cohesion: 0.04
Nodes (52): AGENTS_PATH, connectionInputSchema, connectionListSchema, ConnectionView, connectionViewSchema, CreateConnectionInput, createConnectionInputSchema, cursor (+44 more)

### Community 27 - "command.tsx"
Cohesion: 0.09
Nodes (30): excerpt(), find(), Search(), Entry, Command(), CommandDialog(), CommandEmpty(), CommandGroup() (+22 more)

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
Cohesion: 0.30
Nodes (10): createLiveController(), createStreamController(), streamLimits, humanAuth(), allowedOrigin(), browserCors(), liveRoutes(), streamRoutes() (+2 more)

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
Nodes (51): isAlive(), socketListener(), until(), activateOneOfTwo(), asyncStopHookDoesNotWake(), block, childLineage(), Client (+43 more)

### Community 62 - "db/src/index.ts"
Cohesion: 0.05
Nodes (43): { Client }, { drizzle }, { migrate }, require, dependencies, drizzle-orm@^0.44.0, pg@^8.16.0, connectDatabase() (+35 more)

### Community 63 - "runtime/history.ts"
Cohesion: 0.08
Nodes (35): describe(), handleHook(), HookOptions, HookOutput, problem(), readInput(), runHook(), withProfile() (+27 more)

### Community 64 - "Muted"
Cohesion: 0.13
Nodes (54): NewAgentRoute(), useAccount(), useScreenResource(), Device(), Devices(), AgentProps, Asked, ChangeProps (+46 more)

### Community 65 - "models/index.ts"
Cohesion: 0.10
Nodes (25): activeCredential(), findActiveCredential(), findCredential(), insertCredential(), isCredentialActive(), isCredentialEnding(), isCredentialUnrevoked(), listActiveCredentials() (+17 more)

### Community 66 - "core/package.json"
Cohesion: 0.11
Nodes (21): dependencies, @matka/protocol@workspace:*, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports, ./tracking (+13 more)

### Community 67 - "payloads.ts"
Cohesion: 0.04
Nodes (67): { createDaemonClient }, forget, goOn(), { handleHook }, ids, Model, moment, Of (+59 more)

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
Cohesion: 0.09
Nodes (38): AccountLayout(), unstable_settings, AccountRoute(), label(), labels, TabsLayout(), stackStyle, Account (+30 more)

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
Nodes (29): events(), { LogDelivery }, { LogStore, logAccount }, { Runs }, sharedRun(), soon, world(), WorldOptions (+21 more)

### Community 80 - "bench.ts"
Cohesion: 0.07
Nodes (30): subagentsOf(), Behavior, Experiment, firstPayloads(), HookRecord, Json, JsonProcess, labRoot (+22 more)

### Community 81 - "tracking/index.ts"
Cohesion: 0.17
Nodes (13): Entry, Verdict, Change, iso(), limits, Options, Run, RunEnd (+5 more)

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
Cohesion: 0.04
Nodes (100): backupLine(), doctor(), runDaemon(), setup(), SetupOptions, uninstall(), logLine(), remoteLine() (+92 more)

### Community 87 - "v1/local.ts"
Cohesion: 0.03
Nodes (62): Activity, activitySchema, AgentKind, agentKindSchema, agentProcessSchema, agentSessionIdSchema, AgentStatus, change (+54 more)

### Community 88 - "commands/sessions.ts"
Cohesion: 0.05
Nodes (89): agents, agentWords, captureNotice, block(), failures, messages(), pairingChanged(), Result (+81 more)

### Community 89 - "v1/link.ts"
Cohesion: 0.05
Nodes (39): registerResponseSchema, launchCommandSchema, launchOfferRequestSchema, launchOfferResponseSchema, launchReportResponseSchema, launchReportSchema, actorSchema, Command (+31 more)

### Community 90 - "device-socket.ts"
Cohesion: 0.08
Nodes (33): Kind, line(), linkDefaults, LinkServices, messageLimit(), Peer, Speaker, speakLegacy() (+25 more)

### Community 91 - "Launches"
Cohesion: 0.12
Nodes (5): Launched, LaunchJournal, Launches, Refusal, Run

### Community 92 - "adapters/package.json"
Cohesion: 0.11
Nodes (22): dependencies, @matka/protocol@workspace:*, zod@^4, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports (+14 more)

### Community 93 - "words.ts"
Cohesion: 0.07
Nodes (24): ago(), auditWords, choose(), chosen(), decisionNotes, endWords, eventWords(), formats (+16 more)

### Community 94 - "commands/logs.ts"
Cohesion: 0.14
Nodes (23): amount(), captureId(), captureLine(), confirm(), environmentOf(), findCapture(), keep(), logs() (+15 more)

### Community 95 - "upgrade.ts"
Cohesion: 0.04
Nodes (46): LogRecord, parseLog(), testAuthority(), approve, asking(), connect(), Server, api (+38 more)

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
Nodes (20): ADR-0001, RFC-8252, AuthService, Delivery, Assignment, atProvider(), knownScopes(), McpConnectionService (+12 more)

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
Nodes (61): connectSocket(), device(), until(), linkSocket(), askInput(), bash(), spoken(), world() (+53 more)

### Community 106 - "queue/src/index.ts"
Cohesion: 0.13
Nodes (16): CommandProducer, commandQueueNames, CommandQueueOptions, CommandWorkerOptions, CommandWorkers, refusalOf(), submissionId(), SubmissionState (+8 more)

### Community 107 - "logs.test.ts"
Cohesion: 0.11
Nodes (15): batchRow, Body, bodyLength(), Capture, captureRow, logLimits, LogLimits, missing() (+7 more)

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
Nodes (48): sleep(), claudeSettlesIn(), managed(), slowCloudRemote(), slowInterface(), slowResume(), slowSideQuestion(), codexSettlesIn() (+40 more)

### Community 114 - "mcp.routes.ts"
Cohesion: 0.20
Nodes (15): createMcpController(), createTrpcController(), classify(), errorHandler(), frameworkCodes, logUnexpected(), responses, mcpAuth() (+7 more)

### Community 115 - "lab/mcp.ts"
Cohesion: 0.09
Nodes (23): agents, args, ask(), audit(), bridges, Connected, Evidence, handedOff() (+15 more)

### Community 116 - "LogStore"
Cohesion: 0.14
Nodes (4): digestOf(), LogStore, noteSize(), transaction()

### Community 117 - "PendingBytes"
Cohesion: 0.18
Nodes (5): PendingBytes, BatchProducer, BatchWorkers, NotYet, queue()

### Community 118 - "session.service.ts"
Cohesion: 0.10
Nodes (27): Submitted, decisionOf(), metadataSchema, reasonOf(), requestOf(), stateOf(), Target, toAuditEntry() (+19 more)

### Community 119 - "v1/terminal.ts"
Cohesion: 0.05
Nodes (38): signalSchema, LIVE_PROTOCOL, liveCloseCodes, LiveMessage, liveMessageSchema, LiveRequest, liveRequestSchema, MAX_LIVE_BYTES (+30 more)

### Community 120 - "local/hook.ts"
Cohesion: 0.09
Nodes (15): ActivityFeed, agentProcess(), childrenOf(), lookUp(), Row, shellsOf(), handler(), keyOf() (+7 more)

### Community 121 - "AccountPage.tsx"
Cohesion: 0.10
Nodes (35): AccountPage(), CenteredPage(), NotConfigured(), pages, ActivityPage(), metadata, readView(), AgentsPage() (+27 more)

### Community 122 - "v1/batch.ts"
Cohesion: 0.07
Nodes (29): Batch, BATCH_VERSION, BatchKind, batchKindSchema, BatchRejection, batchRejectionSchema, BatchReply, batchReplySchema (+21 more)

### Community 123 - "gate/src/main.ts"
Cohesion: 0.06
Nodes (34): agentFamilies, extensionFamilies, families, mcpFamilies, fingerprint(), Batch, batch(), batchSize (+26 more)

### Community 124 - "fleet.ts"
Cohesion: 0.06
Nodes (41): expected(), idle(), add(), Agent, answer(), began, CLAUDES, clock() (+33 more)

### Community 125 - "Live.tsx"
Cohesion: 0.20
Nodes (14): ControlProps, Controls(), Intervention(), Message(), Permission(), Question(), Questions(), useDraft() (+6 more)

### Community 126 - "until"
Cohesion: 0.15
Nodes (18): matkaTracksOnlyA(), slowCloudSharesOnlyA(), bridge, cloudJourney(), connectOutside(), PORT, Session, matkaSetupNeedsReview() (+10 more)

### Community 127 - "app/page.tsx"
Cohesion: 0.09
Nodes (29): features, Features(), sessions, Start, levels, Reach(), Answer, between() (+21 more)

### Community 128 - "real.ts"
Cohesion: 0.09
Nodes (38): api, approving(), began, bridges, check(), [, claims = ""], complete(), content() (+30 more)

### Community 129 - "SessionRegistry"
Cohesion: 0.19
Nodes (3): keyOf(), SessionRegistry, TrackingError

### Community 130 - "downloads/page.tsx"
Cohesion: 0.11
Nodes (22): npm, Android, AndroidPanel(), Checksum(), day, Downloads(), Entry(), metadata (+14 more)

### Community 131 - "new/NewAgent.tsx"
Cohesion: 0.22
Nodes (23): AgentProps, Asked, ChangeProps, Choices(), ControlProps, LaunchControls(), Receipt(), Resume() (+15 more)

### Community 132 - "DevicePrincipal"
Cohesion: 0.08
Nodes (26): batchDigest(), BatchOutcome, BatchService, Content, entryId(), isWithdrawn(), ReadBatch, readBatch() (+18 more)

### Community 133 - "cli-package.mjs"
Cohesion: 0.26
Nodes (13): backgroundWorks(), folder(), internal, offline(), online(), outAt, pack(), read() (+5 more)

### Community 134 - "mobile.ts"
Cohesion: 0.07
Nodes (24): actions(), args, ask(), Evidence, Journey, journeys, only, opened (+16 more)

### Community 135 - "gate/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, jsx, lib, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 136 - "package.json"
Cohesion: 0.13
Nodes (19): devDependencies, eslint@^10.17.0, prettier@^3.7.0, turbo@2.11.17, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, engines (+11 more)

### Community 138 - "DeviceLink"
Cohesion: 0.05
Nodes (30): DaemonApi, deliver(), idFrom(), outcomeOf(), refusals, sha256(), account(), DeviceLink (+22 more)

### Community 139 - "ingestion.integration.test.ts"
Cohesion: 0.23
Nodes (8): at(), bodies, Body, device(), event(), machine(), newRun(), statuses

### Community 140 - "app.ts"
Cohesion: 0.16
Nodes (15): AppOptions, createApp(), limits, NodeHandler, withAccessLog(), notFoundHandler(), nodeTrace(), REQUEST_ID_HEADER (+7 more)

### Community 141 - "Agents.tsx"
Cohesion: 0.09
Nodes (23): AccessFields(), Choice(), Grant, Group(), scopes, smallestGrant, Targets, toggled() (+15 more)

### Community 142 - "launch.test.tsx"
Cohesion: 0.11
Nodes (16): session, show(), TextArea(), agent(), levels, machine, models, now (+8 more)

### Community 143 - "deploy"
Cohesion: 0.06
Nodes (32): concurrency, cancel-in-progress, group, environment, if, name, runs-on, steps (+24 more)

### Community 144 - "grok.ts"
Cohesion: 0.11
Nodes (29): Adapter, blockPrompt(), createNormalizer(), kindOf(), localOnly, Meaning, named(), Payload (+21 more)

### Community 145 - "ref_vitest"
Cohesion: 0.05
Nodes (66): Body, createDaemonClient(), DaemonClient, exchange(), Options, answer(), inode(), serve() (+58 more)

### Community 147 - "intervention.service.ts"
Cohesion: 0.17
Nodes (7): CommandService, InterventionService, needsPerson(), storedKind(), toStoredRequest(), publish(), questionChange()

### Community 148 - "InterventionBook"
Cohesion: 0.15
Nodes (4): InterventionBook, add(), approve, shell

### Community 149 - "screens.test.tsx"
Cohesion: 0.12
Nodes (18): newKey(), at(), event(), Fake, fakeApi(), fakeStream(), metrics, question() (+10 more)

### Community 151 - "transcript.model.ts"
Cohesion: 0.11
Nodes (19): listDevicesByOwner(), listStartableDevices(), activeConnection, assigned(), ownerOf(), readableDevice(), Reader, startableDevice() (+11 more)

### Community 152 - "ref_matka_logger"
Cohesion: 0.16
Nodes (6): configSchema, WorkerConfig, parsed, CommandRelay, startWorker(), env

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
Nodes (50): ApiError, ApiFailure, createApi(), call(), readBounded(), retryAfter(), openBrowser(), activationPage() (+42 more)

### Community 160 - "prompts.ts"
Cohesion: 0.09
Nodes (29): Command, answersTo(), decide, Decision, generationOf(), isTooLong(), kinds, Line (+21 more)

### Community 162 - "routes/index.ts"
Cohesion: 0.17
Nodes (26): AuthRuntime, createAuthController(), PollRequest, createDeviceController(), healthController, createIngestionController(), createInterventionController(), Input (+18 more)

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
Nodes (73): names, soon, compact, setup(), setup(), Client, Harness, permission (+65 more)

### Community 170 - "src/launches.ts"
Cohesion: 0.19
Nodes (9): readSetting(), Setting, effortChoices(), effortHelp(), launchPromptProblem(), modelHelp(), modelSource(), exactly() (+1 more)

### Community 171 - "worker-containers.ts"
Cohesion: 0.09
Nodes (23): listenToOthers(), ask(), run(), page(), process(), raw(), Server, settings (+15 more)

### Community 174 - "device-auth-request.model.ts"
Cohesion: 0.06
Nodes (28): acceptPoll(), DeviceAuthRequestRow, insertAuthRequest(), seconds(), insertIntervention(), listUndelivered(), lockDelivery(), abandonLaunches() (+20 more)

### Community 176 - "dashboard.test.tsx"
Cohesion: 0.13
Nodes (15): Activity(), ActivityView(), Events(), outcomes, Place(), Questions(), what(), View (+7 more)

### Community 177 - "web.ts"
Cohesion: 0.05
Nodes (32): playwright-core, api, at, earlier, harness, main, offer, projectId (+24 more)

### Community 178 - "families/protocol.ts"
Cohesion: 0.09
Nodes (20): agent, answered, anyAgent, command, fixtures, formats, frames, hook (+12 more)

### Community 179 - "Receiver"
Cohesion: 0.39
Nodes (3): Gap, Receiver, runCapture()

### Community 180 - "TerminalSanitizer"
Cohesion: 0.14
Nodes (11): HIDDEN, isRandom(), redact(), rules, secretSpans(), Span, VALUE, Mark (+3 more)

### Community 181 - "daemon.ts"
Cohesion: 0.04
Nodes (81): Options, Renewal, Config, configSchema, Credentials, credentialsSchema, origin, Store (+73 more)

### Community 182 - "sharing.test.ts"
Cohesion: 0.20
Nodes (9): categories, SUBAGENT_DETAILS, toBody(), toRunEvent(), withoutSubagentDetails(), done, opened, uuid() (+1 more)

### Community 183 - "batch-ingress.ts"
Cohesion: 0.17
Nodes (10): About, accepted(), BatchIngress, BatchStore, Budget, head(), ingressDefaults, later() (+2 more)

### Community 184 - "LogDelivery"
Cohesion: 0.17
Nodes (6): DELAYED_AFTER, DeliveryOptions, Wait, isAlive(), LogOptions, TerminalLogs

### Community 185 - "v1/subagents.ts"
Cohesion: 0.13
Nodes (14): SessionAgent, subagentKindSchema, MAX_SUBAGENT_EVENTS, MAX_SUBAGENTS, Subagent, SubagentCoverage, subagentCoverageSchema, SubagentList (+6 more)

### Community 186 - "Stack"
Cohesion: 0.13
Nodes (19): Api, clerkSite(), Site, chromiumPath(), clerk(), createPerson(), deletePerson(), fillIn() (+11 more)

### Community 187 - "scripts"
Cohesion: 0.33
Nodes (6): scripts, build, lint, lint:fix, test, typecheck

### Community 188 - "message.service.ts"
Cohesion: 0.25
Nodes (5): digest(), isOpen(), MessageService, toView(), sessionChange()

### Community 189 - "src/intervention.ts"
Cohesion: 0.18
Nodes (17): askSchema, clean(), createDescriber(), decision(), DescribeOptions, describePermission(), describeQuestion(), field() (+9 more)

### Community 190 - "ref_node_fs"
Cohesion: 0.03
Nodes (75): CodexOptions, events, Transport, Behavior, file, [lab = "", label = ""], payload, installed() (+67 more)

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
Cohesion: 0.20
Nodes (4): LogDelivery, StoredBatch, deliver(), open()

### Community 200 - "with"
Cohesion: 0.25
Nodes (8): with, distribution, fetch-depth, java-version, node-version, persist-credentials, ref, registry-url

### Community 201 - "Question.tsx"
Cohesion: 0.15
Nodes (18): useTimeLeft(), Inbox(), QuestionRow, summary(), Answer(), ControlProps, Controls(), Intervention() (+10 more)

### Community 202 - "bootstrap.ts"
Cohesion: 0.06
Nodes (37): createAuthRuntime(), attachShutdown(), defaultDeps, listen(), ServerRuntimeDeps, startServer(), ClerkConfig, connect() (+29 more)

### Community 203 - "expo-router"
Cohesion: 0.20
Nodes (11): ActivityRoute(), OutputRoute(), QuestionRoute(), SessionRoute(), ActivityScreen(), Entry(), NotFound(), Line (+3 more)

### Community 204 - "Live.tsx"
Cohesion: 0.11
Nodes (22): device, enter(), press(), renderLive(), request, session, setup(), Device() (+14 more)

### Community 205 - "ref_node_os"
Cohesion: 0.06
Nodes (32): Arrival, Machine, Order, Report, limits, limits, out, problems (+24 more)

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
Cohesion: 0.14
Nodes (29): useAnswered(), useResource(), final, Follow(), OpenQuestions(), Messages(), Answers(), answerText() (+21 more)

### Community 211 - "subagents.test.ts"
Cohesion: 0.32
Nodes (3): of(), parents(), states()

### Community 212 - "ingestion-cli.integration.test.ts"
Cohesion: 0.25
Nodes (8): directStore(), Agent, daemon(), fixtures, hook(), listen(), pair(), start()

### Community 214 - "launch.service.ts"
Cohesion: 0.09
Nodes (14): scopeOf(), isFinal(), LaunchDelivery, LaunchService, rank, refuse(), SILENCE, stateOf() (+6 more)

### Community 215 - "release.yml"
Cohesion: 0.25
Nodes (7): concurrency, cancel-in-progress, group, env, EXPO_NO_TELEMETRY, jobs, name

### Community 216 - "adapters.test.ts"
Cohesion: 0.24
Nodes (8): renaming(), eventOf(), fixture(), fixtures, guests, hosts, normalize(), Payload

### Community 217 - "scripts"
Cohesion: 0.20
Nodes (10): scripts, android, build, compat, dev, ios, lint, lint:fix (+2 more)

### Community 218 - "Button"
Cohesion: 0.22
Nodes (13): Menu(), Button(), buttonVariants, DialogFooter(), Sheet(), SheetContent(), SheetHeader(), SheetOverlay() (+5 more)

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
Nodes (9): environment, if, name, permissions, runs-on, timeout-minutes, android, permissions (+1 more)

### Community 223 - "env"
Cohesion: 0.17
Nodes (12): CI, COMMIT, EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY, EXPO_PUBLIC_MATKA_API_URL, GH_REPO, GH_TOKEN, KEYSTORE, KS_PASS (+4 more)

### Community 224 - "healthcheck"
Cohesion: 0.54
Nodes (8): interval, retries, start_period, test, timeout, healthcheck, healthcheck, healthcheck

### Community 225 - "cli"
Cohesion: 0.25
Nodes (8): environment, if, name, permissions, runs-on, timeout-minutes, cli, id-token

### Community 226 - "Frame.tsx"
Cohesion: 0.16
Nodes (11): root, DocsLayout(), DocsNav(), Links(), NavGroup, Health(), Brand(), columns (+3 more)

### Community 233 - "Copy.tsx"
Cohesion: 0.22
Nodes (15): choose(), Commands(), Copy(), listeners, Look, Prompt(), read(), split() (+7 more)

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

### Community 238 - "dependencies"
Cohesion: 0.13
Nodes (15): dependencies, hono@^4, @hono/node-server@^1.19.0, @matka/core@workspace:*, @matka/db@workspace:*, @matka/logger@workspace:*, @matka/mcp@workspace:*, morgan@^1.12.1 (+7 more)

### Community 239 - "ClaudeHost"
Cohesion: 0.24
Nodes (5): ClaudeHost, hookToml(), command(), last(), openClaude()

### Community 240 - "Coordinator"
Cohesion: 0.23
Nodes (5): Coordinator, strip(), connect(), standInSite(), AgentName

### Community 241 - "Login.tsx"
Cohesion: 0.31
Nodes (9): AuthLink(), DialogLink(), KnownAccount(), KnownStart(), look, Props, SessionsLink(), SignedOutActions() (+1 more)

### Community 243 - "clerk.test.ts"
Cohesion: 0.28
Nodes (8): encode(), instance, now(), other, settings, token(), verifier, withApp

### Community 244 - "ref_node_process"
Cohesion: 0.28
Nodes (4): rootEnv, packageDir, rootEnv, rootEnv

### Community 245 - "ActivateDevice.tsx"
Cohesion: 0.33
Nodes (8): Activation(), attempt(), decide(), lookup(), restart(), Step, unavailable, Panel()

### Community 247 - "steps"
Cohesion: 0.39
Nodes (8): steps, steps, id, if, name, run, uses, working-directory

### Community 248 - "scripts"
Cohesion: 0.29
Nodes (7): scripts, build, dev, lint, lint:fix, test, typecheck

### Community 249 - "workflow_run"
Cohesion: 0.33
Nodes (6): on, workflow_dispatch, workflow_run, branches, types, workflows

## Knowledge Gaps
- **49 isolated node(s):** `../../tsconfig.base.json`, `../../tsconfig.base.json`, `matka`, `../../tsconfig.base.json`, `expo/tsconfig.base` (+44 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 2693 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **37 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `drizzle-orm` connect `server/package.json` to `models/index.ts`, `mcp-connection.model.ts`, `device-auth-request.model.ts`, `intervention.model.ts`, `db/package.json`, `transcript.model.ts`, `db/src/index.ts`?**
  _High betweenness centrality (0.025) - this node is a cross-community bridge._
- **What connects `../../tsconfig.base.json`, `../../tsconfig.base.json`, `matka` to the rest of the system?**
  _49 weakly-connected nodes found - possible missing edges._
- **Should `server/package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.06167527251864601 - nodes in this community are weakly interconnected._
- **Why does `typescript-eslint` connect `eslint.config.js` to `package.json`?**
  _High betweenness centrality (0.024) - this node is a cross-community bridge._
- **Should `commands/registry.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07287093942054433 - nodes in this community are weakly interconnected._
- **Why does `hono` connect `routes/index.ts` to `ref_matka_core`, `app.ts`, `dependencies`, `server/package.json`, `mcp.routes.ts`?**
  _High betweenness centrality (0.024) - this node is a cross-community bridge._
- **Should `src/tools.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.050505050505050504 - nodes in this community are weakly interconnected._