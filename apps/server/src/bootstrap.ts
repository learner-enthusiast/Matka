import type { Server } from "node:http";
import {
  connectDatabase,
  type ConnectDatabaseConfig,
  type DatabaseHandle,
} from "@matka/db";
import { createLogger, type Logger } from "@matka/logger";
import { BatchProducer } from "@matka/queue";
import { createApp } from "./app.ts";
import { createAuthRuntime } from "./auth.ts";
import {
  createClerkOAuthClients,
  createClerkOAuthVerifier,
  createClerkVerifier,
} from "./clerk.ts";
import { parseConfig, type ServerConfig } from "./config.ts";
import { createHttpServer } from "./http-server.ts";
import { attachDeviceSocket } from "./realtime/device-socket.ts";
import { attachLiveSocket } from "./realtime/live-socket.ts";
import { listenToOthers } from "./realtime/notices.ts";
import { startSweeper } from "./realtime/sweeper.ts";

export type ServerRuntimeDeps = {
  connectDatabase: (config: ConnectDatabaseConfig) => Promise<DatabaseHandle>;
  /** Replaces the process logger. Used to capture output in tests. */
  logger?: Logger;
};

const defaultDeps: ServerRuntimeDeps = { connectDatabase };

export async function startServer(
  env: NodeJS.ProcessEnv,
  deps: ServerRuntimeDeps = defaultDeps,
): Promise<void> {
  const parsed = parseConfig(env);
  const logger =
    deps.logger ??
    createLogger({
      service: "matka-server",
      level: parsed.data?.LOG_LEVEL ?? "info",
    });
  if (!parsed.success) {
    logger.error("invalid configuration");
    process.exitCode = 1;
    return;
  }
  const config = parsed.data;

  let database: DatabaseHandle | undefined;
  try {
    database = await deps.connectDatabase({
      connectionString: config.DATABASE_URL,
      maxRetries: config.DB_MAX_RETRIES,
      retryDelayMs: config.DB_RETRY_DELAY_MS,
      logger: {
        log(event, metadata) {
          const failed =
            event === "database connection failed" ||
            event === "database pool error";
          logger[failed ? "warn" : "info"](event, metadata);
        },
      },
    });
  } catch {
    logger.error("database startup failed");
    process.exitCode = 1;
    return;
  }

  if (!config.auth) logger.warn("authentication disabled");
  const mcpUrl = config.auth?.mcpUrl;
  const queue =
    config.auth && config.REDIS_URL
      ? new BatchProducer({ url: config.REDIS_URL })
      : undefined;
  if (config.auth && !queue) logger.warn("queue disabled");
  const auth =
    config.auth &&
    createAuthRuntime({
      queue,
      db: database.db,
      verifier: createClerkVerifier(config.auth),
      webOrigins: config.auth.webOrigins,
      device: config.auth.device,
      mcp: mcpUrl
        ? {
            resource: mcpUrl,
            issuer: config.auth.clerk.issuer,
            verifier: createClerkOAuthVerifier(config.auth, mcpUrl),
            clients: createClerkOAuthClients(config.auth),
          }
        : undefined,
    });
  const listening = auth && listenToOthers(config.DATABASE_URL, auth);
  const httpServer = createHttpServer(createApp({ auth, logger }), logger);
  const sockets = auth && attachDeviceSocket(httpServer, auth, logger);
  const pages = auth && attachLiveSocket(httpServer, auth, logger);
  const sweeper =
    auth &&
    startSweeper([auth.interventions, auth.messages, auth.launches], logger);
  attachShutdown(httpServer, database, logger, async () => {
    pages?.close();
    sockets?.close();
    await sweeper?.stop();
    await listening?.close();
    await queue?.close();
  });
  try {
    await listen(httpServer, config, logger);
  } catch {
    pages?.close();
    sockets?.close();
    await sweeper?.stop();
    await listening?.close();
    await queue?.close();
    await database.close();
  }
}

function listen(
  server: Server,
  config: ServerConfig,
  logger: Logger,
): Promise<void> {
  return new Promise((resolve, reject) => {
    server.once("error", () => {
      logger.error("listener failed");
      process.exitCode = 1;
      reject(new Error("listener failed"));
    });
    server.listen(config.PORT, config.HOST, () => {
      const address = server.address();
      if (address && typeof address !== "string") {
        logger.info("listening", { port: address.port });
      }
      resolve();
    });
  });
}

function attachShutdown(
  server: Server,
  database: DatabaseHandle,
  logger: Logger,
  stopRealtime: () => Promise<void>,
) {
  let stopping = false;

  async function stop() {
    if (stopping) return;
    stopping = true;
    logger.info("stopping");
    const deadline = setTimeout(() => {
      logger.error("shutdown failed");
      process.exit(1);
    }, 5000);
    deadline.unref();

    await stopRealtime();
    await new Promise<void>((resolve) => {
      // Live streams would otherwise hold the server open.
      setTimeout(() => {
        server.closeAllConnections();
      }, 1_000).unref();
      server.close((error) => {
        clearTimeout(deadline);
        if (error) {
          logger.error("shutdown failed");
          process.exitCode = 1;
        }
        resolve();
      });
    });

    await database.close();
  }

  server.on("error", () => {
    if (server.listening) {
      void stop();
    }
  });

  process.on("SIGINT", () => void stop());
  process.on("SIGTERM", () => void stop());
}
