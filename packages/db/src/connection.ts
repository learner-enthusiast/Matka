import pg from "pg";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import * as schema from "./schema/index.ts";

const { Pool } = pg;

export type DatabaseLogEvent =
  | "database connecting"
  | "database connected"
  | "database connection failed"
  | "database pool error"
  | "database closing";

export type DatabaseLogger = {
  log(
    event: DatabaseLogEvent,
    metadata?: { attempt?: number; maxRetries?: number },
  ): void;
};

export type ConnectDatabaseConfig = {
  connectionString: string;
  maxRetries?: number;
  retryDelayMs?: number;
  /** The most connections that this process opens. */
  poolSize?: number;
  logger?: DatabaseLogger;
  sleep?: (ms: number) => Promise<void>;
  createPool?: (options: pg.PoolConfig) => pg.Pool;
};

export type MatkaDatabase = NodePgDatabase<typeof schema>;

export type DatabaseHandle = {
  db: MatkaDatabase;
  pool: pg.Pool;
  close: () => Promise<void>;
};

function validateRetryConfig(maxRetries: number, retryDelayMs: number): void {
  if (!Number.isInteger(maxRetries) || maxRetries < 1) {
    throw new Error("maxRetries must be a positive integer");
  }
  if (!Number.isInteger(retryDelayMs) || retryDelayMs < 0) {
    throw new Error("retryDelayMs must be a non-negative integer");
  }
}

function poolOptions(connectionString: string, max = 10): pg.PoolConfig {
  return {
    connectionString,
    max,
    // A new connection to a database far away takes seconds. Hosted ones that
    // sleep do so after five minutes, so ours ends before that.
    idleTimeoutMillis: 240_000,
    keepAlive: true,
    connectionTimeoutMillis: 5_000,
    query_timeout: 5_000,
  };
}

export async function connectDatabase(
  config: ConnectDatabaseConfig,
): Promise<DatabaseHandle> {
  if (!config.connectionString.trim()) {
    throw new Error("connectionString is required");
  }
  const maxRetries = config.maxRetries ?? 5;
  const retryDelayMs = config.retryDelayMs ?? 2000;
  validateRetryConfig(maxRetries, retryDelayMs);

  const logger = config.logger ?? { log: () => undefined };
  const sleep =
    config.sleep ??
    ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)));
  const createPool =
    config.createPool ?? ((options: pg.PoolConfig) => new Pool(options));

  const pool = createPool(
    poolOptions(config.connectionString, config.poolSize),
  );
  pool.on("error", () => {
    logger.log("database pool error");
  });
  // The pool only watches idle connections. One that breaks while it is used
  // would end the process. Its query fails anyway, and that is handled there.
  pool.on("connect", (client) => {
    client.on("error", () => undefined);
  });

  let closed = false;
  const close = async (): Promise<void> => {
    if (closed) return;
    closed = true;
    logger.log("database closing");
    await pool.end();
  };

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    logger.log("database connecting", { attempt, maxRetries });
    try {
      const client = await pool.connect();
      try {
        await client.query("SELECT 1");
      } finally {
        client.release();
      }
      logger.log("database connected", { attempt, maxRetries });
      const db = drizzle(pool, { schema });
      return { db, pool, close };
    } catch {
      logger.log("database connection failed", { attempt, maxRetries });
      if (attempt < maxRetries) {
        await sleep(retryDelayMs);
      }
    }
  }

  try {
    await pool.end();
  } catch {
    /* pool may already be broken */
  }
  throw new Error(
    `Database connection failed after ${String(maxRetries)} attempts`,
  );
}
