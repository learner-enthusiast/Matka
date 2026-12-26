import { Redis } from "ioredis";
import { z } from "zod";

export const redisUrlSchema = z
  .url({ protocol: /^rediss?$/u })
  // Jobs contain what people agreed to send, so an open Redis is refused.
  .refine(
    (value) => URL.canParse(value) && new URL(value).password !== "",
    "Redis needs a password",
  );

/** Fails at once instead of collecting work in this process. */
export const producerConnection = (url: string) =>
  quiet(
    new Redis(url, {
      ...{ maxRetriesPerRequest: 1, enableOfflineQueue: false },
      ...{ connectTimeout: 3_000, commandTimeout: 3_000 },
      retryStrategy: (attempt) => Math.min(attempt * 200, 3_000),
    }),
  );
/** Waits for Redis to come back, as workers should. */
export const workerConnection = (url: string) =>
  quiet(
    new Redis(url, {
      maxRetriesPerRequest: null,
      retryStrategy: (attempt) => Math.min(attempt * 200, 3_000),
    }),
  );
/** Without a listener an outage would end the process. */
function quiet(redis: Redis) {
  redis.on("error", () => undefined);
  return redis;
}
