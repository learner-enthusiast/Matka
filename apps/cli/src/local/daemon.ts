import { randomUUID } from "node:crypto";
import { chmodSync, lstatSync, type Stats } from "node:fs";
import { lstat, open, readFile, rm } from "node:fs/promises";
import { connect, createServer, type Server, type Socket } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import {
  SessionRegistry,
  TrackingError,
  type Change,
} from "@matka/core/tracking";
import {
  LOCAL_PROTOCOL_VERSION,
  localRequestSchema,
  MAX_REQUEST_BYTES,
  type LocalErrorCode,
  type LocalRequest,
  type LocalResponse,
  type LocalResult,
  type LocalRequestType,
  type SessionView,
} from "@matka/protocol";
import { z } from "zod";
import { createApi } from "../auth/api.ts";
import { RemoteAnswers, type RemoteOptions } from "../remote/answers.ts";
import { Sharing, type SharingOptions } from "../sync/sharing.ts";
import { ensurePrivateDirectory, errorCode, StorageError } from "./files.ts";
import { encodeFrame, FrameDecoder, FrameTooLarge } from "./frames.ts";
import { endpoint, type Endpoint } from "./transport.ts";

const MAX_CONNECTIONS = 64;
/** A client has this long to send a request, and to send the next one. */
const IDLE_MS = 2_000;
const OWNERSHIP_CHECK_MS = 2_000;
/** How long a normal stop waits for the server. */
const FLUSH_MS = 2_000;

export type DaemonOptions = {
  home: string;
  keepProjectNames?: boolean;
  registry?: SessionRegistry;
  idleMs?: number;
  sharing?: SharingOptions;
  remote?: RemoteOptions;
};
export type Daemon = {
  socket: string;
  /** Settles when the daemon has stopped, whatever the reason. */
  closed: Promise<"stopped" | "displaced">;
  close: () => Promise<void>;
};

/**
 * Keeps the connection open for a slow answer. The signal fires when the
 * client goes away.
 */
type Hold = () => AbortSignal;

function handler(
  registry: SessionRegistry,
  sharing: Sharing,
  remote: RemoteAnswers,
) {
  const startedAt = new Date().toISOString();
  const decorate = (session: SessionView) =>
    remote.decorate(sharing.decorate(session));
  const decorated = (change: Change) => ({
    ...change,
    session: decorate(change.session),
  });
  return async (
    request: LocalRequest,
    hold: Hold,
  ): Promise<LocalResult<LocalRequestType>> => {
    switch (request.type) {
      case "observe":
        registry.observe(request.id, request.observation);
        return {};
      case "control":
        return decorated(
          registry.control(request.id, request.action, request.observation),
        );
      case "sessions":
        return {
          sessions: registry.list().map(decorate),
        };
      case "track":
        return decorated(registry.track(request.selector));
      case "untrack":
        return registry.untrack(request.selector);
      case "share":
        return sharing.share(registry, request.selector, request.destination);
      case "unshare": {
        const { tracking } = registry.get(request.selector);
        if (tracking) remote.revoke(tracking.runId, "sharing_ended");
        return sharing.unshare(registry, request.selector);
      }
      case "remote":
        return remote.enable(registry, request.selector, request.destination);
      case "unremote":
        return remote.disable(registry, request.selector);
      case "ask":
        registry.observe(request.id, request.observation);
        return remote.ask(registry, request.observation, request.request);
      case "await":
        return { decision: await remote.wait(request.interventionId, hold()) };
      case "handed":
        remote.handed(request.interventionId);
        return {};
      case "withdraw":
        remote.withdraw();
        return sharing.withdraw();
      case "status":
        return {
          ...{ startedAt, ...registry.counts() },
          ...{ sync: sharing.status(), remote: remote.status() },
        };
      case "events":
        return registry.events(request.selector, request.limit);
    }
  };
}

const head = z.looseObject({ v: z.unknown(), id: z.unknown() });

