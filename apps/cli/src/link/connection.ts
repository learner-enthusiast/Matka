import type { Socket } from "node:net";
import {
  heartbeat,
  LINK_PROTOCOL,
  LINK_VERSION,
  linkCalls,
  linkFrameSchema,
  MAX_LINK_BYTES,
  paths,
  socketCloseCodes,
  VERSION_HEADER,
  type BatchReply,
  type BatchRequest,
  type Command,
  type LinkBody,
  type LinkCall,
  type LinkClosed,
  type LinkFrame,
  type LaunchCommand,
  type LinkResult,
  type LinkStatus,
} from "@matka/protocol";
import metadata from "../../package.json" with { type: "json" };
import { WebSocket } from "ws";
import { ApiError } from "../auth/api.ts";
import type { Credentials } from "../auth/store.ts";
import type { BatchLink } from "../logs/delivery.ts";
import { logAccount } from "../logs/store.ts";
import { accountKey } from "../sync/account.ts";

export const linkDefaults = {
  handshakeMs: 10_000,
  baseMs: 1_000,
  maxMs: 60_000,
  /** Only a connection that lasted this long proves that all is well. */
  stableMs: 30_000,
  silenceMs: heartbeat.silenceMs as number,
  callMs: 10_000,
  /** How often to look for a new pairing while there is none. */
  unpairedMs: 30_000,
};
export type LinkTimings = Partial<typeof linkDefaults>;
/** No server may ask for more. */
const MAX_RETRY_AFTER_MS = 3_600_000;
const MAX_CALLS = 256;

export type LinkListener = {
  /** It opened, closed or was refused. */
  change?: () => void;
  reply?: (reply: BatchReply) => void;
  command?: (command: Command) => void;
  launch?: (command: LaunchCommand) => void;
  closed?: (frame: LinkClosed) => void;
};
type State = LinkStatus["state"];
type Reason = NonNullable<LinkStatus["reason"]>;
/** Lower ones go first. One message is written at a time. */
const priority = { call: 0, events: 1, terminal: 2 } as const;
type Outgoing = { text: string; done: (written: boolean) => void };
type Waiting = {
  result: (value: unknown) => void;
  fail: (error: ApiError) => void;
};

const retryAfter = (value: string | undefined) =>
  value && /^\d{1,6}$/u.test(value)
    ? Math.min(Number(value) * 1_000, MAX_RETRY_AFTER_MS)
    : 0;
const reasonOf = (error: Error): Reason => {
  const code = "code" in error ? String(error.code) : "";
  if (/CERT|TLS|SSL|SELF_SIGNED|VERIFY/u.test(code)) return "tls";
  return /timed out/u.test(error.message) || code === "ETIMEDOUT"
    ? "timeout"
    : "unreachable";
};
const isOlderServer = (json: unknown) =>
  typeof json === "object" && json !== null && "v" in json && json.v === 1;

const results: {
  [K in LinkCall]: (value: unknown) => LinkResult<K> | undefined;
} = {
  consent: (value) => linkCalls.consent.result.safeParse(value).data,
  register: (value) => linkCalls.register.result.safeParse(value).data,
  report: (value) => linkCalls.report.result.safeParse(value).data,
  end_run: (value) => linkCalls.end_run.result.safeParse(value).data,
  continue_run: (value) => linkCalls.continue_run.result.safeParse(value).data,
  offer: (value) => linkCalls.offer.result.safeParse(value).data,
  launched: (value) => linkCalls.launched.result.safeParse(value).data,
};

/**
 * The daemon's one connection to the server. It opens as soon as this machine
 * is paired and stays open whatever sessions do. Only a stop, a logout or a
 * lost right ends it for good. After any other failure it is opened again,
 * without a limit but ever more slowly.
 */
export class DeviceLink {
  private readonly options: typeof linkDefaults;
  private readonly deps: {
    credentials: () => Promise<Credentials | undefined>;
    timings?: LinkTimings;
    random?: () => number;
  };
  private readonly listeners = new Set<LinkListener>();
  private readonly outgoing: Outgoing[][] = [[], [], []];
  private readonly waiting = new Map<number, Waiting>();
  private state: State = "stopped";
  private reason: Reason | null = null;
  private account: Credentials | undefined;
  private refusedKey: string | undefined;
  private socket: WebSocket | undefined;
  /** Counts attempts. Whatever belongs to an older one is ignored. */
  private attempt = 0;
  private generation: string | undefined;
  /** This server knows requests to start agents. */
  private launches = false;
  private commands = false;
  private subagents = false;
  private failures = 0;
  private reconnects = 0;
  private calls = 0;
  /** The server said when to come back. */
  private told = false;
  private writing = false;
  private timer: NodeJS.Timeout | undefined;
  private stable: NodeJS.Timeout | undefined;
  private silence: NodeJS.Timeout | undefined;
  private times = { connected: 0, heard: 0, command: 0, retry: 0 };

