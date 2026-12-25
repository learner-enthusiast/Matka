# Graph Report - Matka  (2026-12-25)

## Corpus Check
- 117 files · ~52,656 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 8 file(s) not represented in the graph (top: (none) 3, .css 3, .graphify-bak 1)

## Summary
- 916 nodes · 1281 edges · 61 communities (52 shown, 9 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 5 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `5d74c19a`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- server/package.json
- server/tsconfig.build.json
- Root Workspace Tooling
- CI Checks Workflow
- Design Tokens and NativeWind Tests
- Mobile Package Dev Dependencies
- connection.ts
- compilerOptions
- Welcome Package Manifest
- tRPC Package Manifest
- Mobile Runtime Dependencies
- web/package.json
- Web TypeScript Config
- Docker Compose Postgres
- Expo App Configuration
- Services Package Manifest
- Base TypeScript Config
- Mobile App Entry
- cli/package.json
- Design Tokens Package Manifest
- Mobile Package Scripts
- db/package.json
- db/package.json
- compilerOptions
- Web Layout and Error Pages
- bootstrap.ts
- Desktop TypeScript Config
- app.ts
- CLI Build TypeScript Config
- Metro and NativeWind Setup
- Mobile TypeScript Config
- layout.tsx
- CLI TypeScript Config
- db/tsconfig.build.json
- design-tokens/tsconfig.build.json
- Welcome TypeScript Config
- logger/tsconfig.build.json
- Server TypeScript Config
- Design Tokens TypeScript Config
- cli/tsconfig.json
- services/tsconfig.build.json
- Services TypeScript Config
- tRPC TypeScript Config
- trpc/tsconfig.build.json
- welcome/tsconfig.build.json
- devDependencies
- Mobile Jest Configuration
- pnpm Workspace Configuration
- Tauri Build Script
- db/tsconfig.build.json
- NativeWind Type Declarations
- db/tsconfig.json
- Health Service
- Matka Project Root
- matka

## God Nodes (most connected - your core abstractions)
1. `scripts` - 21 edges
2. `App()` - 16 edges
3. `drizzle-orm` - 14 edges
4. `compilerOptions` - 12 edges
5. `compilerOptions` - 11 edges
6. `scripts` - 10 edges
7. `with` - 9 edges
8. `Editor` - 9 edges
9. `scripts` - 9 edges
10. `expo` - 9 edges

## Surprising Connections (you probably didn't know these)
- `submit()` --calls--> `activityText()`  [EXTRACTED]
  apps/cli/src/ui/use-command-activity.ts → apps/cli/src/ui/panels.tsx
- `run()` --calls--> `localContext()`  [EXTRACTED]
  apps/cli/src/run.ts → apps/cli/src/commands/registry.ts
- `launch()` --calls--> `localContext()`  [EXTRACTED]
  apps/cli/src/ui/launch.tsx → apps/cli/src/commands/registry.ts
- `App()` --calls--> `machineStatus()`  [EXTRACTED]
  apps/cli/src/ui/App.tsx → apps/cli/src/commands/registry.ts
- `App()` --calls--> `availableCommands()`  [EXTRACTED]
  apps/cli/src/ui/App.tsx → apps/cli/src/commands/registry.ts

## Import Cycles
- None detected.

## Communities (61 total, 9 thin omitted)

### Community 0 - "server/package.json"
Cohesion: 0.07
Nodes (56): approvalAudit, pendingInputs, deviceAuthRequests, deviceCredentials, devices, agentEnum, answerChannelEnum, approvalAuditActionEnum (+48 more)

### Community 1 - "server/tsconfig.build.json"
Cohesion: 0.10
Nodes (32): availableCommands(), Command, commands, Context, execute(), findCommand(), localContext(), machineStatus() (+24 more)

### Community 2 - "Root Workspace Tooling"
Cohesion: 0.06
Nodes (29): dependencies, drizzle-orm@^0.44.0, pg@^8.16.0, connectDatabase(), ConnectDatabaseConfig, DatabaseHandle, DatabaseLogEvent, DatabaseLogger (+21 more)

### Community 3 - "CI Checks Workflow"
Cohesion: 0.06
Nodes (44): dependencies, @matka/design-tokens@workspace:*, @matka/welcome@workspace:*, react@19.3.1, react-dom@19.3.1, devDependencies, jsdom@^27, tailwindcss@^4.1.0 (+36 more)

### Community 4 - "Design Tokens and NativeWind Tests"
Cohesion: 0.05
Nodes (42): devDependencies, eslint@^10.17.0, prettier@^3.7.0, turbo@2.11.17, @types/node@^24, typescript@~5.9.3, typescript-eslint@^8.50.0, vitest@^4.0.0 (+34 more)

### Community 5 - "Mobile Package Dev Dependencies"
Cohesion: 0.06
Nodes (44): dependencies, @matka/design-tokens@workspace:*, @matka/trpc@workspace:*, @matka/welcome@workspace:*, next@16.5.3, react@19.3.1, react-dom@19.3.1, devDependencies (+36 more)

### Community 6 - "connection.ts"
Cohesion: 0.06
Nodes (36): name, runs-on, steps, timeout-minutes, env, EXPO_NO_TELEMETRY, NEXT_TELEMETRY_DISABLED, jobs (+28 more)

### Community 7 - "compilerOptions"
Cohesion: 0.12
Nodes (15): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+7 more)

