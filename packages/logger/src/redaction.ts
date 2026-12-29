import { basename } from "node:path";

/** Everything a log record may hold besides its event name. */
export type LogMetadata = {
  port?: number | undefined;
  attempt?: number | undefined;
  maxRetries?: number | undefined;
  requestId?: string | undefined;
  method?: string | undefined;
  /** A route pattern such as /v1/device/me. Never a requested URL. */
  route?: string | undefined;
  status?: number | undefined;
  durationMs?: number | undefined;
  contentLength?: number | undefined;
  aborted?: boolean | undefined;
  /** A shared run. Random, and useless without the owner's account. */
  runId?: string | undefined;
  /** A question to a person. Random as well. */
  interventionId?: string | undefined;
  launchId?: string | undefined;
  /** An agent that a person connected. Random as well. */
  connectionId?: string | undefined;
  /** One of the names of Matka's MCP tools. */
  tool?: string | undefined;
  /** A fixed word such as committed or gap. */
  outcome?: string | undefined;
  accepted?: number | undefined;
  duplicates?: number | undefined;
  errorName?: string | undefined;
  errorCode?: string | undefined;
  errorFrames?: readonly string[] | undefined;
};

const integer = (min: number, max: number) => (value: unknown) =>
  typeof value === "number" &&
  Number.isInteger(value) &&
  value >= min &&
  value <= max;
const matches = (pattern: RegExp) => (value: unknown) =>
  typeof value === "string" && pattern.test(value);

const uuid = matches(/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/u);
const errorName = matches(/^[A-Za-z]{1,64}$/u);
// SQLSTATE values and Node codes, such as 42P01 or ECONNREFUSED.
const errorCode = matches(/^[A-Z0-9_]{2,40}$/u);
const frame = matches(/^[\w.<>[\]$ #-]{1,120} \([\w.-]{1,80}:\d+:\d+\)$/u);

const rules: Record<keyof LogMetadata, (value: unknown) => boolean> = {
  port: integer(1, 65_535),
  attempt: integer(1, 1_000),
  maxRetries: integer(1, 1_000),
  requestId: uuid,
  runId: uuid,
  interventionId: uuid,
  launchId: uuid,
  connectionId: uuid,
  tool: matches(/^[a-z_]{1,40}$/u),
  outcome: matches(/^[a-z_]{1,32}$/u),
  accepted: integer(0, 1_000),
  duplicates: integer(0, 1_000),
  method: matches(/^[A-Z]{3,10}$/u),
  route: matches(/^(?:unmatched|\/[\w/:.*-]{0,80})$/u),
  status: integer(100, 599),
  durationMs: (value) =>
    typeof value === "number" && Number.isFinite(value) && value >= 0,
  contentLength: integer(0, Number.MAX_SAFE_INTEGER),
  aborted: (value) => typeof value === "boolean",
  errorName,
  errorCode,
  errorFrames: (value) =>
    Array.isArray(value) && value.length <= MAX_FRAMES && value.every(frame),
};
const MAX_FRAMES = 6;

/**
 * Keeps known fields whose values have the expected shape and drops the rest.
 * An allowlist fails safe: a new or malformed field is lost, never leaked.
 */
export function safeMetadata(input: unknown): LogMetadata {
  if (!input || typeof input !== "object") return {};
  return Object.fromEntries(
    Object.entries(rules).flatMap(([key, isSafe]) => {
      const value: unknown = Reflect.get(input, key);
      return isSafe(value) ? [[key, value]] : [];
    }),
  );
}

function stackFrames({ stack, message }: Error): string[] {
  // The stack starts with the message, which may contain anything, including
  // text that looks like a frame. Without a clear boundary, log no frames.
  const start = stack?.indexOf(message) ?? -1;
  if (!stack || start < 0) return [];
  return stack
    .slice(start + message.length)
    .split("\n")
    .flatMap((line) => {
      const match = /^ +at (?:(.+) \()?(.+?):(\d+):(\d+)\)?$/u.exec(line);
      if (!match) return [];
      const [, name = "<anonymous>", file = "", row, column] = match;
      const safe = `${name} (${basename(file)}:${row ?? ""}:${column ?? ""})`;
      return frame(safe) ? [safe] : [];
    })
    .slice(0, MAX_FRAMES);
}

/**
 * Describes an unexpected failure without its message, which for database and
 * network errors can contain query text, parameters or credentials.
 */
export function describeError(error: unknown): LogMetadata {
  const chain: Error[] = [];
  for (
    let current = error;
    current instanceof Error && chain.length < 5;
    current = current.cause
  )
    chain.push(current);
  const [first, ...causes] = chain;
  if (!first) return { errorName: "NonError" };
  // Wrappers say little, so prefer the failure they wrap.
  const source = causes[0] ?? first;
  // The innermost code is the most specific.
  const code: unknown = chain
    .map((item) => ("code" in item ? item.code : undefined))
    .reverse()
    .find((value) => errorCode(value));
  return safeMetadata({
    errorName: source.name,
    errorCode: typeof code === "string" ? code : undefined,
    errorFrames: stackFrames(source),
  });
}
