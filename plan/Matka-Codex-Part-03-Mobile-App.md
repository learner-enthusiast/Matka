# Matka — Part 03: Expo mobile app

## 0. Hard prerequisite
Read Part 01, Part 02, docs/build-progress.md and the final verification reports. Do not start mobile implementation until Part 02 passes the >10,000 distinct scenario gate, real agent end-to-end logging and exact-session intervention acceptance, object-level authorization tests, and UX audit. If anything remains blocked, report and stop. Do not interpret a generated test pass as actual agent verification.

## 1. Existing scaffold and architecture
Use existing apps/mobile React Native/Expo/TypeScript scaffold, NativeWind/Tailwind-compatible design tokens, shared protocol and typed tRPC client. Preserve monorepo package manager and existing web/CLI/API/desktop apps. Dark only, Matka's own restrained developer-tool interface informed by Clerk, not a visually identical copy. No independent backend business logic or duplicated schema. Use only actual supported device and session APIs from Part 02.

Read installed Expo/React Native/Clerk versions, official docs and project instructions. Review Vercel React Native skill at a pinned revision, Anthropic Frontend Design skill, NN/g heuristics and WCAG references; inspect their source and license, use project-local instructions only. Never run unreviewed remote installation scripts.
- https://github.com/vercel-labs/agent-skills/tree/main/skills/react-native-skills
- https://github.com/anthropics/skills/tree/main/skills/frontend-design
- https://www.nngroup.com/articles/ten-usability-heuristics/
- https://clerk.com/docs/expo/getting-started/quickstart
- https://docs.expo.dev/
- https://www.w3.org/WAI/WCAG22/quickref/

## 2. Authentication and transport
- Clerk human auth using supported Expo SDK and secure token cache (e.g. Expo SecureStore as documented for installed version). Never persist plaintext auth in AsyncStorage. No Matka machine secrets in mobile app. User logs in with same Clerk account as web.
- Verify backend accepts supported native Clerk session tokens with proper issuer/audience/authorized-party policy. Preserve strict web auth and separate device auth. Don't relax authorization or CORS merely for native clients. Public Expo env key and API base origin only; no secret keys in bundle or logs. Use reachable HTTPS endpoint, explicit safe local development config; device localhost differs from host localhost.
- Shared authenticated HTTP/tRPC queries and mutations. Live foreground SSE if installed native transport supports secure bearer headers, cancellation and reconnect; otherwise bounded foreground polling with AppState-aware pause/resume and snapshot revalidation. No permanent mobile WebSocket and no open connection while app backgrounded. Device-side on-demand WS remains unchanged.
- Clear cache/drafts/stream on sign-out or account switch. Abort stale requests. Handle auth expiry, airplane mode, reconnection, background/resume, error/retry.

## 3. Real screens and user journeys
Design navigation from user goals, not aesthetic alone. Start with concise task flow and wireframes. Use suitable native accessibility semantics, safe areas, keyboard handling, virtualized long lists, reduced motion, sufficient touch targets and text scaling.
- Sign-in/out and account state using Clerk supported flows.
- Sessions screen: waiting for input first, filters by device/agent/status, reliable last seen, tracked vs ended/stale state, loading/empty/retry.
- Session details: machine, agent, exact run, real chronological sanitized log timeline, lazy pagination and provenance.
- Intervention inbox and detail: only if capability verified and session permits control. Show correct device/session, actual reason and allowed response type, deadline, context, and explicit submit. Show queued vs delivered vs applied, timeout, canceled, unknown and unsupported states. No automatic approval or false success. A draft must never move to another run or account. Respect server-side authorization; don't implement optimistic applied states.
- Devices screen: real paired machines, last seen, auth/revocation status; reuse authorized existing device management where appropriate with confirmation for destructive actions. Account/settings: sign-out, clear local data, connection/debug info with no secrets.
- Keep push notifications deferred to its own milestone unless existing approved roadmap and user explicitly authorize that extra scope. Foreground inbox still works; clearly state no background alerts yet.

## 4. Testing actual mobile flow
- Add typed unit/component/integration tests and native end-to-end harness (existing framework or compatible Maestro/Detox after checking installed versions). Use actual Android emulator/device if available; iOS simulator/device only if reachable on supported host. Label simulated vs physical evidence separately; don't claim iOS success from Linux.
- Sign in with Clerk dev test accounts, verify real localhost/LAN test server connectivity from mobile device, use actual tracked Claude/Codex sessions from controlled test lab. Confirm live event timeline, account/device isolation and exact-session remote response via the same backend/daemon transport, including distinct sentinels and independent agent outcome verification. Test two sessions/devices and account switches. Verify no ability to access arbitrary foreign session IDs even via direct route/deep link.
- Exercise wrong/expired request, offline submit behavior (do not silently queue an expired approval), reconnect, app kill/resume, token expiry, backgrounding while pending, stale draft, accessibility and small/large displays.
- Reuse backend gate and regressions; rerun affected scenarios after API/auth/transport changes. Save real screenshots, native test logs, outcomes, UX findings, resource cleanup and limitations. Dispose only test-owned resources. No push, deployment, publishing, commit or push without separate instruction.
- Update docs/build-progress.md and stop after mobile monitoring/verified intervention workflow.
