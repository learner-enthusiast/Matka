# Graph Report - Matka  (2026-12-28)

## Corpus Check
- 644 files · ~523,899 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 13 file(s) not represented in the graph (top: (none) 6, .example 3, .css 3)

## Summary
- 5760 nodes · 14099 edges · 214 communities (193 shown, 21 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 596 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `4ceaa90d`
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
- ref_matka_protocol
- tracking/index.ts
- lab/dashboard.ts
- agent-probe/tsconfig.build.json
- Timeline
- agent-probe/tsconfig.json
- setup.ts
- v1/local.ts
- commands/sessions.ts
- v1/link.ts
- ref_matka_core
- gate/src/main.ts
- adapters/package.json
- words.ts
- [id]/Session.tsx
- ref_node_os
- Outbox
- ingestion.ts
- adapters/src/index.ts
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
- same
- lab/mcp.ts
- LogStore
- PendingBytes
- session.service.ts
- v1/terminal.ts
- server/src/config.ts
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
- batch.service.ts
- cli-package.mjs
- mobile.ts
- gate/tsconfig.json
- package.json
- AccountPage.tsx
- DeviceLink
- ingestion.integration.test.ts
- link/connection.ts
- ref_matka_protocol
- ref_matka_client
- grok.ts
- runtime.test.ts
- ConnectionPrincipal
- intervention.service.ts
- InterventionBook
- screens.test.tsx
- Phone
- sync/sharing.ts
- mcp/protocol.ts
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
- bootstrap.ts
- client/tsconfig.json
- ref_matka_logger
- mcp/tsconfig.json
- harness.ts
- words.test.ts
- worker-containers.ts
- env.d.ts
- jest.setup.cjs
- outbox.ts
- transcript.model.ts
- routes/index.ts
- MessageService
- Receiver
- TerminalSanitizer
- v1/live.ts
- .apply
- Uploader
- LogDelivery
- device.model.ts
- mcp-site.ts
- scripts
- ref_matka_core
- src/intervention.ts
- agents/setup.ts
- World
- worker/tsconfig.build.json
- queue/tsconfig.build.json
- worker/tsconfig.json
- queue/tsconfig.json
- commands/logs.ts
- producer.ts
- Sharing
- commands/resume.ts
- logs/store.ts
- clerk.ts
- uploader.test.ts
- dashboard.test.tsx
- load.ts
- ref_node_process
- ref_node_fs
- capabilities.ts
- FakeSocket
- load-mcp.ts
- lab/hook.ts
- mcp.service.ts
- adapters.test.ts

## God Nodes (most connected - your core abstractions)
1. `Bench` - 99 edges
2. `until()` - 70 edges
3. `LogStore` - 68 edges
4. `same()` - 62 edges
5. `StorageError` - 58 edges
6. `buildHarness()` - 57 edges
7. `check()` - 57 edges
8. `sleep()` - 52 edges
9. `Outbox` - 48 edges
10. `RemoteAnswers` - 47 edges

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

## Communities (214 total, 21 thin omitted)

### Community 0 - "server/package.json"
Cohesion: 0.07
Nodes (59): approvalAudit, pendingInputs, deviceCredentials, devices, agentEnum, answerChannelEnum, approvalAuditActionEnum, auditActorTypeEnum (+51 more)

### Community 1 - "commands/registry.ts"
Cohesion: 0.06
Nodes (56): AuthService, Pairing, availableCommands(), Choice, Command, commands, Context, execute() (+48 more)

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
}, { execFileSync }, { StyleSheet }, { getDefaultConfig }, { withNativeWind }, dependencies, expo@58.1.5 (+68 more)

### Community 9 - "server.ts"
Cohesion: 0.05
Nodes (53): dependencies, @matka/core@workspace:*, @matka/protocol@workspace:*, @matka/services@workspace:*, @trpc/client@^11, @trpc/server@^11, devDependencies, @types/node@^24 (+45 more)

### Community 10 - "expo"
Cohesion: 0.11
Nodes (17): allowBackup, blockedPermissions, package, expo, android, backgroundColor, ios, name (+9 more)

