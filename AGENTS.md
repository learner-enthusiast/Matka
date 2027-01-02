# Matka contributor guide

Use Node 24 and the pinned pnpm. Install from the root with `pnpm install --frozen-lockfile`. Keep a single pnpm lock and retain the desktop Cargo.lock.

- Keep each app independent. Import workspace packages only via public exports. Keep Node modules and server dependencies out of web, mobile and desktop UI. Rust hosts local assets with no native permissions granted.
- Use strict ESM TypeScript. Validate external input and add focused success and failure tests. Keep tests offline with disposable data, ephemeral listeners and deterministic teardown. Leave real agent settings, credentials and services untouched.
- Run `pnpm check` before handoff. It verifies workspace participation, formatting, typed lint, types, tests and portable builds. Use `pnpm format` and `pnpm lint:fix` for explicit rewrites. Individual checks are `format:check`, `lint`, `typecheck`, `test` and `build`. Mobile uses Jest Expo. Other suites use Vitest.
- Run `pnpm check:desktop:native` for Rust formatting and locked Cargo checking. Run `pnpm --filter @matka/desktop compile` for an unsigned native build. Neither command proves a GUI launch. Keep generated targets, dist, Expo, Next and coverage files outside source checks.
- Record actual commands, evidence and gaps in docs/build-progress.md. Stop at the requested task.
- Keep every interface dark-only from launch. Use semantic Tailwind utilities from @matka/design-tokens and extend existing components first. Preserve keyboard focus, contrast, reduced motion, screen reader labels and scalable text. See [design system](docs/design-system.md).

## Terminal CLI

- Keep argument and terminal capability detection in apps/cli/src/main.ts and run.ts. Load Ink only for a bare interactive invocation. Hooks and daemon entry points must stay on the direct path.
- Register commands in apps/cli/src/commands/registry.ts. Supply a name, usage, description, optional aliases and availability predicate. Validate arguments in the shared handler. Both direct invocation and the slash menu dispatch through the registry. Pass the context AbortSignal through to cancellable work.
- Keep UI components under apps/cli/src/ui. Only return public, bounded display text from command handlers. Handle credentials and service errors within the command or service layer. Preserve stdin modes and stream/exit-code behavior. Test handlers independently and cover keyboard behavior with Ink tests.

## Local monitoring

- Read [local monitoring](docs/local-monitoring.md) and [agent capabilities](docs/agent-capabilities.md) before you change hooks, the daemon or setup. Rely only on agent behavior marked Live there. When you need more, extend the lab in scripts/agent-probe first.
- `matka-cli hook` must exit 0 and print nothing, except in reply to an exact Matka command or to pass on an answer or a message that was given under [remote answers](docs/remote-answers.md). Never let it decide anything itself, use the network, or wait for a session without that consent. It is dispatched in main.ts and is not in the command registry.
- Reduce payloads to metadata in packages/adapters, before they reach the socket. Never add a field for prompts, commands, output, paths or transcripts to events. Only a question of a session with remote answers may carry what it asks about.
- Tracking needs an explicit choice of one session. Never infer it from a directory, recent activity or text around a command. New, resumed and ambiguous sessions start untracked. `matka-cli run` and `matka-cli resume` are such a choice, and so is `matka-cli launch allow` for what is started under it, once the agent's own hook has confirmed the session. A conversation keeps one run: after a resumption it goes on there, with `tracking.resumed` first. That never brings back remote answers, messages or terminal upload.
- Keep packages/core/src/tracking free of I/O, and platform differences in apps/cli/src/local/transport.ts.
- Test setup only in disposable homes. Never edit Codex trust records or real agent settings.

## Adding an agent

- `sessionAgentSchema` names what the server can store and show. `agentKindSchema` names what this CLI can set up, start and track. An agent joins the second list only when the lab has proved it, and TypeScript then points to every place that needs it.
- Describe the agent in its adapter in packages/adapters: how it is found, started and resumed, where its hooks and skill belong, and what its events mean. Never test for one agent's name elsewhere if the adapter can say it.
- Record what was seen in `scripts/agent-probe/fixtures/capabilities.json`, with its evidence. `documented` and `seen` are not enough to offer anything.
- Never take a program for an agent because of its name alone. If there are different versions, let the person choose.

## Managed runs

- Read [managed runs](docs/managed-runs.md) before you change `apps/cli/src/runtime`. Only `tmux.ts` there may start tmux.
- Always use a private socket and no user settings. Pass arguments as an array, never through a shell or a tmux format. Never touch another tmux server.
- Connect a session to a run only through the agent's own start hook. If that is missing or in doubt, leave it untracked. Never guess from a folder, a process or the screen.
- Never type into a run, use its screen to decide anything, start it again, or change the agent's permissions.
- Never start a second daemon. Move one only while nothing depends on it.

