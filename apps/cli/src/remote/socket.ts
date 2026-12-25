import {
  INTERVENTION_VERSION,
  MAX_INTERVENTION_BYTES,
  paths,
  serverFrameSchema,
  socketCloseCodes,
  type RemoteStatus,
  type ServerFrame,
} from "@matka/protocol";
import { WebSocket } from "ws";

/** Stays open this long after the last question, in case another follows. */
export const COOLDOWN_MS = 60_000;
const HANDSHAKE_MS = 5_000;
/** The server pings every 20 seconds. */
const SILENCE_MS = 50_000;
const BACKOFF_MS = 500;
const MAX_BACKOFF_MS = 30_000;

export type SocketDeps = {
  account: () => Promise<{ server: string; token: string } | undefined>;
  /** The questions that still need an answer. */
  open: () => string[];
  onFrame: (frame: Exclude<ServerFrame, { type: "ready" }>) => void;
  /** The server refused this machine's credential. */
  onRefused: () => void;
  cooldownMs?: number;
  random?: () => number;
};

/**
 * One connection for the whole machine, open only while a question is. It
 * carries nothing that is not stored on the server, so it may break any time.
 */
export class DeviceSocket {
  private readonly deps: SocketDeps;
  private socket: WebSocket | undefined;
  /** Events of an older connection are ignored. */
  private generation = 0;
  private state: RemoteStatus["connection"] = "closed";
  private failures = 0;
  private retry: NodeJS.Timeout | undefined;
  private cooldown: NodeJS.Timeout | undefined;
  private silence: NodeJS.Timeout | undefined;
  private stopped = false;
  constructor(deps: SocketDeps) {
    this.deps = deps;
  }
  status() {
    return this.state;
  }

  /** Call whenever the set of open questions changed. */
  update() {
    if (this.stopped) return;
    const open = this.deps.open();
    if (open.length) {
      clearTimeout(this.cooldown);
      this.cooldown = undefined;
      if (this.state === "open") this.sync();
      else if (this.state !== "connecting") void this.connect();
      return;
    }
    if (this.state === "closed" || this.cooldown) return;
    this.cooldown = setTimeout(() => {
      this.disconnect();
    }, this.deps.cooldownMs ?? COOLDOWN_MS);
    this.cooldown.unref();
  }

  stop() {
    this.stopped = true;
    this.disconnect();
  }

  private disconnect() {
    this.generation++;
    clearTimeout(this.retry);
    clearTimeout(this.cooldown);
    clearTimeout(this.silence);
    this.cooldown = undefined;
    this.state = "closed";
    this.failures = 0;
    const { socket } = this;
    this.socket = undefined;
    if (!socket) return;
    socket.on("error", () => undefined);
    socket.close(1000);
    setTimeout(() => {
      socket.terminate();
    }, 1_000).unref();
  }

  private sync() {
    const ids = this.deps.open();
    this.socket?.send(
      JSON.stringify({ v: INTERVENTION_VERSION, type: "sync", ids }),
    );
  }

  private async connect() {
    clearTimeout(this.retry);
    this.state = "connecting";
    const generation = ++this.generation;
    const current = () => generation === this.generation && !this.stopped;
    const account = await this.deps.account().catch(() => undefined);
    if (!current()) return;
    if (!account) {
      this.refuse();
      return;
    }
    // The origin was checked when pairing: HTTPS, or HTTP on this machine.
    const url = new URL(paths.socket, account.server);
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    const socket = new WebSocket(url, {
      headers: { Authorization: `Bearer ${account.token}` },
      followRedirects: false,
      handshakeTimeout: HANDSHAKE_MS,
      maxPayload: MAX_INTERVENTION_BYTES,
      perMessageDeflate: false,
    });
    this.socket = socket;
    const heard = () => {
      clearTimeout(this.silence);
      this.silence = setTimeout(() => {
        socket.terminate();
      }, SILENCE_MS);
      this.silence.unref();
    };
    let refused = false;
    socket.on("unexpected-response", (request, response) => {
      refused = response.statusCode === 401;
      request.destroy();
      if (current()) this.lost(refused);
    });
    socket.on("ping", () => {
      if (current()) heard();
    });
    socket.on("message", (data, isBinary) => {
      if (!current()) return;
      heard();
      let frame: ServerFrame;
      try {
        if (isBinary || !Buffer.isBuffer(data)) throw new Error("binary");
        frame = serverFrameSchema.parse(JSON.parse(data.toString("utf8")));
      } catch {
        socket.close(1002);
        return;
      }
      if (frame.type !== "ready") {
        this.deps.onFrame(frame);
        return;
      }
      this.state = "open";
      this.failures = 0;
      // Asked only now that the server listens for new answers.
      this.update();
    });
    socket.on("error", () => undefined);
    socket.on("close", (code) => {
      if (current()) this.lost(code === socketCloseCodes.unauthorized);
    });
  }

  private refuse() {
    this.disconnect();
    this.state = "refused";
    this.deps.onRefused();
  }

  private lost(refused: boolean) {
    this.generation++;
    clearTimeout(this.silence);
    this.socket = undefined;
    if (refused) {
      this.refuse();
      return;
    }
    this.state = "closed";
    if (!this.deps.open().length) {
      clearTimeout(this.cooldown);
      this.cooldown = undefined;
      return;
    }
    // Half of the delay is random, so machines do not return together.
    const limit = Math.min(MAX_BACKOFF_MS, BACKOFF_MS * 2 ** this.failures);
    this.failures = Math.min(this.failures + 1, 20);
    const delay = limit / 2 + (this.deps.random ?? Math.random)() * (limit / 2);
    this.state = "connecting";
    this.retry = setTimeout(() => {
      if (this.stopped || this.state !== "connecting") return;
      if (this.deps.open().length) void this.connect();
      else this.state = "closed";
    }, delay);
  }
}