/** Answers one frame. Never throws, and never repeats the input. */
async function answer(
  frame: string,
  handle: ReturnType<typeof handler>,
  hold: Hold,
): Promise<LocalResponse> {
  const v = LOCAL_PROTOCOL_VERSION;
  let id: string | null = null;
  const fail = (code: LocalErrorCode): LocalResponse => ({
    ...{ v, id, ok: false },
    error: { code },
  });
  try {
    let json: unknown;
    try {
      json = JSON.parse(frame);
    } catch {
      return fail("invalid_request");
    }
    const start = head.safeParse(json);
    if (!start.success) return fail("invalid_request");
    id = z.uuid().safeParse(start.data.id).data ?? null;
    if (start.data.v !== v) return fail("unsupported_version");
    const request = localRequestSchema.safeParse(json);
    if (!request.success) return fail("invalid_request");
    const result = await handle(request.data, hold);
    return { v, id: request.data.id, ok: true, result };
  } catch (error) {
    return fail(error instanceof TrackingError ? error.code : "internal");
  }
}

function serve(
  socket: Socket,
  handle: ReturnType<typeof handler>,
  idleMs: number,
) {
  const decoder = new FrameDecoder(MAX_REQUEST_BYTES);
  // An absolute deadline, so a slow trickle cannot hold a connection open.
  let deadline = setTimeout(() => socket.destroy(), idleMs);
  const respond = (response: LocalResponse) =>
    socket.write(encodeFrame(response));
  socket.on("error", () => undefined);
  const closed = new AbortController();
  socket.on("close", () => {
    clearTimeout(deadline);
    closed.abort();
  });
  let held = false;
  const hold: Hold = () => {
    clearTimeout(deadline);
    held = true;
    // Only a socket that reads notices that the other side went away.
    socket.resume();
    return closed.signal;
  };
  async function receive(chunk: Buffer) {
    try {
      for (const frame of decoder.push(chunk)) {
        clearTimeout(deadline);
        deadline = setTimeout(() => socket.destroy(), idleMs);
        const accepted = respond(await answer(frame, handle, hold));
        if (held) {
          socket.end();
          return;
        }
        // A client that does not read its answers is cut off.
        if (!accepted && socket.writableLength > 2 ** 21) socket.destroy();
      }
    } catch (error) {
      const code = error instanceof FrameTooLarge ? "too_large" : "internal";
      respond({
        ...{ v: LOCAL_PROTOCOL_VERSION, id: null, ok: false },
        error: { code },
      });
      socket.end();
    }
  }
  socket.on("data", (chunk: Buffer) => {
    if (socket.writableEnded) return;
    // Nothing may follow a request that is still being answered.
    if (held) {
      socket.destroy();
      return;
    }
    // Paused meanwhile, so answers keep their order and requests cannot pile
    // up in memory.
    socket.pause();
    void receive(chunk).finally(() => socket.resume());
  });
}

const running = () => new StorageError("The Matka daemon is already running.");

/** True if something accepts connections, false if nothing does. */
function isListening(path: string) {
  return new Promise<boolean>((resolve, reject) => {
    const probe = connect(path);
    const timer = setTimeout(() => {
      probe.destroy();
      resolve(true);
    }, 1_000);
    probe.on("connect", () => {
      clearTimeout(timer);
      probe.destroy();
      resolve(true);
    });
    probe.on("error", (error) => {
      clearTimeout(timer);
      const code = errorCode(error);
      if (code === "ECONNREFUSED" || code === "ENOENT") resolve(false);
      else if (code === "EAGAIN") resolve(true);
      else reject(new StorageError(`${path} could not be checked.`));
    });
  });
}

/** Removes a socket that a crashed daemon left behind, and nothing else. */
async function clearStaleSocket(path: string) {
  let stats: Stats;
  try {
    stats = await lstat(path);
  } catch (error) {
    if (errorCode(error) === "ENOENT") return;
    throw error;
  }
  if (!stats.isSocket() || stats.uid !== process.getuid?.())
    throw new StorageError(
      `${path} is not a Matka socket. Move it away and try again.`,
    );
  if (await isListening(path)) throw running();
  await rm(path, { force: true });
}

const isAlive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return errorCode(error) === "EPERM";
  }
};

