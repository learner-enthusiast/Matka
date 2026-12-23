# Matka contributor guide

Use Node 24 and the pinned pnpm. Install from the root with `pnpm install --frozen-lockfile`. Keep a single pnpm lock and retain the desktop Cargo.lock.

- Keep each app independent. Import workspace packages only via public exports. Keep Node modules and server dependencies out of web, mobile and desktop UI. Rust hosts local assets with no native permissions granted.
- Use strict ESM TypeScript. Validate external input and add focused success and failure tests. Keep tests offline with disposable data, ephemeral listeners and deterministic teardown. Leave real agent settings, credentials and services untouched.
- Run `pnpm check` before handoff. It verifies workspace participation, formatting, typed lint, types, tests and portable builds. Use `pnpm format` and `pnpm lint:fix` for explicit rewrites. Individual checks are `format:check`, `lint`, `typecheck`, `test` and `build`. Mobile uses Jest Expo. Other suites use Vitest.
- Run `pnpm check:desktop:native` for Rust formatting and locked Cargo checking. Run `pnpm --filter @matka/desktop compile` for an unsigned native build. Neither command proves a GUI launch. Keep generated targets, dist, Expo, Next and coverage files outside source checks.
- Record actual commands, evidence and gaps in docs/build-progress.md. Stop at the requested task.
- Keep every interface dark-only from launch. Use semantic Tailwind utilities from @matka/design-tokens and extend existing components first. Preserve keyboard focus, contrast, reduced motion, screen reader labels and scalable text. See [design system](docs/design-system.md).

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

When the user types `/graphify`, use the installed graphify skill or instructions before doing anything else.

Rules:
- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- Dirty graphify-out/ files are expected after hooks or incremental updates; dirty graph files are not a reason to skip graphify. Only skip graphify if the task is about stale or incorrect graph output, or the user explicitly says not to use it.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update . --code-only` to keep the graph current (AST-only, no API cost). Full `graphify .` also indexes markdown docs and needs an LLM API key.
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.
