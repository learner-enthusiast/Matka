import { resolve } from "node:path";
import { loadEnvFile } from "node:process";
import { connectDatabase } from "@matka/db";
import { createLogger, describeError } from "@matka/logger";
import { configSchema } from "./config.ts";
import { startWorker } from "./worker.ts";

try {
  loadEnvFile(resolve(import.meta.dirname, "../../../.env"));
} catch (error) {
  if (!(error instanceof Error && "code" in error && error.code === "ENOENT"))
    throw error;
}

const service = "matka-worker";
const parsed = configSchema.safeParse(process.env);
if (!parsed.success) {
  // Only the names, because a value may be a password.
  createLogger({ service }).error("invalid configuration");
  for (const { path } of parsed.error.issues)
    console.error(`Check ${path.join(".")}`);
  process.exitCode = 1;
} else {
  const { databaseUrl, redisUrl, logLevel, connections, concurrency } =
    parsed.data;
  const logger = createLogger({ service, level: logLevel });
  try {
    const database = await connectDatabase({
      ...{ connectionString: databaseUrl, poolSize: connections },
      logger: { log: (event, metadata) => logger.info(event, metadata) },
    });
    const worker = startWorker({
      ...{ db: database.db, logger, redisUrl, concurrency },
      connectionString: databaseUrl,
    });
    let stopping = false;
    const stop = () => {
      // A second signal stops waiting. Unfinished jobs are taken up again.
      if (stopping) process.exit(1);
      stopping = true;
      logger.info("stopping");
      void worker
        .close()
        .then(() => database.close())
        .catch((error: unknown) => {
          logger.error("shutdown failed", describeError(error));
          process.exitCode = 1;
        });
    };
    process.on("SIGTERM", stop);
    process.on("SIGINT", stop);
    await worker.ready();
    logger.info("worker ready");
  } catch (error) {
    logger.error("database startup failed", describeError(error));
    process.exitCode = 1;
  }
}
