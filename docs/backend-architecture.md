# Backend architecture

The API is one Node process: Hono on Node's HTTP server, with tRPC mounted inside it. All backend code follows the layers below. This structure is mandatory for new work.

## Layers

| Layer       | Location                             | Responsibility                                                           | Must not                                             |
| ----------- | ------------------------------------ | ------------------------------------------------------------------------ | ---------------------------------------------------- |
| Route       | `apps/server/src/routes`             | Paths, middleware order, validators, controller                          | Contain logic                                        |
| Middleware  | `apps/server/src/middleware`         | Request ID, access log, CORS, limits, validation, authentication, errors | Query the database directly                          |
| Controller  | `apps/server/src/controllers`        | Validated input and verified principal → service → HTTP response         | Catch errors to build responses, or use the database |
| tRPC router | `packages/trpc/src/routers`          | Procedures with input and output schemas → service                       | Contain logic                                        |
| Service     | `packages/services/src/*.service.ts` | Business rules, ownership, transactions, expected failures               | Import Hono, tRPC, Clerk or Drizzle                  |
| Model       | `packages/db/src/models/*.model.ts`  | Every Drizzle query, scoped by owner                                     | Open a transaction, or know about HTTP or Clerk      |
| Schema      | `packages/db/src/schema`             | Tables and relations. See [database schema](database-schema.md)          |                                                      |

Dependencies point downwards only:

```
routes → controllers ─┐
                      ├→ services → models → schema
tRPC routers ─────────┘
```

`packages/core` (errors) and `packages/protocol` (shared contracts) import no other Matka package. `packages/logger` is for the server only. `apps/server/src/bootstrap.ts`, `auth.ts` and `clerk.ts` compose the process, so they alone connect the database, Clerk and the services. ESLint enforces these rules in `eslint.config.js`.

## Adding an HTTP endpoint

Declare the route. Validators and authentication come before the controller:

```ts
new Hono<AppEnv>().post(
  paths.start,
  validateJson(startRequestSchema),
  asyncHandler(controller.start),
);
```

Write the controller. Its input is already validated, and failures need no handling:

```ts
start: async (c: Context<AppEnv, string, JsonInput<StartRequest>>) => {
  return c.json(await deviceAuth.start(c.req.valid("json")), 201);
},
```

Add shared rate limits and headers in `routes/index.ts`. Put request and response schemas used by a client in `packages/protocol`. Name files by role, such as `device.controller.ts` and `device.model.ts`, and create a file only when something uses it.

### asyncHandler

Wrap every asynchronous controller in `asyncHandler`. It keeps the controller's types and lets errors continue to the global handler. Hono forwards only `Error` objects, so `asyncHandler` also wraps other thrown values. It never logs or responds.

## Transactions

A service opens the transaction and passes `tx` to each model. A model's first argument is a `DatabaseExecutor`, which is either the database or an open transaction:

```ts
return this.db.transaction(async (tx) => {
  const request = await models.lockByDeviceCode(tx, digest);
  // …
});
```

Lock authorization requests first, then the device, then its credentials, then its sessions. Ingestion takes a weaker lock on the device (`FOR NO KEY UPDATE`), so it waits for a revocation, and a revocation waits for it. Credential times use `clock_timestamp()`, because `now()` is fixed before a transaction waits for its locks.

## Errors

Services and middleware throw `AppError` with a code from `packages/core`. Expected pairing outcomes such as `denied` or `expired` are part of the protocol, so services return them as values.

