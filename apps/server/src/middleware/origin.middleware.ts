import { AppError } from "@matka/core";
import type { MiddlewareHandler } from "hono";
import { cors } from "hono/cors";
import type { AppEnv } from "../types.ts";

// Bearer tokens only: no cookies are read, and credentials stay disabled.
export const browserCors = (origins: readonly string[]) =>
  cors({
    origin: [...origins],
    allowMethods: ["GET", "POST", "OPTIONS"],
    allowHeaders: ["Authorization", "Content-Type"],
    maxAge: 600,
  });

/** Refuses other websites. Clients that are not browsers send no Origin. */
export function allowedOrigin(
  origins: readonly string[],
): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const origin = c.req.header("origin");
    if (origin !== undefined && !origins.includes(origin))
      throw new AppError("FORBIDDEN", { publicMessage: "Origin not allowed" });
    await next();
  };
}