### Community 8 - "Welcome Package Manifest"
Cohesion: 0.10
Nodes (27): devDependencies, @babel/core@^7.28.0, babel-preset-expo@~58.0.32, jest@^30, jest-expo@~58.0.18, react-dom@19.3.0, @react-native/jest-preset@0.88.2, react-test-renderer@19.3.0 (+19 more)

### Community 9 - "tRPC Package Manifest"
Cohesion: 0.10
Nodes (23): dependencies, @matka/services@workspace:*, @trpc/client@^11, @trpc/server@^11, devDependencies, @types/node@^24, typescript@~5.9.3, exports (+15 more)

### Community 10 - "Mobile Runtime Dependencies"
Cohesion: 0.15
Nodes (12): backgroundColor, barStyle, barStyle, expo, androidNavigationBar, androidStatusBar, backgroundColor, name (+4 more)

### Community 11 - "web/package.json"
Cohesion: 0.11
Nodes (8): colors, motion, nativeTheme, panelWidth, radii, typeSize, unit, projects

### Community 12 - "Web TypeScript Config"
Cohesion: 0.10
Nodes (19): POSTGRES_DB, POSTGRES_PASSWORD, POSTGRES_USER, interval, retries, start_period, test, timeout (+11 more)

### Community 13 - "Docker Compose Postgres"
Cohesion: 0.12
Nodes (18): devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports, ./theme.css, @types/node, typescript (+10 more)

### Community 14 - "Expo App Configuration"
Cohesion: 0.13
Nodes (18): devDependencies, react@19.3.1, @types/react@^19.3.0, typescript@~5.9.3, exports, react, @types/react, typescript (+10 more)

### Community 15 - "Services Package Manifest"
Cohesion: 0.08
Nodes (30): bin, matka, dependencies, ink@8.0.0, react@19.3.1, devDependencies, ink-testing-library@4.0.0, tsx@4.23.16 (+22 more)

### Community 16 - "Base TypeScript Config"
Cohesion: 0.16
Nodes (16): dependencies, hono@^4, @hono/node-server@^1.19.0, @matka/db@workspace:*, @matka/services@workspace:*, @matka/trpc@workspace:*, @trpc/server@^11, @matka/services (+8 more)

### Community 17 - "Mobile App Entry"
Cohesion: 0.13
Nodes (17): devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports, @types/node, typescript, vitest (+9 more)

### Community 18 - "cli/package.json"
Cohesion: 0.12
Nodes (16): dependencies, @expo/dom-webview@~58.0.2, expo-splash-screen@~58.0.16, expo-system-ui@~58.0.7, @matka/design-tokens@workspace:*, react@19.3.0, react-native@0.88.2, react-native-reanimated@4.7.1 (+8 more)

### Community 19 - "Design Tokens Package Manifest"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 20 - "Mobile Package Scripts"
Cohesion: 0.15
Nodes (14): devDependencies, @types/node@^24, typescript@~5.9.3, exports, @types/node, typescript, name, private (+6 more)

### Community 21 - "db/package.json"
Cohesion: 0.07
Nodes (28): rootEnv, packageDir, rootEnv, devDependencies, drizzle-kit@^0.31.0, @types/node@^24, @types/pg@^8.15.0, typescript@~5.9.3 (+20 more)

### Community 22 - "db/package.json"
Cohesion: 0.17
Nodes (4): root, client, Health(), Page()

### Community 23 - "compilerOptions"
Cohesion: 0.22
Nodes (8): compilerOptions, jsx, outDir, rewriteRelativeImportExtensions, rootDir, extends, include, ../../tsconfig.base.json

