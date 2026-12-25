# Matka architecture

## Implemented

The [reference monorepo](https://github.com/piyushgarg-dev/trpc-monorepo) informed the apps and packages split, service ownership and separate tRPC entry points. Matka has one API process. Hono GET /health and the public tRPC health query both call packages/services. Before listening, apps/server connects to PostgreSQL through @matka/db (pg pool, Drizzle instance, bounded retries, graceful pool close on shutdown). Structured logs never include DATABASE_URL. packages/logger wraps Winston and accepts only fixed events and allowlisted metadata, and Morgan supplies one access record per request. packages/core holds the application errors. The layers and their rules are in [backend architecture](../backend-architecture.md). The Next client imports only @matka/trpc/client. Its router import is type-only. The Tauri host and Expo app have no API dependency.

People authenticate with Clerk and machines with Matka device tokens. packages/protocol holds the client-safe contracts shared by server, web and CLI. packages/services/auth holds pairing, device and user logic and is server-only. apps/server verifies Clerk tokens, serves /v1 to machines and passes owner-scoped services to packages/trpc. The CLI depends on packages/protocol only. See [device authentication](../device-authentication.md).

The [pnpm workspace](https://pnpm.io/workspaces) uses isolated dependencies and [Turbo tasks](https://turborepo.com/docs/crafting-your-repository/configuring-tasks) with dependency builds. TypeScript 5.9.3 (6.0.3 in mobile), Turbo 2.11.17, Vitest 4.1.12 and Jest Expo 58.0.18 were tested. [Expo monorepo support](https://docs.expo.dev/guides/monorepos/) handles Metro with SDK 58.1.5, React Native 0.88.2 and React 19.3.0. Desktop uses Tauri 2.13.1 and Vite 8.4.5. Desktop and [Next.js](https://nextjs.org/docs/app/getting-started/installation) 16.5.3 use React 19.3.1. Hono 4.13.28, tRPC 11.37.2 and Zod 4.6.7 serve health. CI uses [setup-node](https://github.com/actions/setup-node) and [pnpm setup](https://github.com/pnpm/action-setup).

## Planned

The daemon will batch ordinary events over HTTPS and submit permission requests immediately. Standard mode will share one outbound WebSocket per device while eligible requests wait, with a proposed 60-second cooldown after the last waiter resolves. PostgreSQL will retain decisions for reconciliation. Dashboards will use snapshots and SSE. Background phones will receive minimal push notifications.
