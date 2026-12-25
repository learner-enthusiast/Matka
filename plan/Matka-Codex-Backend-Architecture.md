# Matka — Backend architecture, error handling, Winston and Morgan

## Objective

Refactor the current authentication-only backend into a consistent model/service/controller/router/middleware filesystem architecture. Introduce Winston as the structured application logger, Morgan as the HTTP access logger, a typed async controller wrapper and centralized error handling. This is a structural refactor of existing working backend functionality before the rest of Matka's APIs are built.

Preserve existing PostgreSQL infrastructure, all 15 Drizzle schemas and generated migrations, authentication/Clerk integration, device pairing, CLI behavior, dark frontend and existing public API contracts. Do not implement new monitoring, notifications, sessions, approvals or WebSocket features in this task.

Read AGENTS.md, architecture docs, docs/build-progress.md and inspect the current Git worktree. Follow the repository's Graphify instructions. Preserve user changes. Inspect the actual auth and device endpoints, current server startup, @matka/logger, database exports, services and tRPC package. Work from the local checkout, which may be ahead of GitHub.

## 1. Mandatory package boundaries and filesystem rules

Retain the existing pnpm/Turborepo monorepo and namespace. Use strict ESM TypeScript and existing config/tooling. Organize actual implemented features using suffix-based kebab-case file names.

Target layout (illustrative paths; adapt to the current package conventions, create only files with a real consumer):

apps/server/src/
  app.ts
  main.ts
  config.ts
  controllers/
    auth.controller.ts
    device.controller.ts
  routes/
    auth.routes.ts
    device.routes.ts
    index.ts
  middleware/
    auth.middleware.ts
    device-auth.middleware.ts
    request-id.middleware.ts
    validation.middleware.ts
    rate-limit.middleware.ts
    access-log.middleware.ts
    error.middleware.ts
  utils/
    async-handler.ts
    api-response.ts

packages/db/src/
  connection.ts              # existing, preserve
  schema/                    # existing, preserve every schema
  models/
    user.model.ts
    device.model.ts
    device-credential.model.ts
    device-auth-request.model.ts
  index.ts

packages/services/src/
  auth.service.ts
  device.service.ts

packages/trpc/src/
  routers/
    auth.router.ts
    device.router.ts
  middleware/
  context.ts
  server.ts
  client.ts

packages/core/src/
  errors/
    app-error.ts
    error-codes.ts

packages/logger/src/
  index.ts
  logger.ts
  redaction.ts

packages/protocol/src/
  schemas/                   # existing or real shared contracts only

Keep existing valid workspace names, export paths and package conventions. Domain grouping under a layer is acceptable as it grows, but do not introduce a second incompatible pattern. Do not add empty controllers/models for future APIs. If some listed concerns are already hosted in a suitable shared module, keep it centralized and document the intentional placement.

Responsibilities:
- Router declares routes, input validators, middleware order and controller function. No business logic or Drizzle calls in routes.
- Middleware handles request context, authentication/principal attachment, access logging, shared validation and rate limiting.
- Controller extracts only validated input and verified principal, calls service, translates result into existing HTTP response. Every asynchronous REST controller is exported using the typed asyncHandler convention. No per-controller duplicate try/catch, no direct database calls.
- Service implements business logic, ownership checks, state transitions, transaction boundaries and typed expected failures. It is transport-independent and must not import Hono Context, HTTP router or tRPC internals.
- Model implements scoped Drizzle database operations. Accept the database or active transaction through a typed dependency. Models must not start separate transactions for operations that belong to a service transaction. Require owner/device scoping as appropriate. No Clerk verification or HTTP responses in model.
- Schema remains existing table/index/relation definitions and inferred types. Do not duplicate schema types in the model.
- tRPC routers use protected procedures, typed verified context, input/output contracts and call the same services. Keep tRPC's native wire format. Keep its client export free of runtime server-only dependencies.

Dependency direction: HTTP controller and tRPC resolver -> shared service -> DB model -> existing schema/connection. Common protocol and transport-neutral errors must not depend on an app or database. Keep Winston and Morgan out of web, desktop, mobile and protocol bundles. Do not introduce circular dependencies.

## 2. Database preservation is mandatory

All existing written Drizzle table definitions, columns, enums, relations, indexes, constraints, migration SQL, journal/snapshots, connection lifecycle and migration configuration must remain unchanged. Do not rename table fields, move the schema files, regenerate migrations, run schema push, drop/reset DB, delete migrations or create new tables. A new models directory containing query functions and necessary safe export wiring is allowed. Existing database data must not be mutated by the refactor.