### Community 11 - "families/index.ts"
Cohesion: 0.02
Nodes (92): Tmux, fast-check, failing, failures, family, [name, seedText, countText, file], passed, [seed, count] (+84 more)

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
Cohesion: 0.06
Nodes (72): Config, configSchema, credentialsSchema, origin, assertPrivate(), checkPrivateDirectory(), defaultDirectory(), ensurePrivateDirectory() (+64 more)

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
Cohesion: 0.13
Nodes (20): react-native-safe-area-context@~5.11.1, @testing-library/react-native@^14.1.1, codeWords, Outcome, SignInScreen(), advance(), attempt(), begin() (+12 more)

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
Nodes (25): started(), answers, answerTo(), cleaning, Cleaning, dangerous, deadline, Deadline (+17 more)

### Community 31 - "Bench"
Cohesion: 0.13
Nodes (56): activatedSessions(), Bench, activateOneOfTwo(), asyncRewakeIdle(), asyncRewakeRacesUserInput(), asyncRewakeTimeout(), Claude, collected (+48 more)

### Community 32 - "ClaudeHost"
Cohesion: 0.18
Nodes (5): JsonProcess, ClaudeHost, command(), last(), openClaude()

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
Cohesion: 0.19
Nodes (11): endedConnection(), listConnections(), BatchJob, jobId(), queueFor(), queuesOf(), rejectionOf(), rejectionText() (+3 more)

### Community 51 - "db/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 61 - "lab/codex.ts"
Cohesion: 0.11
Nodes (49): isAlive(), socketListener(), until(), activateOneOfTwo(), asyncStopHookDoesNotWake(), block, Client, field() (+41 more)

### Community 62 - "db/src/index.ts"
Cohesion: 0.07
Nodes (36): dependencies, drizzle-orm@^0.44.0, pg@^8.16.0, connectDatabase(), ConnectDatabaseConfig, DatabaseHandle, DatabaseLogEvent, DatabaseLogger (+28 more)

### Community 63 - "daemon.ts"
Cohesion: 0.05
Nodes (59): Api, ApiError, ApiFailure, createApi(), call(), readBounded(), retryAfter(), DaemonApi (+51 more)

### Community 64 - "Question.tsx"
Cohesion: 0.11
Nodes (53): sortQuestions(), useAccount(), useScreenResource(), useTimeLeft(), ActivityScreen(), Entry(), Device(), Devices() (+45 more)

### Community 65 - "device.model.ts"
Cohesion: 0.07
Nodes (24): acceptPoll(), DeviceAuthRequestRow, insertAuthRequest(), activeCredential(), findActiveCredential(), findCredential(), insertCredential(), isCredentialActive() (+16 more)

### Community 66 - "core/package.json"
Cohesion: 0.11
Nodes (21): dependencies, @matka/protocol@workspace:*, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports, ./tracking (+13 more)

### Community 67 - "payloads.ts"
Cohesion: 0.04
Nodes (61): agentHistory, files(), { findHistory, profileOf }, Kept, Of, { parseResume }, places, runRecords() (+53 more)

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
Cohesion: 0.08
Nodes (44): @clerk/expo@^4.18.11, AccountLayout(), unstable_settings, AccountRoute(), label(), labels, TabsLayout(), Notice() (+36 more)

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
Nodes (44): agent(), hooks(), main, quote(), report, root, [target, wait = "0"], commands (+36 more)

### Community 78 - "agent-probe/package.json"
Cohesion: 0.10
Nodes (24): dependencies, zod@^4, devDependencies, @types/node@^24, @types/ws@^8.18.2, typescript@~5.9.3, vitest@^4.0.0, ws@^8.23.4 (+16 more)

### Community 79 - "batches.integration.test.ts"
Cohesion: 0.08
Nodes (33): events(), { LogDelivery }, { LogStore, logAccount }, { Runs }, sharedRun(), soon, world(), WorldOptions (+25 more)

### Community 80 - "ref_matka_protocol"
Cohesion: 0.05
Nodes (48): names, soon, allScopes, Claims, connectAgent(), everything, fakeOAuth(), Harness (+40 more)

