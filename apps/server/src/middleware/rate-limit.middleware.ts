import { AppError } from "@matka/core";
import { RateLimiter } from "@matka/services/auth";
import type { Context, MiddlewareHandler } from "hono";
import type { AppEnv } from "../types.ts";
import type { ClientIp } from "../utils/client-ip.ts";

const MINUTE = 60_000;

/** Allows `limit` requests per minute from each address. */
export function rateLimit(
  limit: number,
  clientIp: ClientIp,
  applies: (c: Context<AppEnv>) => boolean = () => true,
): MiddlewareHandler<AppEnv> {
  const limiter = new RateLimiter(limit, MINUTE);
  return async (c, next) => {
    const retryAfter = applies(c) ? limiter.attempt(clientIp(c)) : 0;
    if (retryAfter) {
      c.header("Retry-After", String(retryAfter));
      throw new AppError("RATE_LIMITED");
    }
    await next();
  };
}
