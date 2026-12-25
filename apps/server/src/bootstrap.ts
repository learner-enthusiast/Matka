import type { Server } from "node:http";
import {
  connectDatabase,
  type ConnectDatabaseConfig,
  type DatabaseHandle,
} from "@matka/db";
import { createLogger, type Logger } from "@matka/logger";
import { createApp } from "./app.ts";
import { createAuthRuntime } from "./auth.ts";
import { createClerkVerifier } from "./clerk.ts";
import { parseConfig, type ServerConfig } from "./config.ts";
import { createHttpServer } from "./http-server.ts";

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
  const auth =
    config.auth &&
    createAuthRuntime({
      db: database.db,
      verifier: createClerkVerifier(config.auth),
      webOrigins: config.auth.webOrigins,
      device: config.auth.device,
    });
  const httpServer = createHttpServer(createApp({ auth, logger }), logger);
  attachShutdown(httpServer, database, logger);
  try {
    await listen(httpServer, config, logger);
  } catch {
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

    await new Promise<void>((resolve) => {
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
