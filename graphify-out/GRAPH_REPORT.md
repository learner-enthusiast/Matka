# Graph Report - Matka  (2026-12-23)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 628 nodes · 779 edges · 56 communities (47 shown, 9 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 2 edges (avg confidence: 0.85)
- Token cost: 48,452 input · 815 output

## Graph Freshness
- Built from commit: `0d28e36d`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Server Package Dependencies
- Package Build TypeScript Configs
- Root Workspace Tooling
- CI Checks Workflow
- Design Tokens and NativeWind Tests
- Mobile Package Dev Dependencies
- Health Checks and Welcome Pages
- Desktop Package Dev Dependencies
- Welcome Package Manifest
- tRPC Package Manifest
- Mobile Runtime Dependencies
- Web Package Dev Dependencies
- Web TypeScript Config
- Docker Compose Postgres
- Expo App Configuration
- Services Package Manifest
- Base TypeScript Config
- Mobile App Entry
- CLI Package and Entry
- Design Tokens Package Manifest
- Mobile Package Scripts
- Logger Package Manifest
- Web Runtime Dependencies
- Desktop Package Scripts
- Web Layout and Error Pages
- Desktop Runtime Dependencies
- Desktop TypeScript Config
- Dev and Build Scripts A
- CLI Build TypeScript Config
- Metro and NativeWind Setup
- Mobile TypeScript Config
- Dev and Build Scripts B
- CLI TypeScript Config
- Library Package Scripts A
- Library Package Scripts B
- Welcome TypeScript Config
- Node Package Dev Dependencies
- Server TypeScript Config
- Design Tokens TypeScript Config
- Logger TypeScript Config
- Library Scripts Without Tests
- Services TypeScript Config
- tRPC TypeScript Config
- Shared TypeScript Config Inheritance
- Testing Library DOM Dependency
- React DOM Type Definitions
- Mobile Jest Configuration
- pnpm Workspace Configuration
- NativeWind Type Declarations
- Matka Project Root

## God Nodes (most connected - your core abstractions)
1. `typescript` - 22 edges
2. `scripts` - 15 edges
3. `@types/node` - 14 edges
4. `compilerOptions` - 12 edges
5. `compilerOptions` - 11 edges
6. `../../tsconfig.base.json` - 11 edges
7. `scripts` - 10 edges
8. `expo` - 9 edges
9. `scripts` - 9 edges
10. `with` - 9 edges

## Surprising Connections (you probably didn't know these)
- `@types/node@^24` --declares--> `@types/node`  [EXTRACTED]
  apps/server/package.json → package.json
- `typescript@~5.9.3` --declares--> `typescript`  [EXTRACTED]
  apps/server/package.json → package.json
- `typescript@~5.9.3` --declares--> `typescript`  [EXTRACTED]
  apps/web/package.json → package.json
- `@types/node@^24` --declares--> `@types/node`  [EXTRACTED]
  apps/cli/package.json → package.json
- `@types/node@^24` --declares--> `@types/node`  [EXTRACTED]
  packages/design-tokens/package.json → package.json

## Import Cycles
- None detected.

## Communities (56 total, 9 thin omitted)

### Community 0 - "Server Package Dependencies"
Cohesion: 0.06
Nodes (34): dependencies, hono@^4, @hono/node-server@^1.19.0, @matka/logger@workspace:*, @matka/trpc@workspace:*, zod@^4, devDependencies, @types/node@^24 (+26 more)

### Community 1 - "Package Build TypeScript Configs"
Cohesion: 0.05
Nodes (37): compilerOptions, declaration, outDir, rootDir, extends, include, ./tsconfig.json, compilerOptions (+29 more)

### Community 2 - "Root Workspace Tooling"
Cohesion: 0.06
Nodes (34): devDependencies, eslint@^10.17.0, prettier@^3.7.0, turbo@2.11.17, @types/node@^24, typescript@~5.9.3, typescript-eslint@^8.50.0, vitest@^4.0.0 (+26 more)

### Community 3 - "CI Checks Workflow"
Cohesion: 0.06
Nodes (36): name, runs-on, steps, timeout-minutes, env, EXPO_NO_TELEMETRY, NEXT_TELEMETRY_DISABLED, jobs (+28 more)

### Community 4 - "Design Tokens and NativeWind Tests"
Cohesion: 0.07
Nodes (13): css, {
  cssToReactNativeRuntime,
}, { execFileSync }, { StyleSheet, cssInterop }, { Text, View }, colors, motion, nativeTheme (+5 more)

### Community 5 - "Mobile Package Dev Dependencies"
Cohesion: 0.12
Nodes (22): devDependencies, @babel/core@^7.28.0, babel-preset-expo@~58.0.32, jest@^30, jest-expo@~58.0.18, @react-native/jest-preset@0.88.2, react-test-renderer@19.3.0, @testing-library/react-native@^13.3.0 (+14 more)

### Community 6 - "Health Checks and Welcome Pages"
Cohesion: 0.12
Nodes (6): root, client, Health(), Page(), Event, log()