### Community 81 - "tracking/index.ts"
Cohesion: 0.16
Nodes (15): Entry, Verdict, Change, limits, Options, Run, RunEnd, RunListener (+7 more)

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
Nodes (80): backupLine(), doctor(), runDaemon(), setup(), SetupOptions, uninstall(), remoteLine(), compareVersions() (+72 more)

### Community 87 - "v1/local.ts"
Cohesion: 0.03
Nodes (57): Activity, activitySchema, AgentKind, agentKindSchema, agentProcessSchema, agentSessionIdSchema, AgentStatus, change (+49 more)

### Community 88 - "commands/sessions.ts"
Cohesion: 0.07
Nodes (70): captureNotice, block(), failures, messages(), pairingChanged(), Result, canAnswer(), connections (+62 more)

### Community 89 - "v1/link.ts"
Cohesion: 0.05
Nodes (38): decideInputSchema, MAX_OPEN_INTERVENTIONS, registerRequestSchema, remoteResponseSchema, actorSchema, Command, COMMAND_DISPATCH_CHANNEL, COMMAND_OUTBOX_CHANNEL (+30 more)

### Community 90 - "ref_matka_core"
Cohesion: 0.10
Nodes (28): line(), linkDefaults, LinkServices, messageLimit(), Peer, Speaker, speakLegacy(), speakLink() (+20 more)

### Community 91 - "gate/src/main.ts"
Cohesion: 0.06
Nodes (33): agentFamilies, extensionFamilies, mcpFamilies, fingerprint(), Batch, batch(), batchSize, build (+25 more)

### Community 92 - "adapters/package.json"
Cohesion: 0.11
Nodes (22): dependencies, @matka/protocol@workspace:*, zod@^4, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports (+14 more)

### Community 93 - "words.ts"
Cohesion: 0.07
Nodes (23): agentNames, auditWords, choose(), chosen(), decisionNotes, endWords, eventWords(), formats (+15 more)

### Community 94 - "[id]/Session.tsx"
Cohesion: 0.13
Nodes (27): Listener, Live, LiveContext, LiveStatus(), Resource, useLive(), words, Answers() (+19 more)

### Community 95 - "ref_node_os"
Cohesion: 0.08
Nodes (19): testAuthority(), api, bridge, frames, installed, kinds, Observed, probe (+11 more)

### Community 96 - "Outbox"
Cohesion: 0.14
Nodes (6): withdrawAll(), memoryName(), Outbox, parseMemory(), open(), outboxScenario()

### Community 97 - "ingestion.ts"
Cohesion: 0.05
Nodes (35): ContinueRunRequest, continueRunRequestSchema, ContinueRunResponse, continueRunResponseSchema, EndRunRequest, endRunRequestSchema, EndRunResponse, endRunResponseSchema (+27 more)

### Community 98 - "adapters/src/index.ts"
Cohesion: 0.13
Nodes (16): Capabilities, HookFile, HookRegistration, Launch, Outcome, antigravity, claudeCode, codex (+8 more)

### Community 99 - "mcp-connection.service.ts"
Cohesion: 0.09
Nodes (20): ADR-0001, RFC-8252, AuthService, Assignment, atProvider(), knownScopes(), McpConnectionService, McpOptions (+12 more)

### Community 100 - "design-tokens/src/index.ts"
Cohesion: 0.33
Nodes (7): colors, motion, nativeTheme, panelWidth, radii, typeSize, unit

### Community 101 - "mcp-connection.model.ts"
Cohesion: 0.14
Nodes (7): AssignmentRow, lockActiveConnection(), McpAuditDetails, owned(), OwnedConnection, revokeConnection(), updateConnection()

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
Nodes (47): setup(), askInput(), bash(), { createDaemonClient, DaemonError }, FakeThreads, fakeThreads(), fixtures, { handleHook } (+39 more)

### Community 106 - "queue/src/index.ts"
Cohesion: 0.14
Nodes (13): CommandProducer, commandQueueNames, CommandQueueOptions, CommandWorkerOptions, CommandWorkers, refusalOf(), submissionId(), SubmissionState (+5 more)

