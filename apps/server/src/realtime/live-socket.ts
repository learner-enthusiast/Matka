import type { IncomingMessage, Server } from "node:http";
import type { Server as SecureServer } from "node:https";
import type { Duplex } from "node:stream";
import { AppError } from "@matka/core";
import { describeError, type Logger } from "@matka/logger";
import {
  LIVE_PROTOCOL,
  liveCloseCodes,
  liveRequestSchema,
  MAX_LIVE_BYTES,
  paths,
  readLiveProtocols,
  type LiveMessage,
  type LiveRequest,
} from "@matka/protocol";
import {
  OUTPUT_START,
  type LiveTickets,
  type Signals,
  type TerminalService,
} from "@matka/services/auth";
import { WebSocket, WebSocketServer } from "ws";
import { messageLimit } from "./device-link.ts";

export const liveLimits = {
  /** A page sends a new ticket this often, */
  renewMs: 60_000,
  /** and loses its connection when none came for this long. */
  authorityMs: 150_000,
  aliveMs: 15_000,
  /** Open pages of one person, and of everyone. */
  perUser: 10,
  total: 5_000,
  /** Sessions whose output one page follows. */
  watched: 4,
  messagesPerMinute: 120,
  /** Bytes that a page may leave unread before signals are left out. */
  maxBuffered: 64 * 1024,
  /** Pages of output to catch up with. Whoever is further behind starts anew. */
  catchUp: 20,
  retryMs: 2_000,
} as const;
type Limits = { [K in keyof typeof liveLimits]: number };

type Services = {
  tickets: Pick<LiveTickets, "redeem">;
  terminal: Pick<TerminalService, "read" | "isThere">;
  signals: Pick<Signals, "users" | "terminals">;
  webOrigins: readonly string[];
};
const reasons = {
  400: "Bad Request",
  401: "Unauthorized",
  403: "Forbidden",
  429: "Too Many Requests",
  503: "Service Unavailable",
} as const;

/**
 * The connections of open pages and phones. They say what changed, so that
 * the page reads it again, and pass on the output of sessions that the page
 * watches. Everything is read from the database with the person's own rights,
 * so nothing here can be lost or shown to someone else.
 */
