import { randomUUID } from "node:crypto";
import type { IncomingMessage } from "node:http";
import type { MiddlewareHandler } from "hono";
import { matchedRoutes } from "hono/route";
import type { AppEnv } from "../types.ts";
import { asyncHandler } from "../utils/async-handler.ts";

export const REQUEST_ID_HEADER = "X-Request-Id";

export type RequestTrace = {
  readonly requestId: string;
  /** The matched pattern. Never the requested path. */
  route: string;
};

// Shared by the Node listener and Hono, which see the same IncomingMessage.
// Nothing here is read from headers, so clients cannot choose their ID.
const traces = new WeakMap<object, RequestTrace>();

export function startTrace(request: IncomingMessage): RequestTrace {
  const trace = { requestId: randomUUID(), route: "unmatched" };
  traces.set(request, trace);
  return trace;
}

function nodeTrace(env: unknown): RequestTrace | undefined {
  return env &&
    typeof env === "object" &&
    "incoming" in env &&
    env.incoming &&
    typeof env.incoming === "object"
    ? traces.get(env.incoming)
    : undefined;
}

/** Register first. In-process requests have no Node trace and get a new ID. */
export const requestId: MiddlewareHandler<AppEnv> = asyncHandler(
  async (c, next) => {
    const trace = nodeTrace(c.env);
    const id = trace?.requestId ?? randomUUID();
    if (trace)
      trace.route =
        matchedRoutes(c)
          .map(({ path }) => path)
          .filter((path) => path !== "/*" && path !== "*")
          .at(-1) ?? "unmatched";
    c.set("requestId", id);
    c.header(REQUEST_ID_HEADER, id);
    await next();
  },
);
