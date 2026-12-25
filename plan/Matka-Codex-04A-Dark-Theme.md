# Matka • Task 04A • Dark-only interface

Implement this task in the working Matka repository now. You are responsible for the changes, tests, screenshots where possible and a concise handoff. Stop before Task 05.

## Scope

Read applicable AGENTS.md files, plan/Matka-Codex-Plan.md and docs/build-progress.md if available. The foundation is already working. Inspect the workspace and current Git changes first. Locate the existing Next.js frontend, Tauri React desktop client and Expo React Native app. Preserve work in progress and the existing toolchain. Do not rerun the scaffolding tasks. If an expected client is missing, report it and continue with the existing clients.

Make all three clients dark from first paint onward. Use Clerk's public **Dark** component theme as the visual reference. Keep the Matka identity, information architecture and working behavior. Preserve the existing health-check interaction if present. Do not add authentication, Clerk dependencies for styling, dashboards, demo sessions, invented statuses, app features or a theme switcher. Do not change the CLI, API, database or transport.

## Source of visual truth

Inspect the reference links below. Compare against the Dark example in the first link. The source links pin the visual baseline so later upstream changes do not silently change Matka.

- [Clerk React theme examples](https://clerk.com/docs/react/guides/customizing-clerk/appearance-prop/themes)
- [Dark theme variables](https://github.com/clerk/javascript/blob/ad8fe238e84487a8b5bcb99fe7193b988b546996/packages/ui/src/themes/dark.ts)
- [Typography](https://github.com/clerk/javascript/blob/ad8fe238e84487a8b5bcb99fe7193b988b546996/packages/ui/src/foundations/typography.ts)
- [Spacing and radii](https://github.com/clerk/javascript/blob/ad8fe238e84487a8b5bcb99fe7193b988b546996/packages/ui/src/foundations/sizes.ts)
- [Color scales](https://github.com/clerk/javascript/blob/ad8fe238e84487a8b5bcb99fe7193b988b546996/packages/ui/src/foundations/colors.ts)
- [Depth](https://github.com/clerk/javascript/blob/ad8fe238e84487a8b5bcb99fe7193b988b546996/packages/ui/src/foundations/shadows.ts)
- [Motion](https://github.com/clerk/javascript/blob/ad8fe238e84487a8b5bcb99fe7193b988b546996/packages/ui/src/foundations/transitions.ts)

The reference is Clerk's public component design. Keep a clear record of Matka-specific adaptations. Do not claim exact parity with private dashboard components or screenshots that you could not inspect. Do not use Clerk's logo or copy its product text.

## 1. Establish one dark token set

Inventory every user-visible route and state. Search for light defaults, hard-coded colors, CSS variables, theme providers, persisted preferences, system appearance listeners, framework-generated screens and startup backgrounds. Identify which pieces already work. Use an existing shared theme package if suitable. Otherwise create a small platform-independent `@matka/design-tokens` workspace with a single typed source. It must run without React, browser, Node or native runtime dependencies.

Expose semantic CSS custom properties to the two DOM clients and typed numeric styles and colors to React Native. Use existing package conventions. If you generate CSS, ensure the build graph produces it before consumers start, and test for drift. Keep literal colors at the token boundary, including any required build-time native configuration. Reuse platform components where practical. Keep the React Native app native.

### Tailwind across all three clients

Use Tailwind utility classes for layout, spacing, text, borders and interaction states in all existing client screens. Keep platform-specific styles for capabilities that utilities cannot express. Reuse compatible existing integrations and inspect the lockfile before adding dependencies. Do not reinitialize the monorepo.

- **Next.js** — Use Tailwind CSS v4 with the [Next.js integration](https://tailwindcss.com/docs/installation/framework-guides/nextjs) and its PostCSS plugin. Import the global theme once in the root layout.
- **Tauri React** — Use Tailwind CSS v4 with the [Vite integration](https://tailwindcss.com/docs/installation/using-vite) in the frontend. Keep Tauri's dev URL, native host and build output paths intact. Avoid processing the same CSS twice.
- **Expo React Native** — Use [NativeWind](https://www.nativewind.dev/docs/getting-started/installation) for Tailwind classes on native primitives. Verify stable compatibility with the installed Expo, React Native and Metro versions. For NativeWind v4, keep its compatible Tailwind v3 tooling scoped to mobile, with an app-local preset mapped from the shared tokens. Avoid root overrides that force the DOM and native toolchains onto one major. Check the [v5 status](https://www.nativewind.dev/v5) before choosing it. Do not introduce a prerelease or downgrade Expo just to match the web compiler. If there is no stable compatible setup, report the exact conflict and use typed native styles from the same tokens as a documented fallback.
- **Shared roles** — Map theme roles to utilities such as `bg-background`, `bg-card`, `bg-input`, `text-foreground`, `text-muted-foreground`, `bg-primary`, `text-primary-foreground`, `border-border` and `ring-ring`. Use Tailwind v4 theme mappings for the DOM and equivalent values through the native configuration. Set the dark values as the base defaults. Avoid duplicate light palettes, scattered hex literals, app-controlled theme toggles and system-dependent dark variants.
- **Production builds** — Make shared workspace sources discoverable by each compiler. Use complete, statically discoverable class names for conditional styles. Verify that spacing, type and radii resolve to the intended values on each platform, accounting for differences in native and browser units.

### Component choice

Use existing components first. If shadcn/ui is already installed or I explicitly select it, follow the [monorepo guide](https://ui.shadcn.com/docs/monorepo) and [semantic theming guide](https://ui.shadcn.com/docs/theming). Add only primitives needed by current features. Share a DOM component between Next.js and Tauri when both consume it. Preserve accessible keyboard and focus behavior. Override defaults with the Clerk reference tokens below. Keep shadcn DOM components, browser APIs and CSS imports outside the mobile runtime. Avoid adding Aceternity effects or animation libraries to product screens. Do not install a component library just for one static welcome screen.

### Clerk reference values

| Role | Target |
|---|---|
| Card and panel background | #212126 |
| Input background | #26262B |
| Foreground, input text and neutral base | #FFFFFF |
| Primary action fill | #FFFFFF |
| Primary action text and icon | #000000 |
| Desktop type scale at a 16px root | 11, 12, 13, 17, 24px |
| Weights | 400 regular, 500 medium, 600 semibold, 700 bold |
| Radius scale | 4, 6, 8, 12px with a 6px base |
| Spacing | 4px rhythm with smaller optical adjustments |
| Motion | 100ms controls, 120ms quick transitions, 200ms focus transitions |

Use the inherited application sans-serif or a clean local system stack. Keep button text in the same family. Reserve monospace for actual commands, identifiers and code. Use relative type units on the web. Avoid external font downloads or a universal font-size reset.

### Matka adaptations

- Use #17171B for the surrounding page and launch canvas. Keep the card and field colors above distinct. Start with white at 65% opacity for secondary copy, 11% for decorative lines and 7% for subtle hover fills. Measure actual composited contrast. Strengthen meaningful control edges, focus indicators and text as necessary.
- Use a restrained 1px edge and soft, shallow shadow on elevated content. Preserve the same hierarchy with native elevation or borders. Avoid stacked cards, giant headings, saturated violet primary buttons, decorative gradients, glass, glowing outlines and unnecessary icons.
- Use a clearly visible keyboard focus ring. Honor reduced motion, text scaling, high contrast and accessibility overrides. Use native text metrics on mobile with approximately 16 logical units for body text and a 44pt iOS or 48dp Android minimum touch target. Preserve density through spacing rather than tiny tap targets.
- Use status colors only for real states. A label or icon must communicate the state without color. Make hover, keyboard focus, press, disabled, loading and error styling intentional where those states exist.

## 2. Implement the existing screens

For the current unpaired welcome screen, use a compact, centered content panel on a charcoal canvas. Aim for a maximum width near 400px, a 12px panel radius, 24–32px inner padding and a clear vertical rhythm. Show the existing Matka mark or a simple Matka wordmark, one clear heading and one sentence explaining that tracked sessions appear after pairing. Keep existing useful text and actions. Do not add a button unless it performs a real operation.

If a web API health check already exists, give it a compact action and a separate accessible result region. Keep the welcome screen usable with the API offline. Preserve real error and retry behavior. If additional screens exist, apply the tokens to their current layouts without turning every screen into a centered card.

**Next.js** — Render a dark root in server HTML. Apply a dark color scheme and matching background before hydration. Include the body, native form controls, portals, loading and error surfaces, browser theme metadata and overscroll. Remove app-controlled light mode, theme persistence and system-theme branching. Do not hide hydration issues by suppressing warnings.

**Tauri** — Apply the DOM theme from initial HTML through React mount. Check the native window and webview startup background, supported title-bar appearance and resize behavior using the installed Tauri version's documented settings. Retain existing capabilities. Do not add native privileges just for styling. Record any OS-managed areas outside app control.

**Expo** — Set the app appearance to dark in supported Expo configuration. Align the splash background, root view, safe areas, status-bar content, navigation surface, modals, loading screens and keyboard appearance where supported. Verify whether the installed SDK needs a configuration plugin or native rebuild. Keep the launch background stable across cold start and resume. An Expo preview alone cannot establish native splash behavior.

If real Clerk components already exist, apply the documented dark theme for the installed SDK and its supported platforms. Keep authentication behavior untouched. With no Clerk integration, use the design tokens directly. The visual work must require no Clerk account or keys.

## 3. Verify visually and with tests

- Verify Tailwind styles in actual production output for each webview and the NativeWind mapping in a native render when available. Check the computed panel and primary button colors where present. Verify shared-package classes survive the production build.
- Test the shared token values and CSS/native mapping. Update focused render tests for the existing screens. Test the light-OS-preference case. Confirm there is no user-facing theme switch or app-level fallback to light.
- Run the project's formatting, lint, type, component-test and build checks, including `pnpm check` where present. Build the web and desktop frontend and export Android and iOS bundles. Run native checks when supported. Resolve regressions without weakening existing tests.
- Capture and inspect actual screenshots where possible. Check the web at 390×844 and 1440×900, desktop at a compact and large window size, and mobile on an available Android or iOS target. Test light and dark OS preferences, cold launch, navigation and return from background. Inspect loading, offline, error, focus and pressed states where they exist. A static final screenshot cannot prove there was no startup flash.
- Compare typography, panel depth, button fill, radius and spacing against the pinned Clerk references. Fix visible deviations and inspect again. Check keyboard navigation, reduced motion, large text, and contrast of at least 4.5:1 for normal text and 3:1 for large text and essential control boundaries. Keep evidence free of secrets.
- Distinguish actual browser or device observations, simulated preferences, bundle builds and unverified cases. Do not claim a real Tauri or mobile launch based on a browser preview. If a target is unavailable, complete all remaining checks and give the precise command and prerequisite for verification.

## 4. Keep future screens consistent

Add a short docs/design-system.md with the reference links, semantic roles, Matka adaptations, platform differences and instructions for extending an existing component. Add a concise rule to the appropriate AGENTS.md that future interfaces must use semantic Tailwind utilities mapped to these tokens, remain dark-only and preserve accessibility. Record Task 04A in docs/build-progress.md without renumbering the original roadmap.

Finish with the files changed, how to run each client, verification results by platform, screenshot locations and any remaining differences from the reference. Do not commit, push or deploy. Stop before Task 05.
