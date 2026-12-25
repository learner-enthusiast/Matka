# Matka — Clerk authentication and CLI device pairing

Implement the next working Matka vertical slice. A person must be able to sign in through Clerk, launch the existing interactive Matka CLI or run matka login, receive a device verification code, authorize a named machine in the web application, and see that machine listed in their account. The CLI must subsequently authenticate to Matka using a revocable device-specific credential.

This is an implementation task. Inspect, edit, run, test and document the result. Do not stop after providing a plan or a conceptual example.

## 1. Existing architecture and scope

Read the repository's AGENTS.md files, Matka-Codex-Plan.md, Matka-Codex-Database-Schemas.md, Matka-Codex-CLI-Backend.md and docs/build-progress.md if present. Follow the existing Graphify workflow.

The project is a pnpm + Turborepo TypeScript monorepo:
- apps/server — Hono, Node, tRPC.
- apps/web — Next.js, dark-only Tailwind interface.
- apps/cli — TypeScript CLI and interactive Ink interface.
- apps/desktop and apps/mobile — Tauri and Expo respectively.
- packages/db — PostgreSQL connection, Drizzle schema and migrations.
- packages/services, packages/trpc and packages/logger — existing shared architecture.

Inspect the current checkout, Git status, actual schema, package exports, authentication configuration, CLI registry, UI and tests. Reuse working implementations. Do not reinitialize the workspace. If the earlier database schema or interactive interface is incomplete, report the gap and implement the minimal relevant prerequisite without replacing unrelated features.

We have chosen Clerk for human identity and Matka-owned machine pairing. Keep these two authentication domains explicitly separate. Clerk also documents its own OAuth Device Authorization Grant; for this implementation retain our previously agreed Matka-specific flow because it requires named machine approval and per-device revocation. Do not build two competing login mechanisms.

Only this slice is authorized. Do not implement agent hooks, daemon monitoring, session ingestion, transcripts, WebSocket delivery, push notifications, automatic approvals or supervisor agents. Leave mobile/desktop authentication integration for its own task; the human API contract should support it later. Do not install global hooks or modify real coding agent settings. Do not commit, push or deploy.

## 2. Engineering standards

Use strict TypeScript, ESM, Zod at external input boundaries, existing pnpm package conventions, Drizzle transactions, typed request context and a small reusable service layer. Keep Clerk and database code server-only. No any, unsafe type assertions, auth bypass, unverified JWT decoding, secret logging, direct client-to-Postgres access or fake production authentication.

Use the currently installed compatible Clerk and tRPC integrations. Read these official references before implementation:
- https://clerk.com/docs/nextjs/getting-started/quickstart
- https://clerk.com/docs/reference/backend/authenticate-request
- https://clerk.com/docs/guides/development/making-requests
- https://clerk.com/docs/guides/configure/auth-strategies/oauth/device-authorization-grant

Check actual version requirements, including Next.js middleware/proxy naming and Clerk appearance support. Avoid unrelated dependency upgrades. Tests must be deterministic and use disposable storage.

## 3. Configuration and environment variables

Keep secret and public configuration separate. Provide sanitized example values and clear startup validation. Preserve existing environment values and .gitignore rules.

Server configuration:
- DATABASE_URL — existing.
- CLERK_PUBLISHABLE_KEY — public Clerk instance key for the backend SDK.
- CLERK_SECRET_KEY — server secret; never exposed to client apps.
- CLERK_JWT_KEY — optional if using documented networkless verification, with appropriate configuration.
- MATKA_WEB_ORIGIN — trusted canonical browser verification origin.
- MATKA_ALLOWED_WEB_ORIGINS — explicit allowlist, if needed.
- MATKA_DEVICE_CODE_PEPPER — securely generated server-side secret, at least 256 bits of entropy, for keyed human-code lookup.
- MATKA_DEVICE_AUTH_TTL_SECONDS — reasonable default 600.
- MATKA_DEVICE_POLL_INTERVAL_SECONDS — default 5.
- MATKA_DEVICE_TOKEN_TTL_DAYS — proposed default 90, document it and require re-pairing on expiry for this slice.

