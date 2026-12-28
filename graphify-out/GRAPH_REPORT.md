# Graph Report - Matka  (2026-12-28)

## Corpus Check
- 646 files · ~535,914 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 13 file(s) not represented in the graph (top: (none) 6, .example 3, .css 3)

## Summary
- 5805 nodes · 14202 edges · 206 communities (186 shown, 20 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 603 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `03ea5ade`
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
- ref_matka_services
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
- batch.service.ts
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
- families/index.ts
- tracking/index.ts
- lab/dashboard.ts
- agent-probe/tsconfig.build.json
- Timeline
- agent-probe/tsconfig.json
- setup.ts
- v1/local.ts
- commands/sessions.ts
- v1/link.ts
- ref_node_events
- gate/src/main.ts
- adapters/package.json
- words.ts
- [id]/Session.tsx
- ref_node_os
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
- sensitivity.ts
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
- handler
- AccountPage.tsx
- v1/batch.ts
- expo-router
- fleet.ts
- Intervention.tsx
- coordinator.ts
- Health.tsx
- real.ts
- SessionRegistry
- Matka
- launch.ts
- ingestion.service.ts
- cli-package.mjs
- mobile.ts
- gate/tsconfig.json
- package.json
- layout.tsx
- DeviceLink
- ingestion.integration.test.ts
- families/api.ts
- ref_matka_protocol
- ref_matka_client
- namespace.ts
- grok.ts
- runtime.test.ts
- ConnectionPrincipal
- intervention.service.ts
- InterventionBook
- screens.test.tsx
- Phone
- daemon.ts
- ingestion-cli.integration.test.ts
- src/agents.ts
- src/reader.ts
- tracking.test.ts
- Signals
- eslint.config.js
- live.test.ts
- auth/service.ts
- BatchLink
- reader.test.ts
- client/tsconfig.build.json
- mcp/tsconfig.build.json
- antigravity.ts
- client/tsconfig.json
- ref_zod
- mcp/tsconfig.json
- ref_matka_protocol
- words.test.ts
- worker-containers.ts
- env.d.ts
- jest.setup.cjs
- (tabs)/_layout.tsx
- transcript.model.ts
- activity/page.tsx
- batch
- Receiver
- TerminalSanitizer
- v1/live.ts
- sharing.test.ts
- LogDelivery
- device.model.ts
- Stack
- scripts
- src/intervention.ts
- worker/tsconfig.build.json
- queue/tsconfig.build.json
- worker/tsconfig.json
- queue/tsconfig.json
- commands/logs.ts
- commands/resume.ts
- logs/store.ts
- clerk.test.ts
- sessions/Sessions.tsx
- load-queue.ts
- ref_node_process
- lab/world.ts
- capabilities.ts
- FakeSocket
- load-mcp.ts
- mcp.service.ts
- adapters.test.ts

## God Nodes (most connected - your core abstractions)
1. `Bench` - 99 edges
2. `until()` - 70 edges
3. `LogStore` - 68 edges
4. `same()` - 62 edges
5. `StorageError` - 58 edges
6. `check()` - 57 edges
7. `buildHarness()` - 57 edges
8. `sleep()` - 52 edges
9. `Outbox` - 48 edges
10. `RemoteAnswers` - 47 edges

## Surprising Connections (you probably didn't know these)
- `submit()` --indirect_call--> `entry()`  [INFERRED]
  apps/cli/src/ui/use-command-activity.ts → packages/client/test/agents.test.ts
- `run()` --indirect_call--> `direct()`  [INFERRED]
  apps/cli/test/sessions.test.tsx → scripts/agent-probe/lab/launch.ts
- `selectSummaries()` --indirect_call--> `waiting()`  [INFERRED]
  packages/db/src/models/session.model.ts → scripts/gate/lab/real.ts
- `bundle()` --indirect_call--> `entry()`  [INFERRED]
  scripts/gate/src/families/web.ts → packages/client/test/agents.test.ts
- `deadlineScenario()` --calls--> `LogStore`  [EXTRACTED]
  scripts/gate/src/families/extension/output.ts → apps/cli/src/logs/store.ts

## Import Cycles
- None detected.

## Communities (206 total, 20 thin omitted)

### Community 0 - "server/package.json"
Cohesion: 0.07
Nodes (59): approvalAudit, pendingInputs, deviceCredentials, devices, agentEnum, answerChannelEnum, approvalAuditActionEnum, auditActorTypeEnum (+51 more)

### Community 1 - "commands/registry.ts"
Cohesion: 0.06
Nodes (55): Pairing, availableCommands(), Choice, Command, commands, Context, execute(), findCommand() (+47 more)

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
Nodes (86): css, {
  cssToReactNativeRuntime,
}, { execFileSync }, { StyleSheet }, { getDefaultConfig }, { withNativeWind }, dependencies, expo@58.1.5 (+78 more)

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
Cohesion: 0.05
Nodes (53): dependencies, @clerk/backend@^3.41.0, hono@^4, @hono/node-server@^1.19.0, @matka/core@workspace:*, @matka/db@workspace:*, @matka/logger@workspace:*, @matka/mcp@workspace:* (+45 more)

### Community 17 - "redaction.ts"
Cohesion: 0.07
Nodes (36): dependencies, winston@^3.19.0, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports, @types/node (+28 more)

### Community 18 - "manager.ts"
Cohesion: 0.07
Nodes (55): DaemonError, args, start(), runManaged(), attachTo(), builtEntry(), Detached, ensureDetached() (+47 more)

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
Cohesion: 0.10
Nodes (25): react-native-safe-area-context@~5.11.1, @testing-library/react-native@^14.1.1, Notice(), RootLayout(), Screens(), codeWords, Outcome, SignInScreen() (+17 more)

### Community 26 - "v1/mcp.ts"
Cohesion: 0.04
Nodes (51): AGENTS_PATH, connectionInputSchema, connectionListSchema, ConnectionView, connectionViewSchema, CreateConnectionInput, createConnectionInputSchema, cursor (+43 more)

### Community 27 - "prompts.ts"
Cohesion: 0.09
Nodes (28): Command, answersTo(), decide, Decision, generationOf(), isTooLong(), kinds, Line (+20 more)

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
Cohesion: 0.13
Nodes (56): activatedSessions(), Bench, activateOneOfTwo(), asyncRewakeIdle(), asyncRewakeRacesUserInput(), asyncRewakeTimeout(), Claude, collected (+48 more)

### Community 32 - "ClaudeHost"
Cohesion: 0.12
Nodes (10): JsonProcess, ClaudeHost, hookToml(), ask(), command(), meet(), Newcomer, newcomers (+2 more)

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

### Community 42 - "ref_matka_services"
Cohesion: 0.05
Nodes (85): AppOptions, createApp(), AuthRuntime, authSchema(), base, clerkIssuer(), decodePepper(), integer() (+77 more)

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
Nodes (47): isAlive(), socketListener(), until(), activateOneOfTwo(), asyncStopHookDoesNotWake(), block, Client, field() (+39 more)

### Community 62 - "db/src/index.ts"
Cohesion: 0.06
Nodes (38): dependencies, drizzle-orm@^0.44.0, pg@^8.16.0, connectDatabase(), ConnectDatabaseConfig, DatabaseHandle, DatabaseLogEvent, DatabaseLogger (+30 more)

### Community 63 - "batch.service.ts"
Cohesion: 0.11
Nodes (13): batchDigest(), BatchOutcome, BatchService, Content, entryId(), isWithdrawn(), ReadBatch, readBatch() (+5 more)

### Community 64 - "Question.tsx"
Cohesion: 0.12
Nodes (47): SessionRoute(), useAccount(), useScreenResource(), useTimeLeft(), Device(), Devices(), Inbox(), QuestionRow (+39 more)

### Community 65 - "device.model.ts"
Cohesion: 0.07
Nodes (24): acceptPoll(), DeviceAuthRequestRow, insertAuthRequest(), activeCredential(), findActiveCredential(), findCredential(), insertCredential(), isCredentialActive() (+16 more)

### Community 66 - "core/package.json"
Cohesion: 0.11
Nodes (21): dependencies, @matka/protocol@workspace:*, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports, ./tracking (+13 more)

### Community 67 - "payloads.ts"
Cohesion: 0.04
Nodes (67): agentHistory, files(), { findHistory, profileOf }, Kept, Of, { parseResume }, places, runRecords() (+59 more)

### Community 68 - "v1/intervention.ts"
Cohesion: 0.05
Nodes (37): AgentQuestion, agentQuestionSchema, CancelReason, cancelReasonSchema, DeviceFrame, deviceFrameSchema, INTERVENTION_VERSION, InterventionDecision (+29 more)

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
Nodes (36): @clerk/expo@^4.18.11, AccountLayout(), unstable_settings, AccountRoute(), stackStyle, Account, AccountContext, AccountProvider() (+28 more)

### Community 73 - "v1/dashboard.ts"
Cohesion: 0.05
Nodes (41): ACTIVITY_PATH, ActivityEntry, activityEntrySchema, ActivityInput, activityInputSchema, activityPageSchema, AuditEntry, auditEntrySchema (+33 more)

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
Cohesion: 0.05
Nodes (40): About, accepted(), BatchIngress, BatchStore, Budget, head(), ingressDefaults, later() (+32 more)

### Community 80 - "families/index.ts"
Cohesion: 0.03
Nodes (84): playwright-core, failing, failures, family, [name, seedText, countText, file], passed, [seed, count], started (+76 more)

### Community 81 - "tracking/index.ts"
Cohesion: 0.19
Nodes (11): Entry, Verdict, Change, keyOf(), limits, Options, Run, RunEnd (+3 more)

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
Nodes (88): backupLine(), doctor(), runDaemon(), setup(), SetupOptions, uninstall(), defaultDirectory(), argvFor() (+80 more)

### Community 87 - "v1/local.ts"
Cohesion: 0.03
Nodes (59): Activity, activitySchema, AgentKind, agentKindSchema, agentProcessSchema, agentSessionIdSchema, AgentStatus, change (+51 more)

### Community 88 - "commands/sessions.ts"
Cohesion: 0.08
Nodes (53): block(), failures, messages(), pairingChanged(), Result, canAnswer(), connections, remote() (+45 more)

### Community 89 - "v1/link.ts"
Cohesion: 0.05
Nodes (37): MAX_OPEN_PROMPTS, registerRequestSchema, registerResponseSchema, actorSchema, Command, COMMAND_DISPATCH_CHANNEL, COMMAND_OUTBOX_CHANNEL, CommandNotice (+29 more)

### Community 90 - "ref_node_events"
Cohesion: 0.04
Nodes (69): createAuthRuntime(), attachShutdown(), defaultDeps, listen(), ServerRuntimeDeps, startServer(), ClerkConfig, connect() (+61 more)

### Community 91 - "gate/src/main.ts"
Cohesion: 0.07
Nodes (29): agentFamilies, families, mcpFamilies, fingerprint(), Batch, batchSize, build, children (+21 more)

### Community 92 - "adapters/package.json"
Cohesion: 0.11
Nodes (22): dependencies, @matka/protocol@workspace:*, zod@^4, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports (+14 more)

### Community 93 - "words.ts"
Cohesion: 0.07
Nodes (23): agentNames, auditWords, choose(), chosen(), decisionNotes, endWords, eventWords(), formats (+15 more)

### Community 94 - "[id]/Session.tsx"
Cohesion: 0.23
Nodes (17): useAnswered(), useResource(), final, Follow(), OpenQuestions(), Messages(), Answers(), answerText() (+9 more)

### Community 95 - "ref_node_os"
Cohesion: 0.04
Nodes (40): testAuthority(), api, bridge, frames, installed, kinds, Observed, probe (+32 more)

### Community 96 - "Outbox"
Cohesion: 0.06
Nodes (22): withdrawAll(), BlockReason, blockReasonSchema, Conversation, Job, Memory, memoryName(), memorySchema (+14 more)

### Community 97 - "ingestion.ts"
Cohesion: 0.05
Nodes (35): ContinueRunRequest, continueRunRequestSchema, ContinueRunResponse, continueRunResponseSchema, EndRunRequest, endRunRequestSchema, EndRunResponse, endRunResponseSchema (+27 more)

### Community 98 - "adapter.ts"
Cohesion: 0.15
Nodes (18): Capabilities, common, Dialect, foreignFields, foreignVariables, hasMarkOfOther(), HookFile, HookRegistration (+10 more)

### Community 99 - "mcp-connection.service.ts"
Cohesion: 0.08
Nodes (21): ADR-0001, RFC-8252, AuthService, Assignment, atProvider(), knownScopes(), McpConnectionService, McpOptions (+13 more)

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

### Community 105 - "same"
Cohesion: 0.06
Nodes (69): connectSocket(), device(), ask(), run(), until(), linkSocket(), setup(), open() (+61 more)

### Community 106 - "queue/src/index.ts"
Cohesion: 0.13
Nodes (16): CommandProducer, commandQueueNames, CommandQueueOptions, CommandWorkerOptions, CommandWorkers, refusalOf(), submissionId(), SubmissionState (+8 more)

### Community 107 - "sensitivity.ts"
Cohesion: 0.19
Nodes (11): docker(), startPostgres(), startRedis(), chosen, Defect, defects, only, results (+3 more)

### Community 108 - "client/package.json"
Cohesion: 0.09
Nodes (26): dependencies, @matka/protocol@workspace:*, @matka/trpc@workspace:*, @xterm/headless@6.0.0, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0 (+18 more)

### Community 109 - "RemoteAnswers"
Cohesion: 0.05
Nodes (26): connectionOf(), isOffer(), RemoteAnswers, CodexThreads, codexThreads(), connected(), controlSocket(), idle() (+18 more)

### Community 110 - "queue/package.json"
Cohesion: 0.13
Nodes (19): dependencies, bullmq@6.9.2, ioredis@6.2.0, @matka/protocol@workspace:*, zod@^4, devDependencies, @types/node@^24, typescript@~5.9.3 (+11 more)

### Community 111 - "client/src/terminal.ts"
Cohesion: 0.09
Nodes (13): gapWords, hex(), indexed(), Item, Output, OutputLine, OutputStream, palette (+5 more)

### Community 112 - "intervention.model.ts"
Cohesion: 0.05
Nodes (38): before(), Page, Position, position, AuditRow, cancellation, details, fate (+30 more)

### Community 113 - "until"
Cohesion: 0.11
Nodes (42): HookRecord, sleep(), claudeSettlesIn(), codexSettlesIn(), askingInSilence, collected, copyOf(), enter() (+34 more)

### Community 114 - "agents/setup.ts"
Cohesion: 0.16
Nodes (13): agentSetup, { applyPlan, planSetup, planUninstall }, everything(), files, grouped(), Json, Of, programs (+5 more)

### Community 115 - "lab/mcp.ts"
Cohesion: 0.07
Nodes (28): idle(), agents, args, ask(), audit(), bridges, Connected, Evidence (+20 more)

### Community 116 - "LogStore"
Cohesion: 0.13
Nodes (4): bodyLength(), LogStore, missing(), transaction()

### Community 117 - "PendingBytes"
Cohesion: 0.18
Nodes (5): PendingBytes, BatchProducer, BatchWorkers, NotYet, queue()

### Community 118 - "session.service.ts"
Cohesion: 0.15
Nodes (15): payloadSchema, SessionService, toBody(), toSummary(), toTimeline(), decode(), decodePosition(), decodeSequence() (+7 more)

### Community 119 - "v1/terminal.ts"
Cohesion: 0.07
Nodes (25): afterRecord(), count, encoder, LogSettings, logSettingsSchema, MAX_LOG_TEXT, MAX_TERMINAL_RECORDS, MAX_TERMINAL_TEXT (+17 more)

### Community 120 - "handler"
Cohesion: 0.07
Nodes (24): ActivityFeed, agentProcess(), childrenOf(), lookUp(), Row, shellsOf(), handler(), describe() (+16 more)

### Community 121 - "AccountPage.tsx"
Cohesion: 0.11
Nodes (35): AccountPage(), CenteredPage(), NotConfigured(), pages, Agents(), AgentsPage(), metadata, ActivateDevice() (+27 more)

### Community 122 - "v1/batch.ts"
Cohesion: 0.07
Nodes (29): Batch, BATCH_VERSION, BatchKind, batchKindSchema, BatchRejection, batchRejectionSchema, BatchReply, batchReplySchema (+21 more)

### Community 123 - "expo-router"
Cohesion: 0.20
Nodes (11): ActivityRoute(), OutputRoute(), QuestionRoute(), ActivityScreen(), Entry(), NotFound(), Line, OutputScreen() (+3 more)

### Community 124 - "fleet.ts"
Cohesion: 0.06
Nodes (40): expected(), add(), Agent, answer(), began, CLAUDES, clock(), closing (+32 more)

### Community 125 - "Intervention.tsx"
Cohesion: 0.14
Nodes (20): ControlProps, Controls(), Intervention(), Message(), Permission(), Question(), Questions(), TextArea() (+12 more)

### Community 126 - "coordinator.ts"
Cohesion: 0.16
Nodes (9): Answer, Call, Coordinator, Json, Setup, strip(), connect(), standInSite() (+1 more)

### Community 127 - "Health.tsx"
Cohesion: 0.12
Nodes (7): root, connection(), message, query(), setup(), Health(), Page()

### Community 128 - "real.ts"
Cohesion: 0.09
Nodes (39): api, approving(), began, bridges, check(), [, claims = ""], complete(), content() (+31 more)

### Community 129 - "SessionRegistry"
Cohesion: 0.19
Nodes (3): iso(), SessionRegistry, TrackingError

### Community 130 - "Matka"
Cohesion: 0.33
Nodes (6): matkaTracksOnlyA(), slowCloudSharesOnlyA(), cloudJourney(), matkaSetupNeedsReview(), matkaTracksOnlyA(), Matka

### Community 131 - "launch.ts"
Cohesion: 0.10
Nodes (18): binary, Command, direct(), events, failed, file, guests, hosts (+10 more)

### Community 132 - "ingestion.service.ts"
Cohesion: 0.10
Nodes (20): Closed, conflict(), IngestionService, isSame(), NewRow, projected, Refusal, Refused (+12 more)

### Community 133 - "cli-package.mjs"
Cohesion: 0.29
Nodes (12): backgroundWorks(), folder(), internal, offline(), online(), pack(), read(), readable() (+4 more)

### Community 134 - "mobile.ts"
Cohesion: 0.06
Nodes (37): Api, Site, Someone, actions(), args, ask(), Evidence, Journey (+29 more)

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
Cohesion: 0.11
Nodes (10): deliver(), idFrom(), sha256(), DeviceLink, isOlderServer(), reasonOf(), retryAfter(), becomes() (+2 more)

### Community 139 - "ingestion.integration.test.ts"
Cohesion: 0.23
Nodes (8): at(), bodies, Body, device(), event(), machine(), newRun(), statuses

### Community 140 - "families/api.ts"
Cohesion: 0.14
Nodes (12): access, Actor, actors, api, decide, ingest, listing, machine (+4 more)

### Community 141 - "ref_matka_protocol"
Cohesion: 0.11
Nodes (29): ActivityView(), Events(), outcomes, Place(), Questions(), what(), AccessFields(), Choice() (+21 more)

### Community 142 - "ref_matka_client"
Cohesion: 0.14
Nodes (16): device, enter(), press(), renderLive(), request, session, Activation(), attempt() (+8 more)

### Community 143 - "namespace.ts"
Cohesion: 0.25
Nodes (8): installed(), out, root, findAgent(), namespace(), node, Options, repo

### Community 144 - "grok.ts"
Cohesion: 0.16
Nodes (22): Adapter, blockPrompt(), createNormalizer(), localOnly, Meaning, Payload, projectLabel(), promptMeaning() (+14 more)

### Community 145 - "runtime.test.ts"
Cohesion: 0.05
Nodes (56): Body, ClientFailure, createDaemonClient(), exchange(), Options, answer(), serve(), receive() (+48 more)

### Community 147 - "intervention.service.ts"
Cohesion: 0.12
Nodes (18): CommandService, Submitted, decisionOf(), Delivery, InterventionService, metadataSchema, needsPerson(), reasonOf() (+10 more)

### Community 148 - "InterventionBook"
Cohesion: 0.15
Nodes (4): InterventionBook, add(), approve, shell

### Community 149 - "screens.test.tsx"
Cohesion: 0.19
Nodes (13): at(), event(), Fake, fakeApi(), fakeStream(), metrics, question(), session() (+5 more)

### Community 151 - "daemon.ts"
Cohesion: 0.04
Nodes (87): Api, ApiError, createApi(), call(), readBounded(), retryAfter(), Options, Renewal (+79 more)

### Community 152 - "ingestion-cli.integration.test.ts"
Cohesion: 0.25
Nodes (8): directStore(), Agent, daemon(), fixtures, hook(), listen(), pair(), start()

### Community 153 - "src/agents.ts"
Cohesion: 0.19
Nodes (10): actions, agentActionText(), clientNames, connectionStates, isChange(), messageStates, outcomes, SetupStep (+2 more)

### Community 154 - "src/reader.ts"
Cohesion: 0.25
Nodes (14): Advice, Api, deadline(), isLimited(), isOutage(), isSignedOut(), isUnreached(), page (+6 more)

### Community 155 - "tracking.test.ts"
Cohesion: 0.12
Nodes (9): end, observation(), prompt, resumed, send(), started, stop, tool (+1 more)

### Community 157 - "eslint.config.js"
Cohesion: 0.33
Nodes (4): database, transport, typescript-eslint@^8.50.0, typescript-eslint

### Community 158 - "live.test.ts"
Cohesion: 0.13
Nodes (12): listen(), getTicket(), run(), LiveConnection, LiveOptions, LiveState, pause(), Ticket (+4 more)

### Community 159 - "auth/service.ts"
Cohesion: 0.09
Nodes (37): ApiFailure, openBrowser(), activationPage(), AuthDeps, AuthService, cancelled(), createAuthService(), finish() (+29 more)

### Community 160 - "BatchLink"
Cohesion: 0.16
Nodes (8): BatchLink, DELAYED_AFTER, deliveryDefaults, DeliveryOptions, Wait, isAlive(), LogOptions, TestLink

### Community 162 - "reader.test.ts"
Cohesion: 0.25
Nodes (8): seen(), nothingRead, Reader, Reading, load, session, start(), unsubscribe

### Community 163 - "client/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 164 - "mcp/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 165 - "antigravity.ts"
Cohesion: 0.25
Nodes (6): renaming(), antigravity, callSchema, common, stateSchema, translate()

### Community 166 - "client/tsconfig.json"
Cohesion: 0.29
Nodes (6): compilerOptions, lib, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 167 - "ref_zod"
Cohesion: 0.33
Nodes (3): configSchema, WorkerConfig, env

### Community 168 - "mcp/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 169 - "ref_matka_protocol"
Cohesion: 0.04
Nodes (81): names, soon, approve, asking(), connect(), { LogStore }, { Runs }, { startWorker } (+73 more)

### Community 170 - "words.test.ts"
Cohesion: 0.25
Nodes (4): Page, ago(), messageProblem(), relative()

### Community 171 - "worker-containers.ts"
Cohesion: 0.18
Nodes (15): close, connected(), container(), deliver(), docker(), during(), exec, Machine (+7 more)

### Community 174 - "(tabs)/_layout.tsx"
Cohesion: 0.60
Nodes (4): label(), labels, TabsLayout(), sortQuestions()

### Community 176 - "transcript.model.ts"
Cohesion: 0.14
Nodes (13): ownerOf(), expireTerminalText(), getLogSettings(), insertTerminalEntry(), isTerminal, listTerminalEntries(), removeTerminalText(), removeText() (+5 more)

### Community 177 - "activity/page.tsx"
Cohesion: 0.43
Nodes (5): Activity(), ActivityPage(), metadata, readView(), View

### Community 178 - "batch"
Cohesion: 0.50
Nodes (4): batch(), lane(), save(), seedOf()

### Community 180 - "TerminalSanitizer"
Cohesion: 0.16
Nodes (7): HIDDEN, secretSpans(), Span, Mark, TerminalSanitizer, clean(), sample

### Community 181 - "v1/live.ts"
Cohesion: 0.12
Nodes (13): signalSchema, LIVE_PROTOCOL, liveCloseCodes, LiveMessage, liveMessageSchema, LiveRequest, liveRequestSchema, MAX_LIVE_BYTES (+5 more)

### Community 182 - "sharing.test.ts"
Cohesion: 0.28
Nodes (7): categories, toBody(), toRunEvent(), done, opened, uuid(), world()

### Community 184 - "LogDelivery"
Cohesion: 0.20
Nodes (4): LogDelivery, StoredBatch, deliver(), open()

### Community 185 - "device.model.ts"
Cohesion: 0.14
Nodes (16): DeviceRow, findOwnedMachineId(), listDevicesByOwner(), lockDeviceForIngestion(), lockOwnedDevice(), markDeviceRevoked(), markDeviceSeen(), owned() (+8 more)

### Community 186 - "Stack"
Cohesion: 0.20
Nodes (6): clerkSite(), assertBuilt(), assertFree(), docker(), freePort(), Stack

### Community 187 - "scripts"
Cohesion: 0.33
Nodes (6): scripts, build, lint, lint:fix, test, typecheck

### Community 189 - "src/intervention.ts"
Cohesion: 0.12
Nodes (25): adapters, askSchema, clean(), createDescriber(), decision(), DescribeOptions, describePermission(), describeQuestion() (+17 more)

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
Nodes (26): amount(), captureId(), captureLine(), confirm(), environmentOf(), findCapture(), keep(), logLine() (+18 more)

### Community 200 - "commands/resume.ts"
Cohesion: 0.06
Nodes (59): agents, agentWords, captureNotice, announce(), Conversation, firstPrompt(), parseResume(), pause() (+51 more)

### Community 201 - "logs/store.ts"
Cohesion: 0.13
Nodes (13): batchRow, Body, Capture, captureRow, digestOf(), logLimits, LogLimits, logsPath() (+5 more)

### Community 202 - "clerk.test.ts"
Cohesion: 0.28
Nodes (8): encode(), instance, now(), other, settings, token(), verifier, withApp

### Community 204 - "sessions/Sessions.tsx"
Cohesion: 0.14
Nodes (14): ask, machine, noMessages, now, setup(), shell, summary, Code() (+6 more)

### Community 205 - "load-queue.ts"
Cohesion: 0.09
Nodes (15): Arrival, Machine, Order, Report, limits, out, admin, { Redis } (+7 more)

### Community 206 - "ref_node_process"
Cohesion: 0.14
Nodes (9): rootEnv, packageDir, rootEnv, rootEnv, android, env, mobile, repo (+1 more)

### Community 207 - "lab/world.ts"
Cohesion: 0.05
Nodes (54): Behavior, Experiment, firstPayloads(), Json, labRoot, REAL, runLab(), sanitize() (+46 more)

### Community 208 - "capabilities.ts"
Cohesion: 0.20
Nodes (8): capabilities, CapabilityRecord, evidence, known, note, recordSchema, { agents }, root

### Community 210 - "load-mcp.ts"
Cohesion: 0.22
Nodes (6): limits, out, problems, report, seconds, times

### Community 214 - "mcp.service.ts"
Cohesion: 0.22
Nodes (5): scopeOf(), Page, Services, WRITES_PER_MINUTE, RateLimiter

### Community 216 - "adapters.test.ts"
Cohesion: 0.28
Nodes (7): eventOf(), fixture(), fixtures, guests, hosts, normalize(), Payload

## Knowledge Gaps
- **43 isolated node(s):** `./tsconfig.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `./tsconfig.json`, `./tsconfig.json` (+38 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 2282 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **20 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `RemoteAnswers` connect `RemoteAnswers` to `Outbox`, `daemon.ts`?**
  _High betweenness centrality (0.029) - this node is a cross-community bridge._
- **What connects `./tsconfig.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json` to the rest of the system?**
  _43 weakly-connected nodes found - possible missing edges._
- **Should `server/package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.06846846846846846 - nodes in this community are weakly interconnected._
- **Why does `drizzle-orm` connect `server/package.json` to `device.model.ts`, `mcp-connection.model.ts`, `intervention.model.ts`, `transcript.model.ts`, `db/package.json`, `device.model.ts`, `db/src/index.ts`?**
  _High betweenness centrality (0.027) - this node is a cross-community bridge._
- **Should `commands/registry.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.060694579681921455 - nodes in this community are weakly interconnected._
- **Why does `expo-router` connect `expo-router` to `Question.tsx`, `mobile/package.json`, `lib/account.tsx`, `(tabs)/_layout.tsx`, `screens.test.tsx`, `ref_react`?**
  _High betweenness centrality (0.026) - this node is a cross-community bridge._
- **Should `src/tools.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.050505050505050504 - nodes in this community are weakly interconnected._