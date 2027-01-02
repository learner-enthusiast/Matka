import { randomUUID } from "node:crypto";
import type { IncomingMessage, Server } from "node:http";
import type { Server as SecureServer } from "node:https";
import type { Duplex } from "node:stream";
import { AppError } from "@matka/core";
import { describeError, type Logger } from "@matka/logger";
import {
  heartbeat,
  INTERVENTION_VERSION,
  LINK_PROTOCOL,
  LINK_VERSION,
  MAX_LINK_BYTES,
  paths,
  socketCloseCodes,
  VERSION_HEADER,
  type LinkFrame,
  type ServerFrame,
} from "@matka/protocol";
import {
  RateLimiter,
  type DevicePrincipal,
  type DeviceService,
  type Signals,
} from "@matka/services/auth";
import { WebSocket, WebSocketServer } from "ws";
import { bearerToken } from "../utils/bearer-token.ts";
import {
  messageLimit,
  speakLegacy,
  speakLink,
  type linkDefaults,
  type LinkServices,
  type Peer,
  type Speaker,
} from "./device-link.ts";

export const socketLimits = {
  /** A `sync` with every open question fits well within this. */
  legacyPayload: 8 * 1024,
  ...{ pingMs: heartbeat.pingMs, pongMs: heartbeat.pongMs },
  /** Access of all connections is checked together, besides at every use. */
  recheckMs: 60_000,
  /** Bytes that a machine may leave unread before it is disconnected. */
  maxBuffered: 512 * 1024,
  legacyMessagesPerMinute: 120,
  messagesPerMinute: 3_000,
  connectionsPerMinute: 60,
  /** Refused credentials. Accepted ones are limited for each machine. */
  refusalsPerAddress: 300,
  /** Handshakes that wait for the database, and how long each may take. */
  authenticating: 256,
  authenticateMs: 5_000,
} as const;
type Limits = { [K in keyof typeof socketLimits]: number };

type Services = LinkServices & {
  devices: Pick<
    DeviceService,
    "authenticate" | "me" | "stillActive" | "retireOlder"
  >;
  signals: Signals;
};
type Connection = {
  socket: WebSocket;
  principal: DevicePrincipal;
  /** Stops everything at once, even while the socket still closes. */
  end: () => void;
};

