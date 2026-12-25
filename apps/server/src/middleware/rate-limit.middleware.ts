import { AppError } from "@matka/core";
import { RateLimiter } from "@matka/services/auth";
import type { Context, MiddlewareHandler } from "hono";
import type { AppEnv, DeviceEnv } from "../types.ts";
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
    if (applies(c)) check(c, limiter, clientIp(c));
    await next();
  };
}

/** Allows `limit` requests per minute from each verified device. */
export function rateLimitDevice(limit: number): MiddlewareHandler<DeviceEnv> {
  const limiter = new RateLimiter(limit, MINUTE);
  return async (c, next) => {
    check(c, limiter, c.get("device").deviceId);
    await next();
  };
}

function check(
  c: { header: (name: string, value: string) => void },
  limiter: RateLimiter,
  key: string,
) {
  const retryAfter = limiter.attempt(key);
  if (!retryAfter) return;
  c.header("Retry-After", String(retryAfter));
  throw new AppError("RATE_LIMITED");
}