| Code                | HTTP                    | tRPC                    |
| ------------------- | ----------------------- | ----------------------- |
| `VALIDATION_ERROR`  | 400 `invalid_request`   | `BAD_REQUEST`           |
| `UNAUTHENTICATED`   | 401 `unauthorized`      | `UNAUTHORIZED`          |
| `FORBIDDEN`         | 403, public message     | `FORBIDDEN`             |
| `DEVICE_NOT_FOUND`  | 404, public message     | `NOT_FOUND`             |
| `PAYLOAD_TOO_LARGE` | 413 `payload_too_large` | `PAYLOAD_TOO_LARGE`     |
| `RATE_LIMITED`      | 429 `rate_limited`      | `TOO_MANY_REQUESTS`     |
| `AUTH_UNAVAILABLE`  | 503 `auth_unavailable`  | `SERVICE_UNAVAILABLE`   |
| `UNAVAILABLE`       | 503 `unavailable`       | `SERVICE_UNAVAILABLE`   |
| `INTERNAL_ERROR`    | 500, generic message    | `INTERNAL_SERVER_ERROR` |

- HTTP errors have the body `{"error": "…"}`. `middleware/error.middleware.ts` in `apps/server` is the only place that builds them. It also covers Hono's own exceptions, without repeating their messages.
- tRPC keeps its native envelope. `middleware/error.middleware.ts` in `packages/trpc` converts `AppError`, and the formatter in `trpc.ts` hides internal messages.
- Anything that is not an `AppError` is a fault. Clients get a generic 500, and the cause is logged once. A lost connection, to PostgreSQL for example, is an outage and becomes `UNAVAILABLE`, so clients know that trying again can help. It is logged too.

`AppError.message` is public. Put private detail in `cause` or `metadata`, which are never sent.

## Logging

`packages/logger` wraps Winston and writes JSON lines to stdout. `bootstrap.ts` creates one logger and passes it on. Importing the package has no side effects, and it installs no handlers for uncaught exceptions.

`LOG_LEVEL` is `error`, `warn`, `info` (default) or `debug`. Any other value stops startup.

Morgan runs on the Node listener in front of Hono. It logs each request once, when the response finishes or the connection closes, and forwards the record to Winston:

```json
{
  "timestamp": "2026-12-25T08:00:00.000Z",
  "level": "info",
  "service": "matka-server",
  "event": "http request",
  "requestId": "0b0e2c1e-7d1c-4c53-9f0e-0d7a3f6b9a11",
  "method": "GET",
  "route": "/v1/device/me",
  "status": 200,
  "durationMs": 4.2,
  "contentLength": 312,
  "aborted": false
}
```

An aborted request has `"aborted":true` and no status. An unexpected failure adds one record with the same `requestId`:

```json
{
  "timestamp": "2026-12-25T08:00:00.000Z",
  "level": "error",
  "service": "matka-server",
  "event": "request failed",
  "requestId": "0b0e2c1e-7d1c-4c53-9f0e-0d7a3f6b9a11",
  "errorName": "error",
  "errorCode": "42P01",
  "errorFrames": ["Parser.parseErrorMessage (parser.js:285:11)"]
}
```

### What may be logged

Event names are a fixed union, and metadata is an allowlist in `redaction.ts`. Fields that are unknown or have an unexpected shape are dropped. To log something new, add the field there with a strict pattern and a test.

Never log URLs, queries, headers, addresses, user agents, bodies, codes, tokens or error messages. Database errors can quote query parameters, so only the error's name, code and stack positions are kept. `route` is the matched pattern, or `unmatched`.

### Request IDs

The Node listener creates a UUID for each request. Hono, tRPC's context and both kinds of log record use it, and clients receive it as `X-Request-Id`. An ID sent by a client is ignored. `app.request` in tests has no Node listener, so the Hono middleware creates the ID.

## Tests

- `http-contract.integration.test.ts` holds a snapshot of statuses, headers and bodies that was recorded before this structure existed. Review any change to it as an API change.
- `http-logging.test.ts` uses a real Node server and checks access records, aborted requests, correlation and secret handling.
- `models.integration.test.ts` checks transactions and owner scoping on disposable databases.
- Inject `captureLogs().logger` to inspect output. Import tables from `@matka/db/testing` in tests only.