export function attachLiveSocket(
  server: Server | SecureServer,
  { tickets, terminal, signals, webOrigins }: Services,
  logger: Logger,
  options: Partial<Limits> = {},
) {
  const limits: Limits = { ...liveLimits, ...options };
  const sockets = new WebSocketServer({
    ...{ noServer: true, maxPayload: MAX_LIVE_BYTES, clientTracking: false },
    perMessageDeflate: false,
    handleProtocols: () => LIVE_PROTOCOL,
  });
  const open = new Map<string, Set<{ close: () => void }>>();
  let total = 0;
  let closing = false;

  /** Who it is, or the status to refuse with. All of it before 101. */
  function admit({ headers }: IncomingMessage): string | keyof typeof reasons {
    const { origin, host } = headers;
    // The phone app names the server itself, and no website can do that.
    const own = [`https://${host ?? ""}`, `http://${host ?? ""}`];
    if (origin && !webOrigins.includes(origin) && !own.includes(origin))
      return 403;
    const ticket = readLiveProtocols(headers["sec-websocket-protocol"]);
    if (!ticket) return 400;
    if (closing || total >= limits.total) return 503;
    const userId = tickets.redeem(ticket);
    if (!userId) return 401;
    return (open.get(userId)?.size ?? 0) >= limits.perUser ? 429 : userId;
  }

  function connect(ws: WebSocket, userId: string) {
    const watches = new Map<string, () => void>();
    let ended = false;
    let missed = false;
    let expiry: NodeJS.Timeout | undefined;

    const end = () => {
      if (ended) return;
      ended = true;
      clearInterval(alive);
      clearTimeout(expiry);
      unsubscribe();
      for (const stop of watches.values()) stop();
      watches.clear();
      total--;
      const mine = open.get(userId);
      mine?.delete(connection);
      if (!mine?.size) open.delete(userId);
      logger.info("page disconnected", { outcome: "closed" });
    };
    const close = (code: number, reason: string) => {
      end();
      ws.close(code, reason);
      setTimeout(() => {
        ws.terminate();
      }, 1_000).unref();
    };
    const connection = {
      close: () => {
        close(1001, "shutting down");
      },
    };
    /** Settles once the system took it, so whoever waits cannot flood. */
    const send = (message: LiveMessage) =>
      new Promise<void>((resolve) => {
        if (ended || ws.readyState !== WebSocket.OPEN) resolve();
        else
          ws.send(JSON.stringify(message), () => {
            resolve();
          });
      });
    /** For a slow page, many signals become one that says: read all again. */
    const signal = (message: LiveMessage) => {
      // Once closed, what is unread stays, and sending settles at once.
      if (missed || ended || ws.readyState !== WebSocket.OPEN) return;
      if (ws.bufferedAmount <= limits.maxBuffered) {
        void send(message);
        return;
      }
      missed = true;
      void send({ type: "alive" }).then(() => {
        missed = false;
        signal({ type: "ready" });
      });
    };

    /** Reads from the last output that the page got. Never holds a backlog. */
    function watch(sessionId: string, after: string | undefined) {
      watches.get(sessionId)?.();
      if (!watches.has(sessionId) && watches.size >= limits.watched) {
        void send({ type: "unwatched", sessionId });
        return;
      }
      let cursor = after;
      /** Counts deletions, so that nothing read before one is shown. */
      let version = 0;
      /** What the page has may have been deleted while nobody told it. */
      let isDoubtful = after !== undefined;
      let over = false;
      let reading = false;
      let again = false;
      let retry: NodeJS.Timeout | undefined;
      const stop = () => {
        over = true;
        clearTimeout(retry);
        forget();
      };
      const once = async (behind: number): Promise<number> => {
        const read = version;
        if (isDoubtful && cursor !== undefined) {
          isDoubtful = false;
          const has = { sessionId, cursor };
          const isThere = await terminal
            .isThere(userId, has)
            .catch((error: unknown) => {
              isDoubtful = true;
              throw error;
            });
          if (over || read !== version) return 0;
          if (!isThere) cursor = undefined;
        }
        const from = cursor;
        const page = await terminal.read(userId, {
          sessionId,
          ...(from === undefined ? {} : { after: from }),
        });
        // The owner deleted it, or stopped, while this was read.
        if (over || read !== version) return 0;
        const reset = from === undefined;
        cursor = page.items.at(-1)?.cursor ?? from ?? OUTPUT_START;
        if (reset || page.items.length)
          await send({ type: "terminal", sessionId, reset, page, cursor });
        if (reset || !page.more) return 0;
        again = true;
        if (behind + 1 >= limits.catchUp) cursor = undefined;
        return behind + 1;
      };
      const read = async () => {
        if (reading) {
          again = true;
          return;
        }
        reading = true;
        clearTimeout(retry);
        try {
          let behind = 0;
          do {
            again = false;
            behind = await once(behind);
            // Set while waiting, which the compiler cannot see.
          } while ((again as boolean) && !over);
        } catch (error) {
          // Stopped while it was reading.
          if (over) return;
          const { code } = error instanceof AppError ? error : {};
          if (code === "NOT_FOUND" || code === "VALIDATION_ERROR") {
            stop();
            watches.delete(sessionId);
            void send({ type: "unwatched", sessionId });
            return;
          }
          logger.warn("page socket failed", describeError(error));
          retry = setTimeout(() => void read(), limits.retryMs);
        } finally {
          reading = false;
        }
      };
      // Listening comes first, so nothing falls between it and the reading.
      const forget = signals.terminals.on(sessionId, (what) => {
        if (what === "deleted") {
          version++;
          cursor = undefined;
        } else if (what === "missed") isDoubtful = true;
        void read();
      });
      watches.set(sessionId, stop);
      void read();
    }

    const authorize = () => {
      clearTimeout(expiry);
      expiry = setTimeout(() => {
        close(liveCloseCodes.expired, "expired");
      }, limits.authorityMs);
    };
    const receive = (request: LiveRequest) => {
      if (request.type === "watch") watch(request.sessionId, request.after);
      else if (request.type === "unwatch") {
        watches.get(request.sessionId)?.();
        watches.delete(request.sessionId);
      } else if (tickets.redeem(request.ticket) === userId) authorize();
      else close(liveCloseCodes.expired, "expired");
    };

    const mine = open.get(userId) ?? new Set();
    mine.add(connection);
    open.set(userId, mine);
    total++;
    logger.info("page connected");
    authorize();
    const excessive = messageLimit(limits.messagesPerMinute);
    ws.on("message", (data, isBinary) => {
      if (ended) return;
      let request: LiveRequest | undefined;
      try {
        if (!isBinary && Buffer.isBuffer(data) && !excessive())
          request = liveRequestSchema.safeParse(
            JSON.parse(data.toString("utf8")),
          ).data;
      } catch {
        // Not JSON.
      }
      if (request) receive(request);
      else close(liveCloseCodes.invalid, "invalid");
    });
    ws.on("error", () => undefined);
    ws.on("close", end);
    let answered = true;
    ws.on("pong", () => {
      answered = true;
    });
    const alive = setInterval(() => {
      if (!answered) {
        end();
        ws.terminate();
        return;
      }
      answered = false;
      ws.ping();
      // A page never sees a ping, so this tells it the same.
      if (!missed) void send({ type: "alive" });
    }, limits.aliveMs);
    // Listening came first, so whatever the page reads after `ready` is
    // either complete or followed by a signal.
    const unsubscribe = signals.users.on(userId, signal);
    signal({ type: "ready" });
  }

  server.on("upgrade", (request, socket: Duplex, head: Buffer) => {
    if (request.url !== paths.live) return;
    socket.on("error", () => undefined);
    const who = admit(request);
    if (typeof who === "string") {
      sockets.handleUpgrade(request, socket, head, (ws) => {
        connect(ws, who);
      });
      return;
    }
    logger.info("page refused", { status: who });
    socket.end(
      [
        `HTTP/1.1 ${String(who)} ${reasons[who]}`,
        ...["Connection: close", "Content-Length: 0", "", ""],
      ].join("\r\n"),
    );
  });
  return {
    size: () => total,
    close() {
      closing = true;
      for (const mine of [...open.values()])
        for (const connection of [...mine]) connection.close();
      sockets.close();
    },
  };
}
