import type { IncomingMessage, Server } from "node:http";
import type { Duplex } from "node:stream";
import { AppError } from "@matka/core";
import { describeError, type Logger } from "@matka/logger";
import {
  deviceFrameSchema,
  INTERVENTION_VERSION,
  paths,
  socketCloseCodes,
  type ServerFrame,
} from "@matka/protocol";
import {
  RateLimiter,
  type DevicePrincipal,
  type DeviceService,
  type InterventionService,
  type Signals,
} from "@matka/services/auth";
import { WebSocket, WebSocketServer } from "ws";
import { bearerToken } from "../utils/bearer-token.ts";

export const socketLimits = {
  /** A `sync` with every open question fits well within this. */
  maxPayload: 8 * 1024,
  pingMs: 20_000,
  /** Access is checked again this often, besides at every delivery. */
  recheckMs: 60_000,
  /** Bytes that a machine may leave unread before it is disconnected. */
  maxBuffered: 512 * 1024,
  messagesPerMinute: 120,
  connectionsPerMinute: 60,
  attemptsPerAddress: 300,
} as const;

type Services = {
  devices: Pick<DeviceService, "authenticate">;
  interventions: Pick<InterventionService, "deliver">;
  signals: Signals;
};
type Connection = { socket: WebSocket; alive: boolean };

/**
 * Pushes answers to machines that wait for them. Each machine has at most one
 * connection, which it opens only while a question is open. Answers live in
 * the database, so a lost connection loses nothing.
 */
export function attachDeviceSocket(
  server: Server,
  { devices, interventions, signals }: Services,
  logger: Logger,
  options: Partial<{ pingMs: number; recheckMs: number }> = {},
) {
  const limits = { ...socketLimits, ...options };
  const sockets = new WebSocketServer({
    noServer: true,
    maxPayload: limits.maxPayload,
    perMessageDeflate: false,
    clientTracking: false,
  });
  const connections = new Map<string, Connection>();
  const attempts = new RateLimiter(limits.attemptsPerAddress, 60_000);
  const connects = new RateLimiter(limits.connectionsPerMinute, 60_000);

  const refuse = (socket: Duplex, status: string) => {
    socket.end(
      `HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`,
    );
  };

  async function upgrade(
    request: IncomingMessage,
    socket: Duplex,
    head: Buffer,
  ) {
    // Exactly this address. A token in a query is never looked at.
    if (request.url !== paths.socket) {
      refuse(socket, "404 Not Found");
      return;
    }
    // Machines are not browsers. This stops any website from connecting.
    if (request.headers.origin !== undefined) {
      refuse(socket, "403 Forbidden");
      return;
    }
    const address = request.socket.remoteAddress ?? "unknown";
    if (attempts.attempt(address)) {
      refuse(socket, "429 Too Many Requests");
      return;
    }
    const token = bearerToken(request.headers.authorization);
    let principal: DevicePrincipal;
    try {
      principal = await devices.authenticate(token);
    } catch (error) {
      const denied = error instanceof AppError;
      if (!denied) logger.error("device socket failed", describeError(error));
      refuse(socket, denied ? "401 Unauthorized" : "503 Service Unavailable");
      return;
    }
    if (connects.attempt(principal.deviceId)) {
      refuse(socket, "429 Too Many Requests");
      return;
    }
    if (socket.destroyed) return;
    sockets.handleUpgrade(request, socket, head, (ws) => {
      connect(ws, principal, () => devices.authenticate(token));
    });
  }

  function connect(
    ws: WebSocket,
    principal: DevicePrincipal,
    authenticate: () => Promise<DevicePrincipal>,
  ) {
    const { deviceId } = principal;
    const connection: Connection = { socket: ws, alive: true };
    // The newest connection counts. The older one is likely a dead network.
    connections
      .get(deviceId)
      ?.socket.close(socketCloseCodes.replaced, "replaced");
    connections.set(deviceId, connection);
    logger.info("device connected", { outcome: "open" });

    const send = (frame: ServerFrame) => {
      if (ws.readyState !== WebSocket.OPEN) return;
      if (ws.bufferedAmount > limits.maxBuffered) {
        ws.close(socketCloseCodes.tooSlow, "too slow");
        return;
      }
      ws.send(JSON.stringify(frame));
    };
    const fail = (error: unknown) => {
      if (error instanceof AppError && error.code === "UNAUTHENTICATED") {
        ws.close(socketCloseCodes.unauthorized, "unauthorized");
        return;
      }
      logger.error("device socket failed", describeError(error));
      // The machine connects again and asks for everything it still needs.
      ws.close(1011, "try again");
    };
    // One at a time, so frames keep their order and work stays bounded.
    let queue = Promise.resolve();
    const queued = new Set<string>();
    const deliver = (id: string) => {
      if (queued.has(id)) return;
      queued.add(id);
      queue = queue.then(async () => {
        queued.delete(id);
        if (ws.readyState !== WebSocket.OPEN) return;
        try {
          const frame = await interventions.deliver(principal, id);
          if (frame) send(frame);
        } catch (error) {
          fail(error);
        }
      });
    };

    // Listening starts before the machine says what it waits for, so an answer
    // is found by the one or announced by the other.
    const unsubscribe = signals.devices.on(deviceId, (notice) => {
      if (notice.type === "revoked")
        ws.close(socketCloseCodes.unauthorized, "unauthorized");
      else deliver(notice.id);
    });
    const messages = new RateLimiter(limits.messagesPerMinute, 60_000);
    ws.on("message", (data, isBinary) => {
      connection.alive = true;
      let frame;
      try {
        frame =
          !isBinary && Buffer.isBuffer(data)
            ? deviceFrameSchema.parse(JSON.parse(data.toString("utf8")))
            : undefined;
      } catch {
        frame = undefined;
      }
      if (!frame || messages.attempt("messages")) {
        ws.close(socketCloseCodes.invalid, "invalid");
        return;
      }
      for (const id of frame.ids) deliver(id);
    });
    ws.on("pong", () => {
      connection.alive = true;
    });
    const ping = setInterval(() => {
      if (!connection.alive) {
        ws.terminate();
        return;
      }
      connection.alive = false;
      ws.ping();
    }, limits.pingMs);
    const recheck = setInterval(() => {
      authenticate().catch(fail);
    }, limits.recheckMs);
    ws.on("error", () => undefined);
    ws.on("close", () => {
      clearInterval(ping);
      clearInterval(recheck);
      unsubscribe();
      if (connections.get(deviceId) === connection)
        connections.delete(deviceId);
      logger.info("device disconnected", { outcome: "closed" });
    });
    send({ v: INTERVENTION_VERSION, type: "ready" });
  }

  server.on("upgrade", (request, socket: Duplex, head: Buffer) => {
    socket.on("error", () => undefined);
    void upgrade(request, socket, head).catch(() => {
      socket.destroy();
    });
  });
  return {
    /** Connected machines. */
    size: () => connections.size,
    close() {
      for (const { socket } of connections.values()) {
        socket.close(1001, "shutting down");
        // Do not wait for a machine that no longer answers.
        setTimeout(() => {
          socket.terminate();
        }, 500).unref();
      }
      sockets.close();
    },
  };
}