Inspect and record pre-refactor schema/migration paths and checksums. Compare them after the refactor. If tests uncover a real schema problem, document it and keep the schema unchanged; do not use a migration just to simplify the layered architecture.

## 3. Winston — shared structured application logging

Upgrade the existing @matka/logger package to use Winston; do not add a second application logger package. Use existing package exports or a compatibility adapter so current callers can migrate incrementally. Verify installed/current supported API, Node/ESM types and dependencies at https://github.com/winstonjs/winston.

Requirements:
- One configured server logger per process (or a logger created at the composition boundary and injected into tests). No logger creation on every request and no process-wide handler installation at module import.
- Levels: error, warn, info, debug, controlled by validated LOG_LEVEL. Default info. Use structured JSON with ISO timestamp, level, message/event, service and requestId if available. Read environment only at the correct application boundary.
- Console transport as the default. In containers write logs to stdout/stderr predictably. If existing tooling needs JSON, preserve it. Do not add mandatory local log files or external logging services. Document optional pretty development output if it is safe and useful.
- Expose a small typed logger API and child/context-aware logging where needed. Retain useful current log calls and migrate them without silent contract breakage.
- Centralize sensitive-field filtering/redaction. Prefer allowlisted structured metadata over dumping request objects. Never log authorization/cookie headers, Clerk secrets, database URLs, device tokens/digests, pairing codes, prompt text, tool arguments, request/response bodies, raw environment or untrusted raw URLs. Error causes and stack traces must be sanitized; unexpected database or network error messages can themselves include secrets. Avoid raw user-controlled values or newline injection. Bound metadata. Test with sentinel secrets.
- Expected validation and authentication failures should not produce alarming repeated error stacks. Unexpected failures log once with request correlation. Operational startup/shutdown events use the same logger. Do not add Winston uncaught-exception handlers that change process shutdown policy.

## 4. Morgan — HTTP access logging at the Node boundary

Use Morgan explicitly for request access logging and Winston for application logs. Morgan is Node HTTP/Connect-style middleware and expects IncomingMessage and ServerResponse, not Hono's Fetch API Request/Response. Follow the official Morgan docs (https://github.com/expressjs/morgan) and the installed @hono/node-server supported listener API (https://github.com/honojs/node-server). Do not switch to Express or import Express merely for Morgan.

Inspect current Hono Node server construction. Attach Morgan to the native Node request listener, then forward the same request/response into the existing Hono adapter. If the installed version exports a suitable getRequestListener, use it through a typed native listener composition; otherwise use a supported native listener integration proven by tests. Do not fake Node request objects from Hono Context, cast them unsafely, consume request bodies or register a duplicate handler. Preserve the existing HTTP listener lifecycle, graceful shutdown, pool cleanup, Hono responses, streaming readiness and error behavior.

Configure Morgan with a safe custom structured format and a stream/writer that forwards one access record to Winston. Verify actual Morgan completion behavior. Fields: requestId, HTTP method, safe route label, status, elapsed milliseconds, optional bounded response content length and an aborted flag if observable. Do not use Morgan's default combined format or raw :url token; query strings and URL parameters may contain secret codes. Use a matched static route template where available or an explicitly safe coarse label (e.g. /trpc/* or unmatched); never log raw sensitive paths or query string. Do not log raw client headers or user-agent/IP unnecessarily.

Generate/assign a trusted request UUID at the Node request boundary and propagate it into Hono context and the tRPC request context via a trusted in-process mechanism. Return request ID in a consistent safe response header. Ignore or strictly validate any incoming untrusted correlation ID, and do not allow it to override trusted identity. For app.request tests without native Node objects, Hono request-ID middleware can generate a local ID while access logging is tested through a real listener.

Emit exactly one access log per completed HTTP request, including errors. Handle aborted requests gracefully and do not claim success for them. Disable duplicate Hono built-in access logging. This middleware must not alter response content, status, headers other than the deliberate request ID, CORS or timing significantly. Test with actual native requests and a capturing Winston transport. Keep access logs distinct from error/application logs.

## 5. Central error model and async handler

Introduce a transport-independent AppError derived from Error, a typed stable error-code union, safe public message, optional cause and separately typed internal metadata. Define errors matching existing observed contract/status mappings, for example UNAUTHENTICATED, FORBIDDEN, VALIDATION_ERROR, DEVICE_NOT_FOUND, PAIRING_EXPIRED, CONFLICT, RATE_LIMITED, INTERNAL_ERROR. Reuse existing codes if already established. Do not change existing client-visible response shapes or HTTP status codes just to conform to an example.

