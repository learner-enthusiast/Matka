# Matka contributor guide

Use Node 24 and the pinned pnpm. Install from the root with `pnpm install --frozen-lockfile`. Keep a single pnpm lock and retain the desktop Cargo.lock.

- Keep each app independent. Import workspace packages only via public exports. Keep Node modules and server dependencies out of web, mobile and desktop UI. Rust hosts local assets with no native permissions granted.
- Use strict ESM TypeScript. Validate external input and add focused success and failure tests. Keep tests offline with disposable data, ephemeral listeners and deterministic teardown. Leave real agent settings, credentials and services untouched.
- Run `pnpm check` before handoff. It verifies workspace participation, formatting, typed lint, types, tests and portable builds. Use `pnpm format` and `pnpm lint:fix` for explicit rewrites. Individual checks are `format:check`, `lint`, `typecheck`, `test` and `build`. Mobile uses Jest Expo. Other suites use Vitest.
- Run `pnpm check:desktop:native` for Rust formatting and locked Cargo checking. Run `pnpm --filter @matka/desktop compile` for an unsigned native build. Neither command proves a GUI launch. Keep generated targets, dist, Expo, Next and coverage files outside source checks.
- Record actual commands, evidence and gaps in docs/build-progress.md. Stop at the requested task.
- Keep every interface dark-only from launch. Use semantic Tailwind utilities from @matka/design-tokens and extend existing components first. Preserve keyboard focus, contrast, reduced motion, screen reader labels and scalable text. See [design system](docs/design-system.md).