const refusals = {
  400: "Bad Request",
  401: "Unauthorized",
  403: "Forbidden",
  404: "Not Found",
  429: "Too Many Requests",
  503: "Service Unavailable",
} as const;
class Refused extends Error {
  readonly status: keyof typeof refusals;
  readonly retryAfter: number | undefined;
  constructor(status: keyof typeof refusals, retryAfter?: number) {
    super(refusals[status]);
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

/**
 * The connections of paired machines. Each has at most one, which it keeps
 * for as long as its daemon runs. Who a machine is gets decided before the
 * connection is upgraded and never changes. Everything that matters is in the
 * database, so a lost connection loses nothing.
 */
export function attachDeviceSocket(
  server: Server | SecureServer,
  { devices, signals, ...services }: Services,
  logger: Logger,
  options: Partial<Limits> & Partial<typeof linkDefaults> = {},
) {
  const limits: Limits = { ...socketLimits, ...options };
  const pongMs = Math.min(limits.pongMs, limits.pingMs);
  const accept = (maxPayload: number) =>
    new WebSocketServer({
      ...{ noServer: true, maxPayload, clientTracking: false },
      perMessageDeflate: false,
      handleProtocols: (offered) =>
        offered.has(LINK_PROTOCOL) ? LINK_PROTOCOL : false,
    });
  const current = accept(MAX_LINK_BYTES);
  const legacy = accept(limits.legacyPayload);
  const connections = new Map<string, Connection>();
  const refused = new RateLimiter(limits.refusalsPerAddress, 60_000);
  const connects = new RateLimiter(limits.connectionsPerMinute, 60_000);
  let authenticating = 0;
  let closing = false;

  /** Everything that has to be true before the server says 101. */
  async function admit(request: IncomingMessage, watch: (id: string) => void) {
    // Exactly this address. A token in a query is never looked at.
    if (request.url !== paths.socket) throw new Refused(404);
    // Machines are not browsers. This stops any website from connecting.
    if (request.headers.origin !== undefined) throw new Refused(403);
    const offered = request.headers["sec-websocket-protocol"];
    if (offered !== undefined && offered !== LINK_PROTOCOL)
      throw new Refused(400);
    if (closing) throw new Refused(503, 1);
    const address = request.socket.remoteAddress ?? "unknown";
    const wait = refused.check(address);
    if (wait) throw new Refused(429, wait);
    if (authenticating >= limits.authenticating) throw new Refused(503, 1);
    authenticating++;
    let timer: NodeJS.Timeout | undefined;
    try {
      const deadline = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Refused(503, 1));
        }, limits.authenticateMs);
      });
      const identify = async () => {
        const token = bearerToken(request.headers.authorization);
        const principal = await devices.authenticate(token);
        const again = connects.attempt(principal.deviceId);
        if (again) throw new Refused(429, again);
        // From here on a revocation is heard, and the second look finds one
        // that came just before.
        watch(principal.deviceId);
        await devices.me(
          principal,
          [request.headers[VERSION_HEADER]].flat()[0],
        );
        await devices.retireOlder(principal);
        return principal;
      };
      const principal = await Promise.race([identify(), deadline]);
      return { principal, isLink: offered === LINK_PROTOCOL };
    } catch (error) {
      if (error instanceof AppError && error.code === "UNAUTHENTICATED") {
        refused.attempt(address);
        throw new Refused(401);
      }
      throw error;
    } finally {
      clearTimeout(timer);
      authenticating--;
    }
  }

  async function upgrade(
    request: IncomingMessage,
    socket: Duplex,
    head: Buffer,
  ) {
    let revoked = false;
    let over = false;
    let unwatch: () => void = () => undefined;
    try {
      const { principal, isLink } = await admit(request, (deviceId) => {
        // The deadline may have passed meanwhile.
        if (over) return;
        unwatch = signals.devices.on(deviceId, (notice) => {
          revoked ||= notice.type === "revoked";
        });
      });
      if (revoked) throw new Refused(401);
      if (socket.destroyed) return;
      // Checks the rest of the handshake and calls back at once, or refuses.
      (isLink ? current : legacy).handleUpgrade(request, socket, head, (ws) => {
        connect(ws, principal, isLink, request);
      });
    } catch (error) {
      if (!(error instanceof Refused))
        logger.error("device socket failed", describeError(error));
      const { status, retryAfter } =
        error instanceof Refused ? error : new Refused(503, 1);
      logger.info("device refused", { status });
      socket.end(
        [
          `HTTP/1.1 ${String(status)} ${refusals[status]}`,
          ...["Connection: close", "Content-Length: 0"],
          ...(retryAfter ? [`Retry-After: ${String(retryAfter)}`] : []),
          ...["", ""],
        ].join("\r\n"),
      );
    } finally {
      over = true;
      unwatch();
    }
  }

  function connect(
    ws: WebSocket,
    principal: DevicePrincipal,
    isLink: boolean,
    { socket }: IncomingMessage,
  ) {
    const { deviceId, userId } = principal;
    const generation = randomUUID();
    const tellOwner = () => {
      signals.users.emit(userId, { type: "devices" });
    };
    let ended = false;
    const end = () => {
      if (ended) return;
      ended = true;
      clearInterval(ping);
      clearTimeout(pong);
      unsubscribe();
      speaker.close();
      // A newer one may have taken its place.
      if (connections.get(deviceId) === connection) {
        connections.delete(deviceId);
        signals.online.delete(deviceId);
        tellOwner();
      }
      logger.info("device disconnected", { outcome: "closed" });
    };
    const close = (code: number, reason: string) => {
      end();
      ws.close(code, reason);
      // Do not wait for a machine that no longer answers.
      setTimeout(() => {
        ws.terminate();
      }, 1_000).unref();
    };
    const peer: Peer = {
      ...{ principal, generation },
      isCurrent: () => !ended && ws.readyState === WebSocket.OPEN,
      send(frame: LinkFrame | ServerFrame) {
        if (!peer.isCurrent()) return;
        if (ws.bufferedAmount > limits.maxBuffered)
          close(socketCloseCodes.tooSlow, "too slow");
        else ws.send(JSON.stringify(frame));
      },
      fail(error) {
        if (ended) return;
        if (error instanceof AppError && error.code === "UNAUTHENTICATED") {
          close(socketCloseCodes.unauthorized, "unauthorized");
          return;
        }
        logger.error("device socket failed", describeError(error));
        // The machine connects again and asks for everything it still needs.
        close(1011, "try again");
      },
    };
    const connection: Connection = { socket: ws, principal, end };
    // The newest connection counts. The older one is likely a dead network.
    const older = connections.get(deviceId);
    older?.end();
    older?.socket.close(socketCloseCodes.replaced, "replaced");
    connections.set(deviceId, connection);
    signals.online.add(deviceId);
    tellOwner();
    logger.info("device connected", { outcome: isLink ? "link" : "legacy" });

    // Listening starts before the machine says what it waits for, so an answer
    // is found by the one or announced by the other.
    const unsubscribe = signals.devices.on(deviceId, (notice) => {
      if (notice.type === "revoked")
        close(socketCloseCodes.unauthorized, "unauthorized");
      else speaker.notice(notice.id, notice.type);
    });
    const speaker: Speaker = isLink
      ? speakLink(peer, services, logger, options)
      : speakLegacy(peer, services);
    const excessive = messageLimit(
      isLink ? limits.messagesPerMinute : limits.legacyMessagesPerMinute,
    );
    ws.on("message", (data, isBinary) => {
      if (ended) return;
      let valid = false;
      try {
        valid =
          !isBinary &&
          Buffer.isBuffer(data) &&
          !excessive() &&
          speaker.receive(JSON.parse(data.toString("utf8")));
      } catch {
        // Not JSON.
      }
      if (!valid) close(socketCloseCodes.invalid, "invalid");
    });
    let pong: NodeJS.Timeout | undefined;
    const ping = setInterval(() => {
      // Any byte counts, so a long message is not mistaken for silence.
      const heard = socket.bytesRead;
      ws.ping();
      clearTimeout(pong);
      pong = setTimeout(() => {
        if (socket.bytesRead > heard) return;
        end();
        ws.terminate();
      }, pongMs);
    }, limits.pingMs);
    ws.on("error", () => undefined);
    ws.on("close", end);
    if (isLink)
      peer.send({
        ...{ v: LINK_VERSION, type: "ready", generation, deviceId },
        launches: true,
        commands: true,
        subagents: true,
      });
    else peer.send({ v: INTERVENTION_VERSION, type: "ready" });
  }

  /** Finds access that expired, or that another process took away. */
  async function recheck() {
    const open = [...connections.values()];
    if (!open.length) return;
    const active = await devices.stillActive(
      open.map(({ principal }) => principal.credentialId),
    );
    for (const { socket, principal, end } of open)
      if (!active.has(principal.credentialId)) {
        end();
        socket.close(socketCloseCodes.unauthorized, "unauthorized");
      }
  }
  const rechecking = setInterval(() => {
    recheck().catch((error: unknown) => {
      logger.error("device socket failed", describeError(error));
    });
  }, limits.recheckMs);
  rechecking.unref();

  server.on("upgrade", (request, socket: Duplex, head: Buffer) => {
    // Pages have a connection of their own kind. See live-socket.ts.
    if (request.url === paths.live) return;
    socket.on("error", () => undefined);
    void upgrade(request, socket, head).catch(() => {
      socket.destroy();
    });
  });
  return {
    /** Connected machines. */
    size: () => connections.size,
    isConnected: (deviceId: string) => connections.has(deviceId),
    close() {
      closing = true;
      clearInterval(rechecking);
      for (const { socket, end } of [...connections.values()]) {
        end();
        socket.close(1001, "shutting down");
        setTimeout(() => {
          socket.terminate();
        }, 500).unref();
      }
      current.close();
      legacy.close();
    },
  };
}
