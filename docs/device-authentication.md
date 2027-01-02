# Authentication and device pairing

Matka has two separate kinds of identity:

|            | Person                                | Machine                                                                     |
| ---------- | ------------------------------------- | --------------------------------------------------------------------------- |
| Credential | Clerk session token, about 60 seconds | Matka device token (`matka_dev_…`), 90 days                                 |
| Issued by  | Clerk                                 | Matka, after a person approves the machine                                  |
| Used by    | Web app, through tRPC                 | CLI over `/v1/device/*`, daemon over its [connection](device-connection.md) |
| Stored in  | Clerk's browser SDK                   | A private file on the machine. The server keeps a digest.                   |

Neither credential works in place of the other. Clerk also offers an OAuth device flow. Matka does not use it, because each machine needs its own name, approval and revocation.

## Set up Clerk

1. Create an application in the [Clerk dashboard](https://dashboard.clerk.com) and open **API keys**.
2. In the root `.env`, set `CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` and `MATKA_DEVICE_CODE_PEPPER`. Generate the pepper with `openssl rand -base64 32`.
3. Copy `apps/web/.env.example` to `apps/web/.env.local`. Set `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`.
4. Run `pnpm db:up`, `pnpm db:migrate`, `pnpm dev:server` and `pnpm dev:web`.

Both files are ignored by Git. The API reads only the root file and Next.js reads only its own directory, so database and pepper values never reach the web app. The CLI needs no Clerk key.

Open the web app at `http://localhost:3000`. The dev server is started with that hostname because Next.js compares it with the URL that Clerk's middleware rewrites to. Starting it with `127.0.0.1` makes every page fail with a proxy error.

### Server variables

| Variable                             | Default                                    | Notes                                                                                                            |
| ------------------------------------ | ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| `CLERK_PUBLISHABLE_KEY`              |                                            | Also gives the expected token issuer. Must be the same mode (test or live) as the secret key.                    |
| `CLERK_SECRET_KEY`                   |                                            | Server only                                                                                                      |
| `CLERK_JWT_KEY`                      |                                            | Optional PEM key. Without it the SDK fetches and caches Clerk's public keys.                                     |
| `MATKA_DEVICE_CODE_PEPPER`           |                                            | 32 or more random bytes in hex or base64. Changing it invalidates pending codes only.                            |
| `MATKA_WEB_ORIGIN`                   | `http://localhost:3000`                    | Origin in pairing links. Required, and HTTPS, in production.                                                     |
| `MATKA_ALLOWED_WEB_ORIGINS`          | Both local names in development, else none | Extra browser origins, separated by commas                                                                       |
| `REDIS_URL`                          |                                            | The queue for [machines](device-connection.md#running-it). Required in production                                |
| `MATKA_NATIVE_CLIENTS`               | `false`                                    | `true` also accepts the [phone app](#phone-app)                                                                  |
| `MATKA_MCP_URL`                      |                                            | Public address of `/mcp` for [connected agents](mcp/README.md). HTTPS outside development. Without it MCP is off |
| `MATKA_DEVICE_AUTH_TTL_SECONDS`      | 600                                        | 60 to 1800                                                                                                       |
| `MATKA_DEVICE_POLL_INTERVAL_SECONDS` | 5                                          | 1 to 30                                                                                                          |
| `MATKA_DEVICE_TOKEN_TTL_DAYS`        | 90                                         | 1 to 365. Renewed in its last third.                                                                             |

With no authentication values set, a development server starts and logs `authentication disabled`. Protected routes then return 503. A partial or invalid setup stops startup. `NODE_ENV=production` always requires a complete one. No variable or header can turn on a test identity.

## Pairing

```mermaid
sequenceDiagram
  participant C as CLI
  participant S as Matka API
  participant B as Browser
  C->>S: POST /v1/device-auth/start
  S-->>C: human code, secret device code, link
  C->>C: show human code and link
  B->>S: deviceAuth.lookup (signed in, human code)
  S-->>B: machine name, OS, CLI version
  B->>S: deviceAuth.approve or deny
  loop every 5 seconds
    C->>S: POST /v1/device-auth/poll (secret device code)
  end
  S-->>C: device token, once
  C->>C: save it privately
  C->>S: GET /v1/device/me
```

The human code has 8 characters from a 28-character alphabet without vowels or look-alikes. It is stored as an HMAC keyed by the pepper. The device code and device token hold 256 random bits each and are stored as SHA-256 digests. The link never contains a code.

```mermaid
stateDiagram-v2
  [*] --> pending
  pending --> approved: owner approves
  pending --> denied: owner denies
  pending --> expired
  approved --> consumed: CLI redeems
  approved --> cancelled: device revoked
  approved --> expired
```

- **Decisions.** One conditional update records the first valid decision. Approving needs both the reviewed request ID and its code. For denials, `approved_by_user_id` holds the person who denied the request.
- **Redemption.** One transaction locks the request, creates or updates the device, revokes older credentials, stores the new digest and marks the request consumed.
- **Ownership.** Devices are matched by owner and machine ID together. The same machine ID under another account creates a separate device.
- **Pairing again.** The device record and its history stay. Old credentials stop working and `remote_answers_enabled` returns to false.
- **Revocation.** Revoking locks requests before the device, in the same order as redemption. Either the new credential is revoked too, or the approval is cancelled before use. Revoking and pairing again also end the machine's [shared runs](event-ingestion.md).

### If the token never arrives

The server cannot show a token twice. If the connection drops after redemption, the CLI reports that the credential never arrived. Run `matka-cli login` again. The new approval revokes the lost credential. You can also revoke the machine on the Devices page.

## When access runs out

| Who             | Lasts                                         | Before the end                                              | After the end                                                                                                      |
| --------------- | --------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Machine         | 90 days                                       | The daemon renews it in the last third. Nobody has to act   | It says that access has expired. Agents ask at their own terminal. Pair again, then share the sessions again       |
| Browser         | About a minute, renewed by Clerk              | A token that ran out on the way is replaced once, unnoticed | The page says that the session has ended                                                                           |
| Phone app       | The same                                      | The same                                                    | The same                                                                                                           |
| Connected agent | About a day, and the connection 1 to 365 days | The agent renews the token itself                           | A token: 401, and the agent signs in again. The connection: 403 with the reason, because signing in would not help |

**Renewal of a machine.** The daemon looks when it starts and every hour. In the last 30 days it makes a new token, saves it next to the current one and sends only its SHA-256 digest to `POST /v1/device/renew`. The server agrees in the last third of the token's life. The old token works until the new one has connected, and then ends. A lost reply or a crash at any point therefore locks nobody out, and repeating the request changes nothing. Shared sessions, consent and stored events stay, because the pairing is the same.

A machine that was off past the end of its access cannot renew it and has to be paired again. Revoking a machine ends all its tokens, including a renewed one that it has not used yet. The server alone decides what has expired, so a wrong clock on the machine locks nobody out.

If the server's database is away, everybody gets 503 `unavailable`, never 401, so nobody is signed out by an outage.

## API

Requests and responses are defined in `@matka/protocol`. Errors have the form `{"error":"code"}`.

| Endpoint                               | Authentication | Result                                                                                           |
| -------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------ |
| `POST /v1/device-auth/start`           | None           | 201 with codes, link, expiry and interval                                                        |
| `POST /v1/device-auth/poll`            | Device code    | See below                                                                                        |
| `GET /v1/device/me`                    | Device token   | 200 with the device and credential expiry. Updates last seen, as do shared events and questions. |
| `POST /v1/device/logout`               | Device token   | 200. Revokes this machine and all its credentials.                                               |
| `POST /v1/device/renew`                | Device token   | 200 `renewed` with the new expiry, or `early`. Takes the digest of the next token.               |
| `POST /v1/events`, `POST /v1/runs/end` | Device token   | See [sharing sessions](event-ingestion.md#server-side)                                           |

| Poll status        | HTTP | CLI action                     |
| ------------------ | ---- | ------------------------------ |
| `success`          | 200  | Save the token                 |
| `pending`          | 202  | Wait for `interval` seconds    |
| `slow_down`        | 429  | Use the longer `interval`      |
| `denied`           | 403  | Stop                           |
| `already_consumed` | 409  | Stop and suggest pairing again |
| `expired`          | 410  | Stop                           |
| `cancelled`        | 410  | Stop                           |

Other failures are 400 `invalid_request` (also used for unknown device codes), 401 `unauthorized`, 413 `payload_too_large`, 429 `rate_limited`, 503 `auth_unavailable` and 503 `unavailable`, when trying again later can help.

Signed-in tRPC procedures are `deviceAuth.lookup`, `deviceAuth.approve`, `deviceAuth.deny`, `devices.list` and `devices.revoke`. Lookup is a mutation so that the human code travels in the body and not in a URL. `health` stays public.

## Browser security

- The API accepts only bearer tokens. It ignores cookies, so another site cannot make a signed-in browser act on it.
- Clerk's SDK checks the signature, expiry and token type. Matka also sets the allowed origins and the expected issuer. Clerk session tokens have no audience by default, so none is required.
- Unlisted browser origins receive 403.
- Sign-in returns only to `/devices` or `/device/activate`. Any other destination becomes `/devices`.
- Pages cannot be framed, so an approval cannot be hidden under another site.

## Phone app

The app signs in with Clerk's Expo SDK and sends the same kind of session token as the web app. It never has a Matka device token.

A browser token names the origin of its page (`azp`), and the server accepts only its own origins. An app has no origin, so its token has no such claim. The server refuses those tokens unless `MATKA_NATIVE_CLIENTS=true`.

- With the setting on, a token **without** the claim is accepted. Signature, expiry, issuer and token type are still checked.
- A token **with** the claim must name an allowed origin, with or without the setting. A page cannot leave the claim out, because Clerk takes it from the browser's own header.
- CORS is unchanged, since an app does not need it.
- Whoever has the token of another app of the same Clerk application could use it here. Do not share one Clerk application with an app that you do not trust.

The app keeps Clerk's tokens in the phone's encrypted store and follows no redirect with them. It accepts only HTTPS addresses, or the phone's own loopback address during development.

## CLI

| Command                                   | Effect                                                                                     |
| ----------------------------------------- | ------------------------------------------------------------------------------------------ |
| `matka-cli login [--server URL] [--open]` | Pair this machine. `--open` also tries to open a browser. The printed link works over SSH. |
| `matka-cli status`                        | Check the credential with the server                                                       |
| `matka-cli logout`                        | Delete unsent events, revoke on the server, then delete the local credential               |

`/login`, `/status` and `/logout` run the same handlers. The server is taken from `--server`, then `MATKA_SERVER_URL`, then the last paired server, then `http://127.0.0.1:4000`. HTTPS is required except on loopback, and redirects are refused.

Direct login prints the code on stderr and the result on stdout. Unverified results, failures and offline logouts exit with 1. Cancelling with Ctrl+C exits with 130. An existing credential is never replaced. Run `matka-cli logout` first.

An offline logout still deletes the local credential. It warns that revocation is unconfirmed and links to the Devices page.

### Local files

Files are in `~/.matka`, or `%LOCALAPPDATA%\Matka` on Windows. `MATKA_HOME` overrides the location.

- `config.json` holds the random machine ID and the last server.
- `credentials.json` holds the token, bound to one server origin.

On Linux and macOS the directory must be mode 0700 and the files 0600, owned by you. The CLI refuses symbolic links and anything other users can access. Files are replaced atomically. The token is not encrypted, so software running as your user can read it. Windows relies on the permissions of your user profile and is untested. No system keychain is used.

## Limits

| Action                           | Limit per minute                |
| -------------------------------- | ------------------------------- |
| Start pairing                    | 10 per address                  |
| Poll                             | 120 per address                 |
| Device status                    | 120 per address                 |
| Device logout                    | 20 per address                  |
| Shared events and run ends       | 240 per device, 600 per address |
| Code lookup, approval and denial | 20 per user, shared             |
| Signed-in tRPC requests          | 300 per address                 |

Counters live in memory. They reset on restart and are not shared between servers. Poll timing for each request is in PostgreSQL and survives both. Addresses come from the socket and forwarding headers are ignored, so **behind a reverse proxy all clients share one limit**. Add trusted-proxy support before deploying that way.

Finished authorization requests are kept as history. There is no cleanup job yet.

## Tests

| Suite                                       | Real                                  | Faked                              |
| ------------------------------------------- | ------------------------------------- | ---------------------------------- |
| `apps/server/test/clerk.test.ts`            | Clerk's backend SDK                   | Tokens signed with a generated key |
| `apps/server/test/auth.integration.test.ts` | PostgreSQL, Hono, tRPC client         | Clerk identity                     |
| `apps/server/test/cli.integration.test.ts`  | Compiled CLI, HTTP, PostgreSQL, files | Clerk identity                     |
| `apps/cli/test/auth.test.ts`                | HTTP and files                        | Scripted server replies            |
| `apps/web/app/account.test.tsx`             | React components                      | API and Clerk                      |
| `apps/mobile/test`                          | React Native components               | API, Clerk and the encrypted store |

PostgreSQL suites create and drop their own database. They use `MATKA_TEST_DATABASE_URL`, or `DATABASE_URL` for the server address, and are skipped when neither can be reached. **No automated test signs in to Clerk.** To check that, use a development instance:

1. Start everything as described in [Set up Clerk](#set-up-clerk).
2. Run `pnpm dev:cli login` and open the link.
3. Sign in, enter the code, check the machine and approve it.
4. Confirm that the CLI prints `Access verified` and the machine is listed under Devices.
5. Revoke it and confirm that `pnpm dev:cli status` reports that the credential was revoked.

Development instances accept addresses such as `name+clerk_test@example.com` with the code `424242`.
