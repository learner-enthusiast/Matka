import { randomUUID } from "node:crypto";
import { chmodSync, lstatSync, type Stats } from "node:fs";
import { lstat, open, readFile, rm } from "node:fs/promises";
import { connect, createServer, type Server, type Socket } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { SessionRegistry, TrackingError } from "@matka/core/tracking";
import {
  LOCAL_PROTOCOL_VERSION,
  localRequestSchema,
  MAX_REQUEST_BYTES,
  type LocalErrorCode,
  type LocalRequest,
  type LocalResponse,
  type LocalResult,
  type LocalRequestType,
} from "@matka/protocol";
import { z } from "zod";
import { ensurePrivateDirectory, errorCode, StorageError } from "./files.ts";
import { encodeFrame, FrameDecoder, FrameTooLarge } from "./frames.ts";
import { endpoint, type Endpoint } from "./transport.ts";

const MAX_CONNECTIONS = 64;
/** A client has this long to send a request, and to send the next one. */
const IDLE_MS = 2_000;
const OWNERSHIP_CHECK_MS = 2_000;

export type DaemonOptions = {
  home: string;
  keepProjectNames?: boolean;
  registry?: SessionRegistry;
  idleMs?: number;
};
export type Daemon = {
  socket: string;
  /** Settles when the daemon has stopped, whatever the reason. */
  closed: Promise<"stopped" | "displaced">;
  close: () => Promise<void>;
};

function handler(registry: SessionRegistry) {
  const startedAt = new Date().toISOString();
  return (request: LocalRequest): LocalResult<LocalRequestType> => {
    switch (request.type) {
      case "observe":
        registry.observe(request.id, request.observation);
        return {};
      case "control":
        return registry.control(
          request.id,
          request.action,
          request.observation,
        );
      case "sessions":
        return { sessions: registry.list() };
      case "track":
        return registry.track(request.selector);
      case "untrack":
        return registry.untrack(request.selector);
      case "status":
        return { startedAt, ...registry.counts() };
      case "events":
        return registry.events(request.selector, request.limit);
    }
  };
}

const head = z.looseObject({ v: z.unknown(), id: z.unknown() });

/** Answers one frame. Never throws, and never repeats the input. */
function answer(
  frame: string,
  handle: ReturnType<typeof handler>,
): LocalResponse {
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
    return { v, id: request.data.id, ok: true, result: handle(request.data) };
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
  socket.on("close", () => {
    clearTimeout(deadline);
  });
  socket.on("data", (chunk: Buffer) => {
    if (socket.writableEnded) return;
    try {
      for (const frame of decoder.push(chunk)) {
        clearTimeout(deadline);
        deadline = setTimeout(() => socket.destroy(), idleMs);
        // A client that does not read its answers is cut off.
        if (!respond(answer(frame, handle)) && socket.writableLength > 2 ** 21)
          socket.destroy();
      }
    } catch (error) {
      const code = error instanceof FrameTooLarge ? "too_large" : "internal";
      respond({
        ...{ v: LOCAL_PROTOCOL_VERSION, id: null, ok: false },
        error: { code },
      });
      socket.end();
    }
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
  const registry =
    options.registry ??
    new SessionRegistry({
      newId: randomUUID,
      keepProjectNames: options.keepProjectNames ?? false,
    });
  const handle = handler(registry);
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
  return {
    socket: place.socket,
    closed,
    async close() {
      stop("stopped");
      await closed;
    },
  };
}