### Community 107 - "sensitivity.ts"
Cohesion: 0.18
Nodes (11): docker(), startPostgres(), startRedis(), chosen, Defect, defects, only, results (+3 more)

### Community 108 - "client/package.json"
Cohesion: 0.09
Nodes (26): dependencies, @matka/protocol@workspace:*, @matka/trpc@workspace:*, @xterm/headless@6.0.0, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0 (+18 more)

### Community 109 - "RemoteAnswers"
Cohesion: 0.05
Nodes (26): connectionOf(), isOffer(), RemoteAnswers, CodexThreads, codexThreads(), connected(), controlSocket(), idle() (+18 more)

### Community 110 - "queue/package.json"
Cohesion: 0.14
Nodes (18): dependencies, bullmq@6.9.2, @matka/protocol@workspace:*, zod@^4, devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0 (+10 more)

### Community 111 - "client/src/terminal.ts"
Cohesion: 0.09
Nodes (13): gapWords, hex(), indexed(), Item, Output, OutputLine, OutputStream, palette (+5 more)

### Community 112 - "intervention.model.ts"
Cohesion: 0.05
Nodes (41): before(), Page, Position, position, AuditRow, cancellation, details, fate (+33 more)

### Community 113 - "until"
Cohesion: 0.13
Nodes (36): firstPayloads(), sleep(), claudeSettlesIn(), codexSettlesIn(), collected, copyOf(), enter(), enterAt() (+28 more)

### Community 114 - "same"
Cohesion: 0.04
Nodes (75): asking(), Client, connectSocket(), device(), ask(), run(), Harness, permission (+67 more)

### Community 115 - "lab/mcp.ts"
Cohesion: 0.09
Nodes (21): agents, args, ask(), audit(), bridges, Connected, Evidence, handedOff() (+13 more)

### Community 116 - "LogStore"
Cohesion: 0.14
Nodes (3): digestOf(), LogStore, transaction()

### Community 117 - "PendingBytes"
Cohesion: 0.23
Nodes (4): PendingBytes, BatchProducer, BatchWorkers, queue()

### Community 118 - "session.service.ts"
Cohesion: 0.10
Nodes (19): readEntry(), payloadSchema, SessionService, toBody(), toSummary(), toTimeline(), OUTPUT_START, TerminalService (+11 more)

### Community 119 - "v1/terminal.ts"
Cohesion: 0.07
Nodes (25): afterRecord(), count, encoder, LogSettings, logSettingsSchema, MAX_LOG_TEXT, MAX_TERMINAL_RECORDS, MAX_TERMINAL_TEXT (+17 more)

### Community 120 - "server/src/config.ts"
Cohesion: 0.14
Nodes (15): authSchema(), base, clerkIssuer(), decodePepper(), integer(), LOCAL_WEB_ORIGINS, MCP_PATH, parseMcpUrl() (+7 more)

### Community 121 - "AccountPage.tsx"
Cohesion: 0.14
Nodes (22): AccountPage(), Agents(), AgentsPage(), metadata, ActivateDevice(), ActivatePage(), metadata, Device() (+14 more)

### Community 122 - "v1/batch.ts"
Cohesion: 0.07
Nodes (29): Batch, BATCH_VERSION, BatchKind, batchKindSchema, BatchRejection, batchRejectionSchema, BatchReply, batchReplySchema (+21 more)

### Community 123 - "expo-router"
Cohesion: 0.29
Nodes (6): ActivityRoute(), OutputRoute(), QuestionRoute(), SessionRoute(), NotFound(), expo-router

### Community 124 - "fleet.ts"
Cohesion: 0.07
Nodes (37): expected(), add(), Agent, answer(), began, CLAUDES, clock(), closing (+29 more)

### Community 125 - "Intervention.tsx"
Cohesion: 0.18
Nodes (16): ControlProps, Controls(), Intervention(), Message(), Permission(), Question(), Questions(), TextArea() (+8 more)

### Community 126 - "coordinator.ts"
Cohesion: 0.15
Nodes (10): Answer, Call, Coordinator, Json, Setup, strip(), connect(), standInSite() (+2 more)

