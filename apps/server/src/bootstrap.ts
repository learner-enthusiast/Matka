import { createAdaptorServer } from "@hono/node-server";
import {
  connectDatabase,
  type ConnectDatabaseConfig,
  type DatabaseHandle,
} from "@matka/db";
import { log } from "@matka/logger";
import { createApp } from "./app.ts";
import { parseConfig, type ServerConfig } from "./config.ts";

export type ServerRuntimeDeps = {
  connectDatabase: (config: ConnectDatabaseConfig) => Promise<DatabaseHandle>;
};

type HttpServer = ReturnType<typeof createAdaptorServer>;

const defaultDeps: ServerRuntimeDeps = { connectDatabase };

export async function startServer(
  env: NodeJS.ProcessEnv,
  deps: ServerRuntimeDeps = defaultDeps,
): Promise<void> {
  const parsed = parseConfig(env);
  if (!parsed.success) {
    log("invalid configuration");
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
          if (metadata) log(event, metadata);
          else log(event);
        },
      },
    });
  } catch {
    log("database startup failed");
    process.exitCode = 1;
    return;
  }

  const httpServer = createAdaptorServer({ fetch: createApp().fetch });
  attachShutdown(httpServer, database);
  try {
    await listen(httpServer, config);
  } catch {
    await database.close();
  }
}

function listen(server: HttpServer, config: ServerConfig): Promise<void> {
  return new Promise((resolve, reject) => {
    server.once("error", () => {
      log("listener failed");
      process.exitCode = 1;
      reject(new Error("listener failed"));
    });
    server.listen(config.PORT, config.HOST, () => {
      const address = server.address();
      if (address && typeof address !== "string") {
        log("listening", { port: address.port });
      }
      resolve();
    });
  });
}

function attachShutdown(server: HttpServer, database: DatabaseHandle) {
  let stopping = false;

  async function stop() {
    if (stopping) return;
    stopping = true;
    log("stopping");
    const deadline = setTimeout(() => {
      log("shutdown failed");
      process.exit(1);
    }, 5000);
    deadline.unref();

    await new Promise<void>((resolve) => {
      server.close((error) => {
        clearTimeout(deadline);
        if (error) {
          log("shutdown failed");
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
