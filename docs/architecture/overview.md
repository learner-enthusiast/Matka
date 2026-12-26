# Matka architecture

## Implemented

The [reference monorepo](https://github.com/piyushgarg-dev/trpc-monorepo) informed the apps and packages split, service ownership and separate tRPC entry points. Matka has one API process. Hono GET /health and the public tRPC health query both call packages/services. Before listening, apps/server connects to PostgreSQL through @matka/db (pg pool, Drizzle instance, bounded retries, graceful pool close on shutdown). Structured logs never include DATABASE_URL. packages/logger wraps Winston and accepts only fixed events and allowlisted metadata, and Morgan supplies one access record per request. packages/core holds the application errors. The layers and their rules are in [backend architecture](../backend-architecture.md). The Next client imports only @matka/trpc/client. Its router import is type-only. The Tauri host has no API dependency.

People authenticate with Clerk and machines with Matka device tokens. packages/protocol holds the client-safe contracts shared by server, web and CLI. packages/services/auth holds pairing, device and user logic and is server-only. apps/server verifies Clerk tokens, serves /v1 to machines and passes owner-scoped services to packages/trpc. See [device authentication](../device-authentication.md).

Local monitoring runs entirely on the machine. The agents call `matka hook`, which uses packages/adapters to reduce a payload to metadata and sends it over a user-only Unix socket to `matka daemon`. The daemon keeps the pure state machine from packages/core (`@matka/core/tracking`) in memory, and the CLI reads it through the same socket. packages/protocol has the schemas for both directions. Tracking is chosen per session and is separate from pairing. Of the workspace packages, the CLI may import only packages/protocol, packages/adapters and `@matka/core/tracking`. See [local monitoring](../local-monitoring.md).

A tracked session can be shared, which is a second, separate choice. The daemon then stores its events in a SQLite outbox and sends them in batches with the device token. The server commits each batch in one PostgreSQL transaction and confirms it afterwards. There is no public daemon endpoint. See [sharing sessions](../event-ingestion.md).

A shared session can take answers from the dashboard, a third choice. The daemon registers what the agent asks over HTTP. PostgreSQL holds the question, the first answer and its outcome. The machine opens one outbound WebSocket while something can be answered, and for 60 seconds afterwards. The dashboard reads snapshots through tRPC and hears of changes through SSE, which carries only IDs. These signals are in memory, so there must be exactly one server process. See [remote answers](../remote-answers.md).

The phone app in apps/mobile is a second client of the same tRPC procedures and page stream, with no rules of its own. packages/client holds what both clients share: reading and reading again, the stream, and the words for each state. The app signs in with Clerk, which the server accepts only when [turned on](../device-authentication.md#phone-app). It keeps one stream while it is on screen and none in the background.

The [pnpm workspace](https://pnpm.io/workspaces) uses isolated dependencies and [Turbo tasks](https://turborepo.com/docs/crafting-your-repository/configuring-tasks) with dependency builds. TypeScript 5.9.3 (6.0.3 in mobile), Turbo 2.11.17, Vitest 4.1.12 and Jest Expo 58.0.18 were tested. [Expo monorepo support](https://docs.expo.dev/guides/monorepos/) handles Metro with SDK 58.1.5, React Native 0.88.2 and React 19.3.0. Desktop uses Tauri 2.13.1 and Vite 8.4.5. Desktop and [Next.js](https://nextjs.org/docs/app/getting-started/installation) 16.5.3 use React 19.3.1. Hono 4.13.28, tRPC 11.37.2 and Zod 4.6.7 serve health. CI uses [setup-node](https://github.com/actions/setup-node) and [pnpm setup](https://github.com/pnpm/action-setup).

## Planned

Background phones will receive minimal push notifications.