### Community 127 - "Health.tsx"
Cohesion: 0.14
Nodes (6): root, listed, text, client, Health(), Page()

### Community 128 - "real.ts"
Cohesion: 0.09
Nodes (38): api, approving(), began, bridges, check(), [, claims = ""], complete(), content() (+30 more)

### Community 129 - "SessionRegistry"
Cohesion: 0.23
Nodes (3): iso(), SessionRegistry, TrackingError

### Community 130 - "Matka"
Cohesion: 0.25
Nodes (11): matkaTracksOnlyA(), slowCloudSharesOnlyA(), cloudJourney(), connectOutside(), installedHooks(), matkaSetupNeedsReview(), matkaTracksOnlyA(), slowKeptOutput() (+3 more)

### Community 131 - "launch.ts"
Cohesion: 0.08
Nodes (26): installed(), out, root, binary, Command, direct(), events, failed (+18 more)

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
Cohesion: 0.13
Nodes (19): devDependencies, eslint@^10.17.0, prettier@^3.7.0, turbo@2.11.17, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, engines (+11 more)

### Community 137 - "AccountPage.tsx"
Cohesion: 0.12
Nodes (21): CenteredPage(), NotConfigured(), pages, ErrorPage(), GlobalError(), metadata, theme, viewport (+13 more)

### Community 139 - "ingestion.integration.test.ts"
Cohesion: 0.23
Nodes (8): at(), bodies, Body, device(), event(), machine(), newRun(), statuses

### Community 140 - "link/connection.ts"
Cohesion: 0.08
Nodes (21): account(), isOlderServer(), linkDefaults, LinkListener, LinkTimings, Outgoing, priority, Reason (+13 more)

### Community 141 - "ref_matka_protocol"
Cohesion: 0.10
Nodes (25): AccessFields(), Choice(), Grant, Group(), scopes, smallestGrant, Targets, toggled() (+17 more)

### Community 142 - "ref_matka_client"
Cohesion: 0.15
Nodes (15): device, enter(), press(), renderLive(), request, session, setup(), Activation() (+7 more)

### Community 144 - "grok.ts"
Cohesion: 0.14
Nodes (30): Adapter, blockPrompt(), common, createNormalizer(), Dialect, foreignFields, foreignVariables, Ignored (+22 more)

### Community 145 - "runtime.test.ts"
Cohesion: 0.08
Nodes (37): Body, ClientFailure, createDaemonClient(), exchange(), Options, FrameDecoder, FrameTooLarge, daemon() (+29 more)

### Community 147 - "intervention.service.ts"
Cohesion: 0.22
Nodes (14): decisionOf(), Delivery, metadataSchema, needsPerson(), reasonOf(), requestOf(), scopeOf(), stateOf() (+6 more)

### Community 148 - "InterventionBook"
Cohesion: 0.15
Nodes (4): InterventionBook, add(), approve, shell

### Community 149 - "screens.test.tsx"
Cohesion: 0.19
Nodes (13): at(), event(), Fake, fakeApi(), fakeStream(), metrics, question(), session() (+5 more)

### Community 150 - "Phone"
Cohesion: 0.12
Nodes (5): fits(), Match, Node, Phone, Raw

### Community 151 - "sync/sharing.ts"
Cohesion: 0.15
Nodes (13): Options, Renewal, Credentials, accountKey(), Job, Runs, Shared, SharingOptions (+5 more)

### Community 152 - "mcp/protocol.ts"
Cohesion: 0.09
Nodes (19): allowed(), args, cursor, envelope, Field, fields, key, limit (+11 more)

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
Cohesion: 0.08
Nodes (36): openBrowser(), activationPage(), AuthDeps, cancelled(), createAuthService(), finish(), undo(), guarded() (+28 more)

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

### Community 165 - "bootstrap.ts"
Cohesion: 0.08
Nodes (32): AppOptions, createApp(), createAuthRuntime(), attachShutdown(), defaultDeps, listen(), ServerRuntimeDeps, startServer() (+24 more)