Implement a generic type-safe asyncHandler utility for asynchronous Hono controllers. Every async controller uses this wrapper at its export. It should preserve Hono context, route input/output types and returned Response. Hono natively propagates thrown Error instances to app.onError. Use that mechanism; the wrapper may normalize unknown/non-Error throws into a safe AppError, but must rethrow/preserve known framework/application errors, must not swallow them, and must not send duplicate responses or log duplicate error stacks. Do not introduce Express next(error) into Hono. Avoid any and unsafe assertions.

Register one global Hono error handler at app.onError, plus consistent not-found handling where necessary. Normalize AppError, existing validation errors, documented Hono HTTPException and unexpected internal errors, preserving intended status, relevant headers and existing safe client response. Unknown exceptions use a generic 500 with request ID, with sanitized server diagnostics. The error handling must work for middleware, controller and service exceptions and malformed JSON. Preserve rate limit headers, auth failure semantics and CORS. Do not catch an already planned response and convert it to 500.

For tRPC, use a centralized conversion from the same application error code to appropriate TRPCError and the documented errorFormatter/onError integration. tRPC may handle errors internally before Hono onError sees them. Keep native tRPC result/error envelope and correct procedure codes. Inject verified auth context through existing middleware, use the same services, and do not duplicate error logging. Share domain error classification, not HTTP response construction, between transports.

If adding an api-response utility, adopt it only in a way compatible with the current HTTP consumers. Do not force a new universal success envelope across existing endpoints or wrap tRPC responses again. Document stable response contracts for future features.

## 6. Refactor existing endpoints only

Inventory every current auth, pairing, device and health route before editing. Capture current request/response shape, code/status, header, protected/anonymous scope and current tests. Move actual implemented code into appropriate routers/controllers/services/models; use small changes, keep handlers thin and remove duplication only after tests establish equivalence.

Preserve:
- Clerk verified human identity and internal user mapping.
- Device token validation, secure secret/code handling and all ownership constraints.
- Single-use device authorization and transaction atomicity.
- Pairing expiry, rate limits, revocation and recovery.
- Existing public health and server lifecycle.
- CLI and browser API compatibility. No endpoint rename or behavior change.
- Existing command logging output contracts where consumed by CLI or tests.

Avoid refactoring CLI internals, frontend design or native clients. Internal service dependency injection may be refined for testing; do not loosen production auth validation. Do not introduce an auth bypass or catch authorization exceptions as successful responses.

## 7. Verification and acceptance

Before editing run relevant baseline checks and record known independent failures. Add focused tests that prove:
- Real Hono/Node HTTP requests produce exactly one Morgan-to-Winston access record with request ID, safe route, status and latency for successful, failed and not-found requests. Test aborted requests, and check no raw query/code appears.
- The same request ID is visible in the response header, context, access log and centralized error log.
- Known AppError, unknown rejection, non-Error throw, malformed input, Hono framework error and rejected tRPC procedure produce the expected safe error and existing client contract.
- No duplicate error stack logs or duplicate writes to a response.
- Secrets in synthetic headers, bodies, URL/query strings and Error messages cannot leak into either logging pipeline. Test role/ownership checks still apply.
- Model queries use properly scoped identities and accept the active transaction context.
- Existing device flow regression tests, including concurrent redemption, invalid/revoked tokens and cross-user rejection, still pass. Use disposable real PostgreSQL if available; otherwise preserve the tests and report blockers.
- No schema or migration file changed. No migration generated or executed against the user's DB.
- Existing CLI tests and all portable frontend/desktop/mobile builds still pass. Tests must not require real Clerk keys unless explicitly an isolated live integration check.

Run frozen install, format, lint, typecheck, tests, build and pnpm check. Verify actual Node listener startup/shutdown and existing Postgres pool cleanup. Fix regressions you introduce; distinguish unrelated pre-existing failures or environment blockers. Do not soften assertions to conceal real failures. Update Graphify per repository instructions.

## 8. Documentation and completion

Add docs/backend-architecture.md describing layer responsibilities, directory/file naming, dependency direction, router/controller examples, async handler convention, shared domain errors, native Hono vs tRPC error mapping, Winston/Morgan roles, allowed log metadata, request correlation, configuration and tests.

Update AGENTS.md to enforce the filesystem and controller/model/service/error conventions for future backend features. Record the structural refactor and actual results in docs/build-progress.md. Do not copy redundant instructions into every file.

Final report: resulting directory tree, endpoints preserved, logging configuration, example safe access/error log, exact checks and results, verified unchanged schema/migration checksums, and any remaining issues. Do not commit, push or deploy.

Stop after the refactor. Future agent monitoring endpoints should use the established pattern.