Web configuration:
- NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY.
- CLERK_SECRET_KEY only in the Next.js server runtime when required by the supported Clerk SDK.
- Existing public API base URL, plus supported sign-in/sign-up configuration.

CLI configuration:
- API base URL supplied explicitly or from local non-secret config.
- No Clerk secret key, OAuth client secret or long-lived Clerk session token in the CLI.

Choose one consistent environment loading mechanism per app, compatible with existing workspace development scripts. Never copy the entire root .env into clients. Validate and normalize trusted origins and URLs. Reject insecure non-loopback HTTP in production. Local HTTP is acceptable for loopback development only. Do not include an example pepper or development secret that could be accepted in production silently.

No real keys are required to implement or run automated tests. When real development Clerk credentials are missing, explicitly report real sign-in as unverified and continue testing with a verifier injected only into test-created app instances. Protected routes must fail closed. Keep public health behavior meaningful, and ensure production authentication cannot run in an unconfigured or test-bypass mode. Preserve existing portable build and public welcome checks.

## 4. Human authentication through Clerk

Integrate the official Clerk Next.js SDK into apps/web. Add the documented provider and middleware/proxy for the installed versions. Use the official sign-in/sign-up controls, a user menu and sign-out. Apply the Clerk dark appearance to Clerk components and retain Matka's own existing dark-only Tailwind design tokens/layout. Protect /devices and browser device approval pages. Redirect an unauthenticated approval visitor through sign-in and return only to a validated internal destination.

Do not build custom password login, store Clerk credentials or duplicate Clerk profiles. Keep Clerk as the user identity provider.

In apps/server create an injectable authentication boundary backed by the official Clerk Backend SDK. Use authenticateRequest or the documented equivalent for session_token verification. Verify signature, expiration, token type, trusted Clerk instance and authorized origins/authorizedParties. Use configured audience only if the issued tokens actually include the compatible audience; document the chosen settings. Reject untrusted tokens and mismatched claims. Derive the Clerk user ID exclusively from the verified result.

For cross-origin browser API calls, obtain the current Clerk session token through the SDK on each authenticated request and send it as a bearer token. Prefer a bearer-only API boundary. Never send a token as a URL parameter. Configure explicit CORS origin, preflight, required headers and methods for actual tRPC and HTTP requests. Do not use wildcard origins with credentialed requests. Protect state-changing operations against CSRF appropriate to the selected transport. Keep health endpoints public.

On the first authenticated backend request, resolve the internal users row with a transactional upsert keyed by unique clerk_user_id. Use that internal UUID for ownership. Do not create extra users on concurrent first requests. Do not trust a user ID supplied in a request body or CLI config.

Introduce distinct Principal types for anonymous, human and device. Add a protected human tRPC procedure and device authentication middleware for appropriate HTTP endpoints. A Matka device token is never a Clerk human token. A Clerk session token cannot be used as a device-ingestion or device self-status token. Enforce resource ownership at each query and mutation via the verified principal. Treat Matka as a personal account product in this slice; organization support is out of scope.

## 5. Pairing protocol

Implement small versioned Zod request/response contracts in @matka/protocol, using existing package conventions and client-safe exports. Share them between server, CLI and browser. Keep service internals server-only.

Use the existing tables users, devices, device_credentials and device_auth_requests. Read actual schema and constraints before implementing. Add only a necessary additive migration if a real schema gap prevents correct pairing. Do not regenerate or reset all 15 tables. Avoid new auth tables if existing tables suffice.

### Step A — Initiate device authorization

CLI sends POST /v1/device-auth/start.

Input:
- machineId — stable UUID generated locally.
- machineName — bounded user-visible hostname/label.
- os, arch if supported by schema, cliVersion — bounded metadata.