## Terminal output

- Read [terminal output](docs/terminal-output.md) before you change `apps/cli/src/logs`, `packages/queue`, `apps/worker` or the batch contract.
- Keeping output and sending it are two choices for one run. Never derive them from tracking or sharing. Never record keys. Clean output before it reaches a file.
- Delete a machine's copy only after `batch_persisted`, or when consent ends. Say `persisted` only after PostgreSQL committed. Redis is never the record.
- Never change a batch after its first sending. Check consent, ownership and order again in the worker's transaction.
- Never put content in a log, a job's failure or a notification.
- Test with a real Redis and PostgreSQL, set in `MATKA_TEST_REDIS_URL` and `MATKA_TEST_DATABASE_URL`. Without them those tests are skipped.

## Connection to the server

- Read [the connection of a machine](docs/device-connection.md) before you change `apps/cli/src/link`, `apps/server/src/realtime`, the relay or the commands.
- The daemon sends and receives only over its one connection, which stays open while it runs. Never add HTTP calls, polling, a second socket, a listener or a reason to close it when idle.
- Decide who a machine is before the server says 101. Never put a token into an address, a subprotocol, a log or a status.
- Keep what matters in PostgreSQL or in the machine's SQLite before you send or confirm it. Check ownership, consent and expiry again at each step. Never read the database for a ping.
- Never repeat a command whose effect is unclear, and never let a late report change a final state.
- After changes, run the live lab for both agents and `node --expose-gc apps/server/test/live/link-load.ts`.

## Sharing with the server

- Read [sharing sessions](docs/event-ingestion.md) before you change `apps/cli/src/sync`, the ingestion contract or its service.
- Sharing needs its own explicit choice, for one tracked session. Never start it from login, setup, tracking, a prompt or an agent's shell. For sessions that are started from elsewhere, `matka-cli launch allow` is that choice. It does not turn on remote answers.
- Change what is sent only in packages/protocol/src/v1/ingestion.ts. When you do, also change what `matka-cli share` shows, and the table in the document. Never add free text, tool names or paths.
- Give an event its sequence only in the transaction that stores it. Delete it only after the server confirmed it, or when consent ends. If one is lost, end the run.
- Never put a token in the outbox, a log or an error. Never upload from `matka-cli hook`.
- After changes to hooks, the outbox or ingestion, run the live lab for both agents.

## Starting agents from elsewhere

- Read [remote launch](docs/remote-launch.md) before you change `apps/cli/src/launch`, `launch.service.ts` or the launch contract, [native commands](docs/native-commands.md) before you offer another command, and [subagents](docs/subagents.md) before you change who started whom.
- Only the owner allows it, on the machine, for named folders. A request is data: never add a field for a path, an argument, an environment variable, a program or a mode that asks less often.
- Write a request down before you act, and the run before you start it. Never start one again after a crash or without a clear result.
- Say `running` only after the agent's own hook named the session.
- Offer an agent, a command or a tree only with evidence of the live lab for it. Never replace a missing command with a prompt, a second session or keys. Never guess who started a subagent.

## Remote answers

- Read [remote answers](docs/remote-answers.md) before you change `apps/cli/src/remote`, interventions, the device socket or the live connection of pages.
- Each needs its own choice for one shared session, never made by an agent, setup or login. If anything is missing, late or broken, let the agent ask by itself.
- Use only channels that the live lab proved for that agent. Never type into a terminal, weaken an approval policy or repeat an unclear delivery. An answer or a message never starts a session. Only [a request to start one](docs/remote-launch.md) does.
- Announce every change with `publish()` in its transaction. Signals carry only IDs, and every read checks the rights again.
- Show terminal output as text only, never as HTML, and never use it to guess what an agent does.
- Offer approval only when the person sees everything. Store an answer before anyone hears of it. The first one wins.
- Never report more than is known. An answer that was passed on is not an action that was done.
- Never put a token in an address, or a question or an answer in a log or a page signal.
- Run the affected families with `pnpm test:matka:gate --family NAME`, and those of managed runs, output, connections and messages with `pnpm test:extension:gate --family NAME`. Then run the live lab. See the [test plan](docs/testing/test-plan.md).

## Phone app

