import { AppError } from "@matka/core";
import type { MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { z } from "zod";
import type { AppEnv } from "../types.ts";

export type JsonInput<T> = { in: { json: T }; out: { json: T } };

/** `except` names paths that set their own limits later. */
export function maxBodySize(
  maxSize: number,
  except: readonly string[] = [],
): MiddlewareHandler<AppEnv> {
  const limit: MiddlewareHandler<AppEnv> = bodyLimit({
    maxSize,
    onError: (c) => {
      // The rest is never read, so the connection cannot be used again. A
      // client that is not told loses its next request.
      c.header("Connection", "close");
      throw new AppError("PAYLOAD_TOO_LARGE");
    },
  });
  return (c, next) => (except.includes(c.req.path) ? next() : limit(c, next));
}

/**
 * Requires a JSON body matching the schema. A wrong content type, malformed
 * JSON and a schema mismatch all give the same answer.
 */
export function validateJson<Output extends object>(
  schema: z.ZodType<Output>,
): MiddlewareHandler<AppEnv, string, JsonInput<Output>> {
  return async (c, next) => {
    const type = c.req.header("content-type")?.split(";")[0]?.trim();
    if (type?.toLowerCase() !== "application/json")
      throw new AppError("VALIDATION_ERROR");
    let body: unknown;
    try {
      body = await c.req.json();
    } catch (error) {
      if (error instanceof SyntaxError) throw new AppError("VALIDATION_ERROR");
      throw error;
    }
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw new AppError("VALIDATION_ERROR");
    c.req.addValidatedData("json", parsed.data);
    await next();
  };
}
