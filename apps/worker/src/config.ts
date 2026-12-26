import { logLevels } from "@matka/logger";
import { redisUrlSchema } from "@matka/queue";
import { z } from "zod";

const count = (fallback: number, max = 50) =>
  z.coerce.number().int().min(1).max(max).default(fallback);

export const configSchema = z
  .object({
    DATABASE_URL: z
      .string()
      .refine((value) => /^postgres(?:ql)?:\/\//u.test(value)),
    REDIS_URL: redisUrlSchema,
    LOG_LEVEL: z.enum(logLevels).default("info"),
    WORKER_COMMAND_CONCURRENCY: count(4),
    WORKER_CRITICAL_CONCURRENCY: count(2),
    WORKER_EVENTS_CONCURRENCY: count(3),
    WORKER_TERMINAL_CONCURRENCY: count(5),
    /** Never more connections than this, however much waits. */
    WORKER_DATABASE_CONNECTIONS: count(10, 100),
  })
  .transform((value) => ({
    databaseUrl: value.DATABASE_URL,
    redisUrl: value.REDIS_URL,
    logLevel: value.LOG_LEVEL,
    connections: value.WORKER_DATABASE_CONNECTIONS,
    concurrency: {
      commands: value.WORKER_COMMAND_CONCURRENCY,
      critical: value.WORKER_CRITICAL_CONCURRENCY,
      events: value.WORKER_EVENTS_CONCURRENCY,
      terminal: value.WORKER_TERMINAL_CONCURRENCY,
    },
  }));
export type WorkerConfig = z.output<typeof configSchema>;