Server creates a pending device_auth_requests record. Generate:
- short eight-character human code, grouped for readability, using cryptographically secure random bytes and a human-friendly alphabet without ambiguous characters.
- separate random secret device code with at least 256 bits entropy.
- expiry time and polling interval.

Return userCode, deviceCode, verificationUri, expiresAt (or expiresIn), and interval. Build verificationUri only from trusted server configuration: e.g. https://matka.example/device/activate. No secret device code in the URL. Prefer entering the human code explicitly in the page rather than embedding it in query parameters that may be logged.

Persist only a keyed HMAC digest of normalized user code using MATKA_DEVICE_CODE_PEPPER, and a secure digest of the high-entropy device code. Handle active-code collisions with bounded retry. Transition expired requests before reusing an active code. Never store plaintext codes in DB or log them. Compare verifiers safely.

Implement bounded, rate-limited public initiation and polling and protected user-code lookup. Rate-limit based on trusted client IP where available, code/request and authenticated user as applicable, rather than arbitrary forwarded headers. Start with a small bounded limiter appropriate to a single-server deployment, document restart/horizontal limitations, and use database-backed per-request polling timing. Enforce body size limits, expiration, retry intervals and safe uniform failures. Avoid logging attacker-controlled input.

### Step B — Browser verification

Create /device/activate within apps/web.

1. User enters the displayed human code.
2. If signed out, Clerk authenticates them first.
3. A protected lookup returns only the information needed to review the matching unexpired pending request.
4. Display machine name, OS, CLI version and optional installation ID suffix. Explain that this grants the machine access to the user's own Matka monitoring data plane, without enabling remote approvals by default.
5. Require a deliberate Approve or Deny click. Never auto-approve merely because a user is signed in or opens the page.
6. Protected mutations transition the same request atomically. Only the first valid decision wins. After approval, show the user which machine was approved and ask them to return to the terminal.

Choose tRPC procedures deviceAuth.lookup, deviceAuth.approve, deviceAuth.deny or equivalent names consistent with the existing router. Approve binds the request to the authenticated internal user. It must not accept an arbitrary owner from the browser. Denial must apply to a valid current request and be audited using available request metadata. Never expose the secret code or device credential to the browser. Expired, consumed or already denied records cannot be approved.

Preserve the existing dark design. Use a clear neutral panel and native keyboard/focus/error behavior. Make loading, invalid code, expiration, already decided and failure states real and actionable.

### Step C — Poll and redeem

CLI polls POST /v1/device-auth/poll using only the secret deviceCode in the JSON body over TLS outside loopback development.

Implement a discriminated response contract:
- pending
- slow_down, with revised retry interval
- denied
- expired
- cancelled or already_consumed
- success, with the device credential and non-secret device metadata

Use appropriate HTTP statuses consistently and document them. Do not expose whether unrelated invalid codes belong to other users. Respect the advertised interval, return slow_down for too-frequent requests, make expiration authoritative on the server and stop polling after terminal outcomes. The CLI should increase/respect the interval when slowed and handle transient failures with bounded retry until deadline.

Redeem an approved unexpired request inside one PostgreSQL transaction with row locking or an equivalent atomic conditional update. Resolve/create the device by (approved owner, machine_id) and never transfer another user's device or grant access using the machine ID alone. A re-pair on the same owner and machine may reuse that device record only after a new explicit browser approval. Revoke its previous active credentials before issuing the replacement. Re-enable a previously revoked device only through this explicit approval, with remote_answers_enabled reset to false. Keep ownership and previous history intact.

Generate an opaque random Matka device token with at least 256 bits entropy, e.g. a distinct matka_dev_ prefix plus base64url random bytes. Store only its digest, issue/expiry/revocation metadata in device_credentials. Insert the credential digest and mark the authorization request consumed with its device_id and timestamp in the same transaction. Return the plaintext token exactly once, only after that transaction commits. A second concurrent redemption must never mint another token. Use consistent lock ordering or guarded transactions so revocation and re-pair do not accidentally revive an old authorization.