### Community 7 - "Desktop Package Dev Dependencies"
Cohesion: 0.13
Nodes (19): devDependencies, jsdom@^27, tailwindcss@^4.1.0, @tailwindcss/vite@^4.1.0, @tauri-apps/cli@^2, typescript@~5.9.3, vite@^8, vitest@^4.0.0 (+11 more)

### Community 8 - "Welcome Package Manifest"
Cohesion: 0.11
Nodes (20): @types/react@^19.3.0, @types/react@~19.3.0, @types/react@^19.3.0, @types/react, devDependencies, react@19.3.1, @types/react@^19.3.0, typescript@~5.9.3 (+12 more)

### Community 9 - "tRPC Package Manifest"
Cohesion: 0.11
Nodes (20): @matka/services@workspace:*, @trpc/server@^11, @matka/services, @trpc/server, dependencies, @matka/services@workspace:*, @trpc/client@^11, @trpc/server@^11 (+12 more)

### Community 10 - "Mobile Runtime Dependencies"
Cohesion: 0.11
Nodes (18): dependencies, @expo/dom-webview@~58.0.2, expo-splash-screen@~58.0.16, expo-system-ui@~58.0.7, @matka/design-tokens@workspace:*, react@19.3.0, react-native@0.88.2, react-native-css-interop@0.2.7 (+10 more)

### Community 11 - "Web Package Dev Dependencies"
Cohesion: 0.15
Nodes (16): @testing-library/react@^16, devDependencies, jsdom@^27, postcss@^8.5.0, @tailwindcss/postcss@^4.1.0, @testing-library/react@^16, typescript@~5.9.3, vitest@^4.0.0 (+8 more)

### Community 12 - "Web TypeScript Config"
Cohesion: 0.13
Nodes (14): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+6 more)

### Community 13 - "Docker Compose Postgres"
Cohesion: 0.13
Nodes (14): POSTGRES_DB, POSTGRES_PASSWORD, POSTGRES_USER, interval, retries, test, timeout, environment (+6 more)

### Community 14 - "Expo App Configuration"
Cohesion: 0.15
Nodes (12): backgroundColor, barStyle, barStyle, expo, androidNavigationBar, androidStatusBar, backgroundColor, name (+4 more)

### Community 15 - "Services Package Manifest"
Cohesion: 0.19
Nodes (12): @types/node, typescript, devDependencies, @types/node@^24, typescript@~5.9.3, exports, name, private (+4 more)

### Community 16 - "Base TypeScript Config"
Cohesion: 0.15
Nodes (12): compilerOptions, exactOptionalPropertyTypes, module, noFallthroughCasesInSwitch, noImplicitOverride, noImplicitReturns, noUncheckedIndexedAccess, resolveJsonModule (+4 more)

### Community 17 - "Mobile App Entry"
Cohesion: 0.24
Nodes (6): App(), Welcome(), react-native-safe-area-context@~5.11.1, { nativeTheme }, react-native, react-native-safe-area-context

### Community 18 - "CLI Package and Entry"
Cohesion: 0.20
Nodes (8): bin, matka, name, private, type, version, result, run()

### Community 19 - "Design Tokens Package Manifest"
Cohesion: 0.20
Nodes (10): devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports, ./theme.css, vitest, name (+2 more)

### Community 20 - "Mobile Package Scripts"
Cohesion: 0.20
Nodes (10): scripts, android, build, compat, dev, ios, lint, lint:fix (+2 more)

### Community 21 - "Logger Package Manifest"
Cohesion: 0.22
Nodes (9): devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, exports, vitest, name, private (+1 more)

### Community 22 - "Web Runtime Dependencies"
Cohesion: 0.22
Nodes (9): @matka/welcome@workspace:*, dependencies, @matka/design-tokens@workspace:*, @matka/welcome@workspace:*, next@16.5.3, react@19.3.1, @matka/welcome, react (+1 more)

### Community 23 - "Desktop Package Scripts"
Cohesion: 0.22
Nodes (9): scripts, build, compile, dev, frontend, lint, lint:fix, test (+1 more)

### Community 24 - "Web Layout and Error Pages"
Cohesion: 0.28
Nodes (4): ErrorPage(), GlobalError(), metadata, viewport

### Community 25 - "Desktop Runtime Dependencies"
Cohesion: 0.25
Nodes (8): dependencies, @matka/design-tokens@workspace:*, react@19.3.1, react-dom@19.3.1, react, react-dom@19.3.0, react-dom@19.3.1, react-dom

### Community 26 - "Desktop TypeScript Config"
Cohesion: 0.25
Nodes (7): compilerOptions, jsx, module, moduleResolution, types, extends, include

### Community 27 - "Dev and Build Scripts A"
Cohesion: 0.29
Nodes (7): scripts, build, dev, lint, lint:fix, test, typecheck

### Community 28 - "CLI Build TypeScript Config"
Cohesion: 0.29
Nodes (6): compilerOptions, outDir, rewriteRelativeImportExtensions, rootDir, extends, include