  constructor(deps: DeviceLink["deps"]) {
    this.deps = deps;
    this.options = { ...linkDefaults, ...deps.timings };
  }

  start() {
    if (this.state !== "stopped") return;
    this.state = "unpaired";
    void this.connect();
  }
  /** Call when this machine was paired or logged out. */
  async refresh() {
    if (this.state === "stopped") return;
    const { attempt } = this;
    const account = await this.read();
    if (attempt !== this.attempt || this.isStopped()) return;
    const known =
      this.account &&
      account &&
      accountKey(this.account) === accountKey(account);
    if (known && this.state !== "refused") return;
    this.disconnect(1000);
    this.failures = 0;
    await this.connect();
  }
  stop() {
    this.disconnect(1000);
    this.state = "stopped";
    this.changed();
  }
  // Read through a method, because awaiting changes it.
  private isStopped() {
    return this.state === "stopped";
  }

  get open() {
    return this.state === "connected";
  }
  get refused() {
    return this.state === "refused";
  }
  /**
   * For someone who waits at the terminal. Tries at once instead of later,
   * unless the server named the time.
   */
  async opened(ms: number): Promise<void> {
    if (this.state === "waiting") {
      if (this.told) return;
      void this.connect();
    }
    if (
      this.open ||
      !["connecting", "syncing", "unpaired", "waiting"].includes(this.state)
    )
      return;
    await new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timer);
        unlisten();
        resolve();
      };
      const timer = setTimeout(done, ms);
      const unlisten = this.listen({ change: done });
    });
  }
  get takesOffers() {
    return this.open && this.launches;
  }
  /** Whether a place for messages may also take commands of the agent. */
  get takesCommands() {
    return this.open && this.commands;
  }
  /** Whether events may say which subagent they are about. */
  get takesSubagents() {
    return this.open && this.subagents;
  }
  /** Whether what is sent now reaches this very account. */
  speaksFor(server: string, token: string) {
    return (
      this.open &&
      this.account?.server === server &&
      this.account.token === token
    );
  }
  status(): LinkStatus {
    const { connected, heard, command, retry } = this.times;
    const at = (time: number) => (time ? new Date(time).toISOString() : null);
    return {
      ...{ state: this.state, server: this.account?.server ?? null },
      ...{ connectedAt: at(connected), heardAt: at(heard) },
      ...{ commandAt: at(command) },
      retryAt: this.state === "waiting" ? at(retry) : null,
      accessUntil: this.account?.expiresAt ?? null,
      ...{ reconnects: this.reconnects, reason: this.reason },
      sending: this.outgoing.reduce((sum, { length }) => sum + length, 0),
    };
  }

  listen(listener: LinkListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  private tell(what: (listener: LinkListener) => void) {
    for (const listener of [...this.listeners]) what(listener);
  }
  private changed() {
    this.tell((one) => one.change?.());
  }

  /** For stored batches of terminal output. */
  readonly batches: BatchLink = ((link: DeviceLink) => ({
    get account() {
      return link.account ? logAccount(link.account) : "";
    },
    get open() {
      return link.open;
    },
    send: (message: BatchRequest) => link.send(message, "terminal"),
    listen: (listener: {
      reply: (r: BatchReply) => void;
      change: () => void;
    }) => link.listen(listener),
  }))(this);

  // Sending

  /** Resolves with true once it was written, and false if it was not. */
  send(message: object, kind: keyof typeof priority): Promise<boolean> {
    if (!this.open) return Promise.resolve(false);
    return new Promise((done) => {
      const text = JSON.stringify(message);
      this.outgoing[priority[kind]]?.push({ text, done });
      this.pump();
    });
  }
  /**
   * One message at a time, so that a long one holds up an answer for no longer
   * than it takes to write it.
   */
  private pump() {
    const { socket, attempt } = this;
    if (this.writing || !this.open || !socket) return;
    const next = this.outgoing.find(({ length }) => length > 0)?.shift();
    if (!next) return;
    this.writing = true;
    socket.send(next.text, (error) => {
      next.done(!error);
      if (attempt !== this.attempt) return;
      this.writing = false;
      this.pump();
    });
  }

  /** Asks for something and waits until the server has committed it. */
  async call<T extends LinkCall>(
    name: T,
    body: LinkBody<T>,
    signal?: AbortSignal,
  ): Promise<LinkResult<T>> {
    if (!this.open) throw new ApiError("unreachable");
    if (this.waiting.size >= MAX_CALLS) throw new ApiError("unavailable");
    const n = ++this.calls;
    let timer: NodeJS.Timeout | undefined;
    let abort: () => void = () => undefined;
    try {
      const value = await new Promise<unknown>((result, reject) => {
        const fail = (error: ApiError) => {
          reject(error);
        };
        abort = () => {
          fail(new ApiError("unreachable"));
        };
        timer = setTimeout(abort, this.options.callMs);
        if (signal?.aborted) abort();
        signal?.addEventListener("abort", abort);
        this.waiting.set(n, { result, fail });
        void this.send(
          { v: LINK_VERSION, type: "request", n, call: name, body },
          "call",
        ).then((written) => {
          if (!written) abort();
        });
      });
      const parsed = results[name](value);
      if (!parsed) throw new ApiError("unexpected");
      return parsed;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      this.waiting.delete(n);
    }
  }
  /** Says what still waits here. What waits on the server comes back. */
  sync(open: string[]) {
    void this.send({ v: LINK_VERSION, type: "sync", open }, "call");
  }

  // The connection

  private async read() {
    try {
      return await this.deps.credentials();
    } catch {
      this.reason = "credentials";
      return undefined;
    }
  }

  private async connect() {
    clearTimeout(this.timer);
    const attempt = ++this.attempt;
    const isCurrent = () => attempt === this.attempt && !this.isStopped();
    // Read again each time, so a new pairing is never overlooked.
    const account = await this.read();
    if (!isCurrent()) return;
    this.account = account;
    if (!account) {
      if (this.reason !== "credentials") this.reason = null;
      this.rest("unpaired");
      return;
    }
    if (accountKey(account) === this.refusedKey) {
      this.rest("refused");
      return;
    }
    // Whether it expired is for the server to say. Our clock may be wrong.
    this.state = "connecting";
    // The origin was checked when pairing: HTTPS, or HTTP on this machine.
    const url = new URL(paths.socket, account.server);
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    const socket = new WebSocket(url, LINK_PROTOCOL, {
      headers: {
        Authorization: `Bearer ${account.token}`,
        [VERSION_HEADER]: metadata.version,
      },
      followRedirects: false,
      handshakeTimeout: this.options.handshakeMs,
      maxPayload: MAX_LINK_BYTES,
      perMessageDeflate: false,
    });
    this.socket = socket;
    let raw: Socket | undefined;
    let bytes = 0;
    const heard = () => {
      this.times.heard = Date.now();
      bytes = raw?.bytesRead ?? 0;
      clearTimeout(this.silence);
      this.silence = setTimeout(check, this.options.silenceMs);
    };
    const check = () => {
      if (!isCurrent()) return;
      // Part of a long message also counts.
      if ((raw?.bytesRead ?? 0) > bytes) {
        heard();
        return;
      }
      this.lost("silent");
      socket.terminate();
    };
    let cause: Reason = "closed";
    socket.on("upgrade", (response) => {
      raw = response.socket;
      if (isCurrent()) this.state = "syncing";
    });
    socket.on("unexpected-response", (request, response) => {
      request.destroy();
      if (!isCurrent()) return;
      const { statusCode: status = 0, headers } = response;
      if (status === 401 || status === 403) this.refuse();
      else if (status === 400 || status === 404) this.outdated();
      else
        this.lost(
          status === 429 ? "rate_limited" : "unavailable",
          retryAfter(headers["retry-after"]),
        );
    });
    socket.on("open", heard);
    socket.on("ping", () => {
      if (isCurrent()) heard();
    });
    socket.on("message", (data, isBinary) => {
      if (!isCurrent()) return;
      heard();
      let json: unknown;
      try {
        if (!isBinary && Buffer.isBuffer(data))
          json = JSON.parse(data.toString("utf8"));
      } catch {
        // Handled like any other message that makes no sense.
      }
      const { data: frame } = linkFrameSchema.safeParse(json);
      if (frame) this.receive(frame);
      else if (!this.generation && isOlderServer(json)) this.outdated();
      else {
        this.lost("invalid");
        socket.close(1002);
      }
    });
    socket.on("error", (error) => {
      cause = reasonOf(error);
    });
    socket.on("close", (code) => {
      if (!isCurrent()) return;
      if (code === socketCloseCodes.unauthorized) this.refuse();
      else if (code === socketCloseCodes.replaced) this.lost("replaced");
      else if (code === socketCloseCodes.invalid) this.lost("invalid");
      else this.lost(cause);
    });
  }

  private receive(frame: LinkFrame) {
    switch (frame.type) {
      case "ready":
        this.generation = frame.generation;
        this.launches = frame.launches ?? false;
        this.commands = frame.commands ?? false;
        this.subagents = frame.subagents ?? false;
        this.state = "connected";
        this.reason = null;
        this.times.connected = Date.now();
        this.stable = setTimeout(() => {
          this.failures = 0;
        }, this.options.stableMs);
        this.changed();
        return;
      case "command":
        // Left over from a connection that this one replaced.
        if (frame.generation !== this.generation) return;
        this.times.command = Date.now();
        this.tell((one) => one.command?.(frame.command));
        return;
      case "launch":
        if (frame.generation !== this.generation) return;
        this.times.command = Date.now();
        this.tell((one) => one.launch?.(frame.command));
        return;
      case "closed":
        this.tell((one) => one.closed?.(frame));
        return;
      case "result":
        this.waiting.get(frame.n)?.result(frame.result);
        return;
      case "error": {
        const { error, retryAfterMs } = frame;
        this.waiting
          .get(frame.n)
          ?.fail(
            error === "invalid"
              ? new ApiError("unexpected", { rejected: true })
              : new ApiError(error, { retryAfterMs }),
          );
        return;
      }
      default:
        this.tell((one) => one.reply?.(frame));
    }
  }

  /** Forgets the connection. Whoever waits for something is told. */
  /** The same pairing has a new credential. The old one ends once it is used. */
  async renewed() {
    if (this.isStopped()) return;
    this.disconnect(1000);
    await this.connect();
  }
  private disconnect(code?: number) {
    this.attempt++;
    this.generation = undefined;
    this.writing = false;
    for (const timer of [this.timer, this.stable, this.silence])
      clearTimeout(timer);
    const { socket } = this;
    this.socket = undefined;
    // Before anyone is told, so nobody sends to it any more.
    if (this.state !== "stopped") this.state = "waiting";
    for (const { fail } of [...this.waiting.values()])
      fail(new ApiError("unreachable"));
    for (const queue of this.outgoing)
      for (const { done } of queue.splice(0)) done(false);
    if (!socket) return;
    socket.on("error", () => undefined);
    if (code === undefined) return;
    socket.close(code);
    setTimeout(() => {
      socket.terminate();
    }, 1_000).unref();
  }

  private lost(reason: Reason, atLeast = 0) {
    if (this.open) this.reconnects++;
    this.disconnect();
    this.reason = reason;
    this.told = atLeast > 0;
    const { baseMs, maxMs } = this.options;
    const limit = Math.min(maxMs, baseMs * 2 ** this.failures);
    this.failures = Math.min(this.failures + 1, 20);
    // Half of the delay is random, so machines do not return together.
    const random = (this.deps.random ?? Math.random)();
    this.again(Math.max(atLeast, limit / 2 + (random * limit) / 2));
  }
  private again(delay: number) {
    this.times.retry = Date.now() + delay;
    this.timer = setTimeout(() => {
      void this.connect();
    }, delay);
    this.changed();
  }
  /** Nothing helps but a new pairing, which is noticed without the network. */
  private refuse() {
    if (this.account) this.refusedKey = accountKey(this.account);
    const { expiresAt = "" } = this.account ?? {};
    this.reason =
      Date.parse(expiresAt) <= Date.now() ? "expired" : "unauthorized";
    this.rest("refused");
  }
  private rest(state: "unpaired" | "refused") {
    this.disconnect(1000);
    this.state = state;
    this.timer = setTimeout(() => {
      void this.connect();
    }, this.options.unpairedMs);
    this.changed();
  }
  private outdated() {
    this.disconnect(1000);
    this.state = "outdated";
    this.reason = null;
    this.again(this.options.maxMs);
  }
}