### Community 166 - "client/tsconfig.json"
Cohesion: 0.29
Nodes (6): compilerOptions, lib, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 167 - "ref_matka_logger"
Cohesion: 0.13
Nodes (8): Expiring, startSweeper(), configSchema, WorkerConfig, parsed, CommandRelay, startWorker(), env

### Community 168 - "mcp/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 169 - "harness.ts"
Cohesion: 0.04
Nodes (62): directStore(), listenToOthers(), world(), at(), buildHarness(), pair(), review(), start() (+54 more)

### Community 170 - "words.test.ts"
Cohesion: 0.25
Nodes (4): Page, ago(), messageProblem(), relative()

### Community 171 - "worker-containers.ts"
Cohesion: 0.18
Nodes (15): close, connected(), container(), deliver(), docker(), during(), exec, Machine (+7 more)

### Community 174 - "outbox.ts"
Cohesion: 0.14
Nodes (14): BlockReason, blockReasonSchema, Conversation, Memory, memorySchema, NewEvent, outboxLimits, outboxPath() (+6 more)

### Community 176 - "transcript.model.ts"
Cohesion: 0.15
Nodes (12): ownerOf(), expireTerminalText(), getLogSettings(), insertTerminalEntry(), isTerminal, removeTerminalText(), removeText(), source() (+4 more)

### Community 177 - "routes/index.ts"
Cohesion: 0.18
Nodes (19): createMcpController(), createTrpcController(), classify(), errorHandler(), frameworkCodes, logUnexpected(), responses, mcpAuth() (+11 more)

### Community 178 - "MessageService"
Cohesion: 0.25
Nodes (5): digest(), isOpen(), MessageService, toView(), sessionChange()

### Community 179 - "Receiver"
Cohesion: 0.39
Nodes (3): Gap, Receiver, runCapture()

### Community 180 - "TerminalSanitizer"
Cohesion: 0.16
Nodes (7): HIDDEN, secretSpans(), Span, Mark, TerminalSanitizer, clean(), sample

### Community 181 - "v1/live.ts"
Cohesion: 0.12
Nodes (13): signalSchema, LIVE_PROTOCOL, liveCloseCodes, LiveMessage, liveMessageSchema, LiveRequest, liveRequestSchema, MAX_LIVE_BYTES (+5 more)

### Community 182 - ".apply"
Cohesion: 0.25
Nodes (3): keyOf(), uuid(), world()

### Community 184 - "LogDelivery"
Cohesion: 0.20
Nodes (4): LogDelivery, StoredBatch, deliver(), open()

### Community 185 - "device.model.ts"
Cohesion: 0.15
Nodes (15): findOwnedMachineId(), listDevicesByOwner(), lockDeviceForIngestion(), lockOwnedDevice(), markDeviceRevoked(), markDeviceSeen(), owned(), OwnedDevice (+7 more)

### Community 186 - "mcp-site.ts"
Cohesion: 0.11
Nodes (22): playwright-core, Api, clerkSite(), Site, Someone, pair(), chromiumPath(), clerk() (+14 more)

### Community 187 - "scripts"
Cohesion: 0.33
Nodes (6): scripts, build, lint, lint:fix, test, typecheck

### Community 188 - "ref_matka_core"
Cohesion: 0.29
Nodes (10): healthController, createLiveController(), createStreamController(), streamLimits, humanAuth(), allowedOrigin(), browserCors(), liveRoutes() (+2 more)

### Community 189 - "src/intervention.ts"
Cohesion: 0.15
Nodes (21): askSchema, clean(), createDescriber(), decision(), DescribeOptions, describePermission(), describeQuestion(), field() (+13 more)

### Community 190 - "agents/setup.ts"
Cohesion: 0.16
Nodes (13): agentSetup, { applyPlan, planSetup, planUninstall }, everything(), files, grouped(), Json, Of, programs (+5 more)

### Community 191 - "World"
Cohesion: 0.19
Nodes (6): idle(), print(), pair(), session(), journey(), World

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
Cohesion: 0.15
Nodes (24): amount(), captureId(), captureLine(), confirm(), environmentOf(), findCapture(), keep(), logLine() (+16 more)

