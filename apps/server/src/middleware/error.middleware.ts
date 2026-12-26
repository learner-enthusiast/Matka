import {
  AppError,
  isUnexpected,
  toAppError,
  type ErrorCode,
} from "@matka/core";
import { describeError, type Logger } from "@matka/logger";
import type { ApiErrorCode } from "@matka/protocol";
import type { Context, ErrorHandler, NotFoundHandler } from "hono";
import { HTTPException } from "hono/http-exception";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { AppEnv } from "../types.ts";

/** Codes without an API code answer with the error's public message. */
const responses: Record<ErrorCode, [ContentfulStatusCode, ApiErrorCode?]> = {
  VALIDATION_ERROR: [400, "invalid_request"],
  UNAUTHENTICATED: [401, "unauthorized"],
  FORBIDDEN: [403],
  DEVICE_NOT_FOUND: [404],
  NOT_FOUND: [404],
  CONFLICT: [409],
  PAYLOAD_TOO_LARGE: [413, "payload_too_large"],
  RATE_LIMITED: [429, "rate_limited"],
  AUTH_UNAVAILABLE: [503, "auth_unavailable"],
  UNAVAILABLE: [503, "unavailable"],
  INTERNAL_ERROR: [500],
};
const frameworkCodes: Partial<Record<number, ErrorCode>> = {
  400: "VALIDATION_ERROR",
  401: "UNAUTHENTICATED",
  403: "FORBIDDEN",
  413: "PAYLOAD_TOO_LARGE",
  429: "RATE_LIMITED",
};

function classify(error: Error): AppError {
  if (error instanceof AppError) return error;
  // The exception's own message is not known to be safe, so it is dropped.
  const code =
    error instanceof HTTPException ? frameworkCodes[error.status] : undefined;
  return code ? new AppError(code, { cause: error }) : toAppError(error);
}

/** Records an unexpected failure once. The access log has expected ones. */
export function logUnexpected(
  logger: Logger,
  c: Pick<Context<AppEnv>, "req"> & { get(key: "requestId"): string },
  error: Error,
) {
  // Reading from a connection the client closed fails, which is not a fault.
  const level = c.req.raw.signal.aborted ? "debug" : "error";
  logger[level]("request failed", {
    requestId: c.get("requestId"),
    ...describeError(error),
  });
}

/** The only place that turns a failed HTTP request into a response. */
export function errorHandler(logger: Logger): ErrorHandler<AppEnv> {
  return (thrown, c) => {
    const error = classify(thrown);
    if (isUnexpected(error)) logUnexpected(logger, c, thrown);
    const [status, apiCode] = responses[error.code];
    return c.json({ error: apiCode ?? error.message }, status);
  };
}

export const notFoundHandler: NotFoundHandler<AppEnv> = (c) =>
  c.text("404 Not Found", 404);