### Community 29 - "Metro and NativeWind Setup"
Cohesion: 0.29
Nodes (6): { getDefaultConfig }, { withNativeWind }, expo@58.1.5, nativewind@^4.2.1, expo, nativewind

### Community 30 - "Mobile TypeScript Config"
Cohesion: 0.29
Nodes (6): compilerOptions, jsx, module, moduleResolution, types, include

### Community 31 - "Dev and Build Scripts B"
Cohesion: 0.29
Nodes (7): scripts, build, dev, lint, lint:fix, test, typecheck

### Community 32 - "CLI TypeScript Config"
Cohesion: 0.33
Nodes (5): compilerOptions, allowImportingTsExtensions, noEmit, extends, include

### Community 33 - "Library Package Scripts A"
Cohesion: 0.33
Nodes (6): scripts, build, lint, lint:fix, test, typecheck

### Community 34 - "Library Package Scripts B"
Cohesion: 0.33
Nodes (6): scripts, build, lint, lint:fix, test, typecheck

### Community 35 - "Welcome TypeScript Config"
Cohesion: 0.33
Nodes (5): compilerOptions, jsx, rewriteRelativeImportExtensions, extends, include

### Community 36 - "Node Package Dev Dependencies"
Cohesion: 0.40
Nodes (5): devDependencies, @types/node@^24, typescript@~5.9.3, vitest@^4.0.0, vitest

### Community 37 - "Server TypeScript Config"
Cohesion: 0.40
Nodes (4): compilerOptions, rewriteRelativeImportExtensions, extends, include

### Community 38 - "Design Tokens TypeScript Config"
Cohesion: 0.40
Nodes (4): compilerOptions, rewriteRelativeImportExtensions, extends, include

### Community 39 - "Logger TypeScript Config"
Cohesion: 0.40
Nodes (4): compilerOptions, rewriteRelativeImportExtensions, extends, include

### Community 40 - "Library Scripts Without Tests"
Cohesion: 0.40
Nodes (5): scripts, build, lint, lint:fix, typecheck

### Community 41 - "Services TypeScript Config"
Cohesion: 0.40
Nodes (4): compilerOptions, rewriteRelativeImportExtensions, extends, include

### Community 42 - "tRPC TypeScript Config"
Cohesion: 0.40
Nodes (4): compilerOptions, rewriteRelativeImportExtensions, extends, include

### Community 43 - "Shared TypeScript Config Inheritance"
Cohesion: 0.67
Nodes (3): ../../tsconfig.base.json, extends, expo/tsconfig.base

### Community 44 - "Testing Library DOM Dependency"
Cohesion: 0.67
Nodes (3): @testing-library/dom@^10, @testing-library/dom@^10, @testing-library/dom

### Community 45 - "React DOM Type Definitions"
Cohesion: 0.67
Nodes (3): @types/react-dom@^19, @types/react-dom@^19, @types/react-dom

### Community 46 - "Mobile Jest Configuration"
Cohesion: 0.67
Nodes (3): jest, preset, setupFilesAfterEnv

## Knowledge Gaps
- **2 isolated node(s):** `expo/tsconfig.base`, `matka`
  These have ≤1 connection - possible missing edges. (Counts symbols only; 311 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **9 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `typescript` connect `Services Package Manifest` to `Server Package Dependencies`, `Root Workspace Tooling`, `Node Package Dev Dependencies`, `Mobile Package Dev Dependencies`, `Desktop Package Dev Dependencies`, `Welcome Package Manifest`, `tRPC Package Manifest`, `Web Package Dev Dependencies`, `CLI Package and Entry`, `Design Tokens Package Manifest`, `Logger Package Manifest`?**
  _High betweenness centrality (0.257) - this node is a cross-community bridge._
- **What connects `expo/tsconfig.base`, `matka` to the rest of the system?**
  _2 weakly-connected nodes found - possible missing edges._
- **Should `Server Package Dependencies` be split into smaller, more focused modules?**
  _Cohesion score 0.05782312925170068 - nodes in this community are weakly interconnected._
- **Why does `@types/node` connect `Services Package Manifest` to `Server Package Dependencies`, `Root Workspace Tooling`, `Node Package Dev Dependencies`, `tRPC Package Manifest`, `CLI Package and Entry`, `Design Tokens Package Manifest`, `Logger Package Manifest`?**
  _High betweenness centrality (0.051) - this node is a cross-community bridge._
- **Should `Package Build TypeScript Configs` be split into smaller, more focused modules?**
  _Cohesion score 0.046511627906976744 - nodes in this community are weakly interconnected._
- **Why does `react-native` connect `Mobile App Entry` to `Mobile Runtime Dependencies`, `Design Tokens and NativeWind Tests`, `Mobile Package Dev Dependencies`?**
  _High betweenness centrality (0.036) - this node is a cross-community bridge._
- **Should `Root Workspace Tooling` be split into smaller, more focused modules?**
  _Cohesion score 0.06156156156156156 - nodes in this community are weakly interconnected._