### Community 197 - "producer.ts"
Cohesion: 0.21
Nodes (11): ioredis@6.2.0, batchJobSchema, QueueKind, queueKinds, queueNames, Enqueued, JobState, QueueOptions (+3 more)

### Community 200 - "commands/resume.ts"
Cohesion: 0.07
Nodes (43): agents, agentWords, announce(), Conversation, firstPrompt(), parseResume(), pause(), refuse() (+35 more)

### Community 201 - "logs/store.ts"
Cohesion: 0.08
Nodes (22): BatchLink, DELAYED_AFTER, DeliveryOptions, Wait, isAlive(), LogOptions, batchRow, Body (+14 more)

### Community 202 - "clerk.ts"
Cohesion: 0.11
Nodes (17): ClerkConfig, connect(), createClerkOAuthVerifier(), createClerkVerifier(), AuthConfig, calls, config, valid (+9 more)

### Community 203 - "uploader.test.ts"
Cohesion: 0.21
Nodes (8): add(), agree(), event(), Overrides, Reply, scripted(), Seen, share()

### Community 204 - "dashboard.test.tsx"
Cohesion: 0.13
Nodes (18): Activity(), ActivityView(), Events(), outcomes, Place(), Questions(), what(), ActivityPage() (+10 more)

### Community 205 - "load.ts"
Cohesion: 0.20
Nodes (7): limits, out, report, root, seconds, times, percentiles()

### Community 206 - "ref_node_process"
Cohesion: 0.28
Nodes (4): rootEnv, packageDir, rootEnv, rootEnv

### Community 207 - "ref_node_fs"
Cohesion: 0.04
Nodes (61): Behavior, Experiment, HookRecord, Json, labRoot, REAL, runLab(), sanitize() (+53 more)

### Community 208 - "capabilities.ts"
Cohesion: 0.20
Nodes (8): capabilities, CapabilityRecord, evidence, known, note, recordSchema, { agents }, root

### Community 210 - "load-mcp.ts"
Cohesion: 0.22
Nodes (6): limits, out, problems, report, seconds, times

### Community 211 - "lab/hook.ts"
Cohesion: 0.33
Nodes (4): Behavior, file, [lab = "", label = ""], payload

### Community 214 - "mcp.service.ts"
Cohesion: 0.24
Nodes (4): Page, Services, WRITES_PER_MINUTE, RateLimiter

### Community 216 - "adapters.test.ts"
Cohesion: 0.22
Nodes (9): hasMarkOfOther(), isRunByOther(), eventOf(), fixture(), fixtures, guests, hosts, normalize() (+1 more)

## Knowledge Gaps
- **43 isolated node(s):** `../../tsconfig.base.json`, `../../tsconfig.base.json`, `matka`, `../../tsconfig.base.json`, `expo/tsconfig.base` (+38 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 2261 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **21 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `drizzle-orm` connect `server/package.json` to `device.model.ts`, `mcp-connection.model.ts`, `intervention.model.ts`, `transcript.model.ts`, `db/package.json`, `device.model.ts`, `db/src/index.ts`?**
  _High betweenness centrality (0.031) - this node is a cross-community bridge._
- **What connects `../../tsconfig.base.json`, `../../tsconfig.base.json`, `matka` to the rest of the system?**
  _43 weakly-connected nodes found - possible missing edges._
- **Should `server/package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.06846846846846846 - nodes in this community are weakly interconnected._
- **Why does `Outbox` connect `Outbox` to `Sharing`, `uploader.test.ts`, `families/index.ts`, `outbox.ts`, `sync/sharing.ts`, `commands/sessions.ts`?**
  _High betweenness centrality (0.030) - this node is a cross-community bridge._
- **Should `commands/registry.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06361570918532944 - nodes in this community are weakly interconnected._
- **Why does `typescript-eslint` connect `eslint.config.js` to `package.json`?**
  _High betweenness centrality (0.016) - this node is a cross-community bridge._
- **Should `src/tools.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.050505050505050504 - nodes in this community are weakly interconnected._