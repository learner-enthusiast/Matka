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

/** Anything not raised on purpose becomes an INTERNAL_ERROR with a cause. */
export function toAppError(error: unknown): AppError {
  return error instanceof AppError
    ? error
    : new AppError("INTERNAL_ERROR", { cause: error });
}