If the one-time success response is lost, do not recover the plaintext token from the database or issue it again from the consumed request. Tell the CLI to start a new pairing. The next explicit approval may revoke the stale credential. Document this recovery behavior.

### Step D — Authenticate a registered machine

Implement GET /v1/device/me.

Authenticate only a valid Matka device bearer token. Hash it, look up the corresponding credential, verify its expiration/revocation, join its active device and resolve its owner. Return a safe device view (device ID, machine ID, display name, OS, last seen, etc.). Update last_seen_at through controlled non-secret metadata. Never include token digests, raw tokens, Clerk secret or internal auth request details.

Add a self-revoke endpoint such as POST /v1/device/logout. It may revoke only its own credential/device according to documented semantics. It cannot revoke other devices or access human management APIs. Expired/revoked credentials yield unauthorized. Do not turn a network failure into a confirmed logout.

## 6. CLI integration and local storage

Extend the existing typed CLI command registry, handlers and Ink interface. Both direct and slash commands must call the same underlying authentication service.

Commands:
- matka login [--server URL] and /login — create pairing request, display code, verification link, expiry and waiting state; poll and store credential; show actual success.
- matka status and /status — show actual configuration and verified device/me status; distinguish unconfigured, paired/verified, server unreachable, expired/revoked, and authentication failure.
- matka logout and /logout — request revocation and clear local credentials. If offline, warn that server revocation could not be confirmed and provide the trusted web Devices route. Require intentional logout/re-pair before replacing an existing local account. Never silently switch servers/accounts.
- matka doctor and /doctor if an existing command supports it — show non-secret pairing/config/connectivity diagnostics only.

No new fake commands. Preserve --help, --version, noninteractive behavior and existing scripts. For direct login, print a safe human code and trusted browser URL with instructions that also work over SSH. Optionally open a browser in an interactive supported environment after an explicit documented invocation; failure to open does not block manual authorization. Never execute a command derived from arbitrary server response data.

For Ink, implement a small original Matka pairing view with code, link, progress and cancel. Keep cancellation and Ctrl+C safe. Stop polling immediately on cancellation, expiry, terminal error or success. Do not claim connected merely because a response was saved. Verify device/me after persistence. Make async state updates safe on unmount and clean up timers/listeners. Existing slash-command navigation should continue to work.

Local state:
- Use a stable random machine_id persisted in a suitable per-user directory such as ~/.matka on Linux/macOS. Use documented Windows user-data paths where supported.
- Store non-secret configuration separately from credentials and bind credentials to the configured API origin.
- Prefer a supported system credential store if practical. Otherwise use an explicit protected user-local credential file with restrictive user-only directory/file permissions (0700/0600 on Unix), atomic replacement and safe path handling. Verify permissions and reject unsafe storage. Document Windows storage behavior and unverified platforms.
- Never store the deviceCode beyond the pairing operation. Do not persist Clerk sessions in CLI files.
- Never print device token, database URL, code digests, auth headers or raw remote responses in logs. The intentionally user-visible human code is permitted only in the pairing view/output.
- Use bounded request deadlines, AbortController and no credential forwarding to a redirected origin. Require HTTPS for non-loopback URLs. Do not disable TLS verification. Preserve local development loopback workflows.
- On failure to save a newly issued token, attempt safe self-revocation and report any unconfirmed revocation. Do not report success.

Keep HTTP and credential storage services injectable in tests. Interactive TTY-only state stays in the UI; hooks and non-TTY command execution must never initialize Ink.

## 7. Devices management

Create or extend the authenticated /devices page using existing components and tRPC client conventions. Show actual owner-scoped machines, name, OS, CLI version, last activity and revocation state. Do not invent online status based on absence of a WebSocket. Show "Last seen" accurately and an empty state when none exist.

Add protected devices.list and devices.revoke. Require clear confirmation before revocation. Verify owner from Clerk context. Atomically revoke the selected device and all its credentials, invalidate approved/pending authorizations bound to that device/owner where applicable, and leave session/event history intact. A user must not revoke another user's device. After revocation, device/me must reject the credential. Keep remote_answers_enabled false by default and do not implement remote-control settings or approvals here.

