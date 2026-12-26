import { toAppError, type AppError, type ErrorCode } from "@matka/core";
import { TRPCError } from "@trpc/server";
import { t } from "../trpc.ts";

const codes: Record<ErrorCode, TRPCError["code"]> = {
  VALIDATION_ERROR: "BAD_REQUEST",
  UNAUTHENTICATED: "UNAUTHORIZED",
  FORBIDDEN: "FORBIDDEN",
  DEVICE_NOT_FOUND: "NOT_FOUND",
  NOT_FOUND: "NOT_FOUND",
  CONFLICT: "CONFLICT",
  PAYLOAD_TOO_LARGE: "PAYLOAD_TOO_LARGE",
  RATE_LIMITED: "TOO_MANY_REQUESTS",
  AUTH_UNAVAILABLE: "SERVICE_UNAVAILABLE",
  UNAVAILABLE: "SERVICE_UNAVAILABLE",
  INTERNAL_ERROR: "INTERNAL_SERVER_ERROR",
};

export const toTrpcError = (error: AppError) =>
  new TRPCError({
    code: codes[error.code],
    message: error.message,
    cause: error,
  });

/** The only place where application errors become tRPC errors. */
export const mapErrors = t.middleware(async ({ next }) => {
  const result = await next();
  // tRPC wraps whatever a procedure throws and keeps the original as `cause`.
  if (!result.ok && result.error.cause) {
    const error = toAppError(result.error.cause);
    if (error.code !== "INTERNAL_ERROR") throw toTrpcError(error);
  }
  return result;
});