/** Lets one process at a time inspect, clear and bind the socket. */
async function withStartLock<T>(path: string, action: () => Promise<T>) {
  const deadline = Date.now() + 3_000;
  for (;;) {
    try {
      const file = await open(path, "wx", 0o600);
      try {
        await file.writeFile(String(process.pid));
      } finally {
        await file.close();
      }
      break;
    } catch (error) {
      if (errorCode(error) !== "EEXIST") throw error;
      if (Date.now() > deadline)
        throw new StorageError(
          `Another Matka daemon is starting. If not, delete ${path}`,
        );
      const holder = Number(await readFile(path, "utf8").catch(() => ""));
      // Zero means that the holder has not written its ID yet.
      if (holder > 0 && !isAlive(holder)) await rm(path, { force: true });
      else await delay(50);
    }
  }
  try {
    return await action();
  } finally {
    await rm(path, { force: true });
  }
}

function bind(server: Server, path: string) {
  return new Promise<void>((resolve, reject) => {
    server.once("error", (error) => {
      reject(
        errorCode(error) === "EADDRINUSE"
          ? running()
          : new StorageError(`${path} could not be opened.`),
      );
    });
    // The socket must never exist with wider permissions, not even briefly.
    const previous = process.umask(0o177);
    try {
      server.listen({ path }, resolve);
    } finally {
      process.umask(previous);
    }
  });
}

const inode = (path: string) => {
  try {
    return lstatSync(path).ino;
  } catch {
    return undefined;
  }
};

export async function startDaemon(options: DaemonOptions): Promise<Daemon> {
  const place: Endpoint = endpoint(options.home);
  await ensurePrivateDirectory(options.home);
  await ensurePrivateDirectory(place.directory);
  let handle: ReturnType<typeof handler>;
  let sharing: Sharing | undefined;
  let remote: RemoteAnswers | undefined;
  const sockets = new Set<Socket>();
  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
    serve(socket, handle, options.idleMs ?? IDLE_MS);
  });
  server.maxConnections = MAX_CONNECTIONS;
  await withStartLock(place.lock, async () => {
    await clearStaleSocket(place.socket);
    await bind(server, place.socket);
    chmodSync(place.socket, 0o600);
    // Only the daemon that owns the socket may touch the outbox. This runs
    // before the first connection is accepted.
    const share = new Sharing(options.home, options.sharing);
    sharing = share;
    const answers = new RemoteAnswers(options.home, share, {
      credentials: share.credentials,
      api: (server) => createApi(server),
      ...options.remote,
    });
    remote = answers;
    const registry =
      options.registry ??
      new SessionRegistry({
        newId: randomUUID,
        keepProjectNames: options.keepProjectNames ?? false,
        listener: {
          event: (...args) => {
            share.listener.event(...args);
            answers.listener.event(...args);
          },
          ended: (...args) => {
            // No answer may arrive for a run that just ended.
            answers.listener.ended(...args);
            share.listener.ended(...args);
          },
        },
      });
    answers.connect(registry);
    handle = handler(registry, share, answers);
  });
  server.on("error", () => undefined);

  const own = inode(place.socket);
  let finish: (reason: "stopped" | "displaced") => void = () => undefined;
  const closed = new Promise<"stopped" | "displaced">((resolve) => {
    finish = resolve;
  });
  // If the socket file is gone or replaced, no client can reach this process.
  const watch = setInterval(() => {
    if (inode(place.socket) !== own) stop("displaced");
  }, OWNERSHIP_CHECK_MS);
  let stopping = false;
  function stop(reason: "stopped" | "displaced") {
    if (stopping) return;
    stopping = true;
    clearInterval(watch);
    const ours = inode(place.socket) === own;
    if (ours) {
      // Also removes the socket file.
      server.close(() => {
        finish(reason);
      });
    } else {
      // Closing would delete the file that replaced ours.
      server.unref();
      finish("displaced");
    }
    for (const socket of sockets) socket.destroy();
  }
  const finished = closed.then(async (reason) => {
    // A daemon that was replaced leaves delivery to its successor.
    const flushMs = reason === "stopped" ? FLUSH_MS : 0;
    await Promise.all([remote?.stop(flushMs), sharing?.stop(flushMs)]);
    return reason;
  });
  return {
    socket: place.socket,
    closed: finished,
    async close() {
      stop("stopped");
      await finished;
    },
  };
}