### Community 24 - "Web Layout and Error Pages"
Cohesion: 0.15
Nodes (12): compilerOptions, exactOptionalPropertyTypes, module, noFallthroughCasesInSwitch, noImplicitOverride, noImplicitReturns, noUncheckedIndexedAccess, resolveJsonModule (+4 more)

### Community 25 - "bootstrap.ts"
Cohesion: 0.23
Nodes (8): App(), Welcome(), react-native-safe-area-context@~5.11.1, @testing-library/react-native@^13.3.0, { nativeTheme }, react-native, react-native-safe-area-context, @testing-library/react-native

### Community 26 - "Desktop TypeScript Config"
Cohesion: 0.18
Nodes (11): @matka/logger@workspace:*, createApp(), attachShutdown(), defaultDeps, HttpServer, listen(), ServerRuntimeDeps, startServer() (+3 more)

### Community 27 - "app.ts"
Cohesion: 0.20
Nodes (10): scripts, android, build, compat, dev, ios, lint, lint:fix (+2 more)

### Community 28 - "CLI Build TypeScript Config"
Cohesion: 0.20
Nodes (9): compilerOptions, jsx, module, moduleResolution, types, extends, include, ../../tsconfig.base.json (+1 more)

### Community 29 - "Metro and NativeWind Setup"
Cohesion: 0.22
Nodes (8): compilerOptions, jsx, module, moduleResolution, types, extends, include, ../../tsconfig.base.json

### Community 30 - "Mobile TypeScript Config"
Cohesion: 0.22
Nodes (6): { getDefaultConfig }, { withNativeWind }, expo@58.1.5, nativewind@^4.2.1, expo, nativewind

### Community 31 - "layout.tsx"
Cohesion: 0.28
Nodes (4): ErrorPage(), GlobalError(), metadata, viewport

### Community 32 - "CLI TypeScript Config"
Cohesion: 0.25
Nodes (7): css, {
  cssToReactNativeRuntime,
}, { execFileSync }, { StyleSheet, cssInterop }, { Text, View }, react-native-css-interop@0.2.7, react-native-css-interop

### Community 33 - "db/tsconfig.build.json"
Cohesion: 0.29
Nodes (7): devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, @types/node, typescript, vitest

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

### Community 40 - "services/tsconfig.build.json"
Cohesion: 0.29
Nodes (7): scripts, build, dev, lint, lint:fix, test, typecheck

### Community 41 - "Services TypeScript Config"
Cohesion: 0.29
Nodes (6): compilerOptions, jsx, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 42 - "tRPC TypeScript Config"
Cohesion: 0.33
Nodes (5): zod@^4, postgresUrl, schema, ServerConfig, zod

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

### Community 47 - "pnpm Workspace Configuration"
Cohesion: 0.29
Nodes (3): AppRouter, router, t

### Community 48 - "Tauri Build Script"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

### Community 49 - "db/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json

### Community 50 - "NativeWind Type Declarations"
Cohesion: 0.67
Nodes (3): jest, preset, setupFilesAfterEnv

### Community 51 - "db/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, rewriteRelativeImportExtensions, extends, include, ../../tsconfig.base.json

## Knowledge Gaps
- **21 isolated node(s):** `../../tsconfig.base.json`, `../../tsconfig.base.json`, `matka`, `../../tsconfig.base.json`, `expo/tsconfig.base` (+16 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 402 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **9 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react-native` connect `bootstrap.ts` to `CLI TypeScript Config`, `Welcome Package Manifest`, `cli/package.json`?**
  _High betweenness centrality (0.034) - this node is a cross-community bridge._
- **What connects `../../tsconfig.base.json`, `../../tsconfig.base.json`, `matka` to the rest of the system?**
  _21 weakly-connected nodes found - possible missing edges._
- **Should `server/package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.07459505541346974 - nodes in this community are weakly interconnected._
- **Why does `@trpc/client` connect `tRPC Package Manifest` to `pnpm Workspace Configuration`?**
  _High betweenness centrality (0.025) - this node is a cross-community bridge._
- **Should `server/tsconfig.build.json` be split into smaller, more focused modules?**
  _Cohesion score 0.09879336349924585 - nodes in this community are weakly interconnected._
- **Why does `@matka/db` connect `Base TypeScript Config` to `Desktop TypeScript Config`, `Root Workspace Tooling`?**
  _High betweenness centrality (0.024) - this node is a cross-community bridge._
- **Should `Root Workspace Tooling` be split into smaller, more focused modules?**
  _Cohesion score 0.06289308176100629 - nodes in this community are weakly interconnected._