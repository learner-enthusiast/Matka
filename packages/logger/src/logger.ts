import { createLogger as createWinston, format, transports } from "winston";
import { safeMetadata, type LogMetadata } from "./redaction.ts";

/** Fixed names, so a message can never be built from request data. */
export type LogEvent =
  | "authentication disabled"
  | "listening"
  | "invalid configuration"
  | "listener failed"
  | "http request"
  | "request failed"
  | "events ingested"
  | "queue disabled"
  | "batch processed"
  | "batch failed"
  | "command failed"
  | "worker ready"
  | "run ended"
  | "run continued"
  | "launch reported"
  | "intervention registered"
  | "intervention reported"
  | "messages retrieved"
  | "mcp tool called"
  | "remote answers changed"
  | "device connected"
  | "device refused"
  | "device disconnected"
  | "device socket failed"
  | "page connected"
  | "page refused"
  | "page disconnected"
  | "page socket failed"
  | "sweep failed"
  | "stopping"
  | "shutdown failed"
  | "database connecting"
  | "database connected"
  | "database connection failed"
  | "database pool error"
  | "database closing"
  | "database startup failed";

export const logLevels = ["error", "warn", "info", "debug"] as const;
export type LogLevel = (typeof logLevels)[number];

export type Logger = Record<
  LogLevel,
  (event: LogEvent, metadata?: LogMetadata) => void
>;

export type LoggerOptions = {
  service: string;
  level?: LogLevel;
  /** Replaces stdout. Used to capture output in tests. */
  stream?: NodeJS.WritableStream;
};

/** Create one per process, where the application is composed. */
export function createLogger({
  service,
  level = "info",
  stream,
}: LoggerOptions): Logger {
  const winston = createWinston({
    level,
    levels: { error: 0, warn: 1, info: 2, debug: 3 },
    format: format.combine(
      format.timestamp(),
      format.printf(({ timestamp, level, message, metadata }) =>
        JSON.stringify({
          timestamp,
          level,
          service,
          event: message,
          ...safeMetadata(metadata),
        }),
      ),
    ),
    // One predictable stream for every level. Uncaught exceptions keep Node's
    // default behavior, so Winston installs no process handlers.
    transports: [
      stream
        ? new transports.Stream({ stream, eol: "\n" })
        : new transports.Console({ eol: "\n" }),
    ],
  });
  const at =
    (name: LogLevel) =>
    (event: LogEvent, metadata: LogMetadata = {}) => {
      winston.log({ level: name, message: event, metadata });
    };
  return {
    error: at("error"),
    warn: at("warn"),
    info: at("info"),
    debug: at("debug"),
  };
}
