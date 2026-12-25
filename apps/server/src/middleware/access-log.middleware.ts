import type { IncomingMessage, ServerResponse } from "node:http";
import morgan from "morgan";
import { safeMetadata, type Logger } from "@matka/logger";
import {
  REQUEST_ID_HEADER,
  startTrace,
  type RequestTrace,
} from "./request-id.middleware.ts";

type NodeHandler = (
  request: IncomingMessage,
  response: ServerResponse,
) => Promise<void>;

/**
 * Runs Morgan in front of the Hono listener on the real Node objects. Each
 * request produces one Winston record, once its response finished or its
 * connection closed. The record has no URL, query, header or address.
 */
export function withAccessLog(
  handler: NodeHandler,
  logger: Logger,
): (request: IncomingMessage, response: ServerResponse) => void {
  const traces = new WeakMap<
    IncomingMessage,
    { trace: RequestTrace; startedAt: number }
  >();
  const accessLog = morgan<IncomingMessage, ServerResponse>(
    (_tokens, request, response) => {
      const entry = traces.get(request);
      const aborted = !response.writableFinished;
      const length = Number(response.getHeader("content-length") ?? Number.NaN);
      return JSON.stringify({
        requestId: entry?.trace.requestId,
        method: request.method,
        route: entry?.trace.route,
        // An aborted request has no outcome the client could have seen.
        status: aborted ? undefined : response.statusCode,
        durationMs:
          entry && Math.round((performance.now() - entry.startedAt) * 10) / 10,
        contentLength: Number.isNaN(length) ? undefined : length,
        aborted,
      });
    },
    {
      stream: {
        write(line) {
          logger.info("http request", safeMetadata(JSON.parse(line)));
        },
      },
    },
  );
  return (request, response) => {
    const trace = startTrace(request);
    traces.set(request, { trace, startedAt: performance.now() });
    // Also covers requests the adapter rejects before Hono sees them.
    response.setHeader(REQUEST_ID_HEADER, trace.requestId);
    accessLog(request, response, () => void handler(request, response));
  };
}
