/**
 * Every failure the application raises on purpose, with its public message.
 * Expected pairing outcomes (denied, expired, already decided) are part of the
 * protocol and are returned as values, not raised.
 */
export const errorMessages = {
  VALIDATION_ERROR: "Invalid request",
  UNAUTHENTICATED: "Sign in required",
  FORBIDDEN: "Not allowed",
  DEVICE_NOT_FOUND: "Device not found",
  NOT_FOUND: "Not found",
  CONFLICT: "This conflicts with the current state",
  PAYLOAD_TOO_LARGE: "Request too large",
  RATE_LIMITED: "Too many attempts",
  AUTH_UNAVAILABLE: "Authentication is not configured",
  UNAVAILABLE: "Temporarily unavailable",
  INTERNAL_ERROR: "Internal server error",
} as const;

export type ErrorCode = keyof typeof errorMessages;