- Read [its README](apps/mobile/README.md) and the [decisions](docs/design/mobile-ux.md) before you change `apps/mobile` or `packages/client`. A change in `packages/client` also changes the dashboard, so run the tests of both.
- Keep rules on the server. The app shows only what the server confirmed, never an assumed result, and never keeps an answer to send later.
- Keep everything of a person below `AccountProvider`, whose key is their account ID. Only Clerk's tokens may be stored, and only in the encrypted store.
- Open nothing in the background. Pass `strictFetch` to everything that sends a token.
- Hermes lacks parts of `Intl`, which Jest does not notice. Try new language features on a device.
- After changes to sign-in, the live connection or answers, run the phone lab. Build the app before you start the emulator, since both together can use up the memory.

## Connected agents (MCP)

- Read [connected agents](docs/mcp/README.md) before you change `packages/mcp`, connections, messages or `/mcp`.
- Keep decisions out of `packages/mcp`. Tools call `McpService`, which uses the dashboard's services. Give every new tool and procedure a row in the [parity table](docs/mcp/api-parity.md).
- Limit every query with `readableRun` or `readableDevice`, and check the connection again in the transaction that changes something. Lock in this order: connection, device, session, question or message.
- Never accept a session token, a device token or a caller's claim about its own session. Never let an agent widen its access or give consent.
- Say only what is known. Stored is not delivered, and fetched is not read.
- After changes run `pnpm test:mcp:gate --family NAME` as well as the core gate for shared services.

## Backend architecture

This structure is mandatory for all backend work. Read [backend architecture](docs/backend-architecture.md) before you add or change an endpoint.

- Follow controller or tRPC procedure → service → model → schema. Never skip a layer or import upwards. ESLint enforces the main boundaries, so do not disable those rules.
- **Routes** declare paths, middleware order, validators and controllers, and nothing else. **Controllers** read validated input and the verified principal, call a service and return the response. They never use the database or build error responses.
- **Services** own business rules, ownership checks and transactions. They know nothing about Hono, tRPC or HTTP status codes. **Models** hold every Drizzle query, take the database or the service's transaction as their first argument, scope by owner, and never open a transaction.
- Wrap every asynchronous HTTP controller in `asyncHandler`. Throw `AppError` from @matka/core for expected failures, and let anything else reach the global handler. Only `error.middleware.ts` in apps/server and in packages/trpc translate errors.
- Create the logger once in `bootstrap.ts` and pass it on. Use fixed event names and the allowlisted metadata of @matka/logger. Never log URLs, queries, headers, bodies, codes, tokens or error messages, and never use `console`. Morgan writes the only access log.
- Name files by role: `device.controller.ts`, `device.routes.ts`, `device-auth.middleware.ts`, `device.service.ts`, `device.model.ts`, `device.router.ts`. Do not add empty files or layers for later.
- Keep Hono. Do not add Express, a second logger or a universal response envelope. `http-contract.integration.test.ts` records the public API, so a changed snapshot is an API change.

## Authentication

- Keep Clerk session tokens and Matka device tokens separate. Take the owner from the verified principal, never from input. See [device authentication](docs/device-authentication.md).
- Inject identity only through `createAuthRuntime` in tests. Do not add a runtime bypass.
- Lock in this order: authorization requests, device, credentials, sessions.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

When the user types `/graphify`, use the installed graphify skill or instructions before doing anything else.

Rules:

- When graphify-out/graph.json exists, use the graph before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. For a precise structural lookup, run a terse `file:line` command — `graphify def NAME`, `graphify callers NAME` / `graphify callees NAME` (add `--depth 3` for callers of callers), `graphify chain FROM TO`, `graphify importers FILE`, `graphify tests NAME`, or `graphify outline FILE`; `callers` already cross-checks with rg, so do not grep again to confirm. Use `graphify query "<question>"` for a broad question about how a feature spans files. Read raw files only for the lines these commands point to. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. When the answer is under a Markdown heading, `graphify section "<heading>"` prints that section's text, so the .md need not be opened. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- Dirty graphify-out/ files are expected after hooks or incremental updates; dirty graph files are not a reason to skip graphify. Only skip graphify if the task is about stale or incorrect graph output, or the user explicitly says not to use it.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.

- Matka: run `graphify update . --code-only` after code edits (no API key). Use `graphify . --code-only` for a full rebuild.

### Fallback when graphify is not enough

After at least one graphify command for the user prompt, you may use Read/Grep/Glob/Cursor search only if:

- graphify returned no relevant nodes, or
- you need exact line text, literals, comments, or config values the graph does not store, or
- the user named a specific file path.

Do not run a repo-wide grep or read whole files before trying graphify `def`, `callers`, `query --budget 1200`, or `outline FILE`.