Implement service functions in packages/services and routers in packages/trpc where consistent with existing package boundaries. Add explicit server-only exports and client-safe contract types. Do not couple CLI to database or server implementation.

## 8. Acceptance tests

Run tests against disposable data only. Use a real Postgres test database for pairing concurrency and revocation tests, and an injected fake Clerk verifier for automated app tests. Injection must only exist at test app construction, not a runtime flag/header for production.

Authentication:
- Missing, invalid, expired, wrong-instance and wrong-token-type authentication rejected.
- Human-only route rejects device tokens; device-only route rejects Clerk tokens.
- Two parallel first-login operations map to exactly one users row.
- Two distinct users cannot list, approve on behalf of another owner, or revoke one another's devices.
- Public health remains accessible and shows no sensitive state.
- CORS rejects unexpected origins. Sign-in return handling does not allow open redirects.

Pairing:
- Start returns two distinct codes and expiry; raw codes do not appear in storage or logs.
- Protected lookup succeeds for a valid unconsumed code.
- Approval and denial with explicit signed-in identity.
- Invalid, expired, denied, consumed and cancelled requests cannot be redeemed.
- Active code collision, excessive starts/lookups/polls, slow_down and timeout.
- Two simultaneous approvals or redemptions accept only one appropriate transition; mint exactly one credential.
- Lost response after commit, safe new pairing, no repeated plaintext token.
- Re-pair same owner/machine, rotate/revoke old credential, preserve device history.
- Same machine_id from a different user cannot claim another owner's device.
- Revocation races redemption safely. Device/me rejects revoked or expired tokens.
- Log capture contains no device secret, Clerk secret, auth header or raw credential.

CLI and web:
- Interactive login state, code rendering, copy/open link where supported, cancel, expiration and success/error UI.
- Direct login exercises actual HTTP endpoints and temporary local storage, not only mocked fetch.
- File permission failures, account/server mismatch, invalid TLS URL, redirect, failed save and offline logout handled clearly.
- Non-TTY behavior remains deterministic and no credential appears in command output.
- Browser approval requires explicit action; a second person cannot approve an already consumed code.
- Existing dark-only UI, welcome health interaction, desktop and mobile portable builds remain functional.

Use a repeatable live walkthrough with actual Clerk development credentials if already available. Do not ask the user to paste secrets into chat or commit them. If credentials or a browser are unavailable, mark real Clerk sign-in unverified and provide exact setup steps and sample commands. Automated fake-verifier tests cannot prove real Clerk login. Keep independent checks running.

## 9. Definition of done and handoff

Demonstrate this path when the environment permits:
1. Start Postgres and run migrations.
2. Start Hono and Next.js.
3. Sign in to Matka using Clerk.
4. Run pnpm dev:cli or matka login and receive a pairing code.
5. Enter code at the verification page and explicitly approve the machine.
6. Observe CLI success and confirmed device/me status.
7. See the registered device in /devices.
8. Revoke it and verify the CLI token is rejected.

Run frozen install, formatting, linting, type checking, tests, all portable builds and pnpm check. Run the disposable Postgres integration test and any viable UI smoke tests. Fix regressions. Preserve real data. Update repository graph using the existing workflow.

Update README.md, docs/build-progress.md and add docs/device-authentication.md. Document origins, Clerk setup, environment variable placement, token lifetimes, local file locations, pairing and revocation sequence, HTTP/tRPC contracts, state transitions, security limitations, rate limiting, recovery from lost redemption response and real-test prerequisites.

Report implemented files, any necessary schema deviation, exact commands to start all components, automated test evidence, live Clerk test results or blockers, and remaining compatibility gaps. Never claim a check you did not run.

Stop after Clerk authentication and CLI device pairing are implemented. No agent integration or monitoring yet.
