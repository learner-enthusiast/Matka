type Event =
  | "listening"
  | "invalid configuration"
  | "listener failed"
  | "request failed"
  | "stopping"
  | "shutdown failed"
  | "database connecting"
  | "database connected"
  | "database connection failed"
  | "database pool error"
  | "database closing"
  | "database startup failed";
type Metadata = { port?: number; attempt?: number; maxRetries?: number };
export function log(event: Event, metadata: Metadata = {}) {
  const { port, attempt, maxRetries } = metadata;
  const safePort =
    typeof port === "number" &&
    Number.isInteger(port) &&
    port > 0 &&
    port <= 65535
      ? port
      : undefined;
  const safeAttempt =
    typeof attempt === "number" && Number.isInteger(attempt) && attempt > 0
      ? attempt
      : undefined;
  const safeMaxRetries =
    typeof maxRetries === "number" &&
    Number.isInteger(maxRetries) &&
    maxRetries > 0
      ? maxRetries
      : undefined;
  const payload: {
    event: Event;
    port?: number;
    attempt?: number;
    maxRetries?: number;
  } = { event };
  if (safePort !== undefined) payload.port = safePort;
  if (safeAttempt !== undefined) payload.attempt = safeAttempt;
  if (safeMaxRetries !== undefined) payload.maxRetries = safeMaxRetries;
  process.stdout.write(JSON.stringify(payload) + "\n");
}
