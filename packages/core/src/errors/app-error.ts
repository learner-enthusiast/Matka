import { errorMessages, type ErrorCode } from "./error-codes.ts";

export type AppErrorOptions = {
  /** Replaces the default message. Clients see it, so it must be safe. */
  publicMessage?: string;
  /** The original failure. Never sent to clients. */
  cause?: unknown;
  /** Diagnostic context for code that catches the error. Never sent. */
  metadata?: Readonly<Record<string, string | number | boolean>>;
};

/** A classified failure that knows nothing about HTTP or tRPC. */
export class AppError extends Error {
  override readonly name = "AppError";
  readonly code: ErrorCode;
  readonly metadata: AppErrorOptions["metadata"];

  constructor(code: ErrorCode, options: AppErrorOptions = {}) {
    super(
      options.publicMessage ?? errorMessages[code],
      "cause" in options ? { cause: options.cause } : undefined,
    );
    this.code = code;
    this.metadata = options.metadata;
  }
}

/** The network, or PostgreSQL while it stops, starts or is full. */
const outage =
  /^(?:ECONN(?:REFUSED|RESET|ABORTED)|EPIPE|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH|ENOTFOUND|EAI_AGAIN|08\w{3}|57P0[1-3]|53300)$/u;
/** Said by the PostgreSQL driver without a code. */
const lost =
  /^(?:Connection terminated|timeout exceeded when trying to connect|Client has encountered a connection error)/u;

/** Whether something this server depends on is away. It is not a fault here. */
function isOutage(error: unknown): boolean {
  let current = error;
  for (let depth = 0; depth < 5 && current instanceof Error; depth++) {
    if (
      "code" in current &&
      typeof current.code === "string" &&
      outage.test(current.code)
    )
      return true;
    if (lost.test(current.message)) return true;
    current = current.cause;
  }
  return false;
}

/**
 * Anything not raised on purpose becomes an INTERNAL_ERROR with a cause, or
 * UNAVAILABLE when trying again later can help.
 */
export function toAppError(error: unknown): AppError {
  return error instanceof AppError
    ? error
    : new AppError(isOutage(error) ? "UNAVAILABLE" : "INTERNAL_ERROR", {
        cause: error,
      });
}

/** Failures that nobody chose. Their cause belongs in the log. */
export const isUnexpected = ({ code }: AppError) =>
  code === "INTERNAL_ERROR" || code === "UNAVAILABLE";
