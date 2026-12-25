import { realpath, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, isAbsolute, join } from "node:path";
import { WebSocket } from "ws";
import { z } from "zod";

/** What happened to a message for an idle Codex session. */
export type SendResult =
  /** Codex started a turn with it. */
  | "started"
  /** Codex did not get it: not loaded, or busy with another turn. */
  | "unavailable"
  /** The connection broke after it was sent, so nobody can tell. */
  | "uncertain";
export type CodexThreads = {
  /** Whether a message can reach this very session now. */
  isIdle: (threadId: string) => Promise<boolean>;
  send: (threadId: string, text: string) => Promise<SendResult>;
};

const TIMEOUT_MS = 3_000;
const responseSchema = z.looseObject({
  id: z.number(),
  result: z.looseObject({}).optional(),
});
const threadSchema = z.looseObject({
  thread: z.looseObject({
    id: z.string(),
    status: z.looseObject({ type: z.string() }),
  }),
});
const turnSchema = z.looseObject({ turn: z.looseObject({ id: z.string() }) });

/** Where Codex's own shared local server listens. See docs/remote-answers.md. */
function controlSocket(env: NodeJS.ProcessEnv) {
  const home = env["CODEX_HOME"];
  return join(
    home && isAbsolute(home) ? home : join(homedir(), ".codex"),
    "app-server-control/app-server-control.sock",
  );
}

type Session = {
  call: (method: string, params: object) => Promise<Record<string, unknown>>;
};

/**
 * Only a server of this same user may be handed a message. Codex puts a link
 * at the documented address, which leads to a socket in a private directory
 * below the shared /tmp. So what counts is where the link ends.
 */
async function ownSocket(path: string): Promise<string> {
  const target = await realpath(path);
  const [socket, directory] = await Promise.all([
    stat(target),
    stat(dirname(target)),
  ]);
  const uid = process.getuid?.();
  if (
    !socket.isSocket() ||
    socket.uid !== uid ||
    directory.uid !== uid ||
    // Others could replace the socket in a directory that they can write to.
    (directory.mode & 0o022) !== 0
  )
    throw new Error("not a socket of this user");
  return target;
}

/** Runs some calls on a new connection, which never outlives them. */
async function connected<T>(
  path: string,
  action: (session: Session) => Promise<T>,
): Promise<T> {
  const socket = new WebSocket(`ws+unix://${await ownSocket(path)}:/`, {
    perMessageDeflate: false,
    handshakeTimeout: TIMEOUT_MS,
    maxPayload: 16 * 1024 * 1024,
  });
  const waiting = new Map<number, (value: Record<string, unknown>) => void>();
  let fail: (error: Error) => void = () => undefined;
  const failed = new Promise<never>((_resolve, reject) => {
    fail = reject;
  });
  failed.catch(() => undefined);
  const timer = setTimeout(() => {
    fail(new Error("timeout"));
  }, 2 * TIMEOUT_MS);
  socket.on("error", fail);
  socket.on("close", () => {
    fail(new Error("closed"));
  });
  socket.on("message", (data) => {
    if (!Buffer.isBuffer(data)) return;
    let message;
    try {
      message = responseSchema.safeParse(JSON.parse(data.toString("utf8")));
    } catch {
      return;
    }
    // Requests from the server, such as approvals, are for the terminal.
    if (!message.success) return;
    const { id, result } = message.data;
    const settle = waiting.get(id);
    waiting.delete(id);
    if (result) settle?.(result);
    else if (settle) fail(new RefusedError());
  });
  let id = 0;
  const call: Session["call"] = (method, params) => {
    const answer = new Promise<Record<string, unknown>>((resolve) => {
      waiting.set(++id, resolve);
    });
    socket.send(JSON.stringify({ id, method, params }));
    return Promise.race([answer, failed]);
  };
  try {
    await Promise.race([
      new Promise<void>((resolve) => socket.once("open", resolve)),
      failed,
    ]);
    await call("initialize", {
      clientInfo: { name: "matka", title: "Matka", version: "0" },
    });
    socket.send(JSON.stringify({ method: "initialized" }));
    return await action({ call });
  } finally {
    clearTimeout(timer);
    socket.on("error", () => undefined);
    socket.terminate();
  }
}
/** Codex answered with an error, so it did not do it. */
class RefusedError extends Error {}

async function idle({ call }: Session, threadId: string) {
  // Reading a thread that is not loaded here would find only its history.
  const { data } = z
    .looseObject({ data: z.array(z.string()) })
    .parse(await call("thread/loaded/list", {}));
  if (!data.includes(threadId)) return false;
  const { thread } = threadSchema.parse(
    await call("thread/read", { threadId, includeTurns: false }),
  );
  return thread.id === threadId && thread.status.type === "idle";
}

/**
 * Sends a message to a session that Codex runs in its shared local server, as
 * a second client. It never starts or resumes a session: a message that cannot
 * reach the live one is not sent.
 */
export function codexThreads(
  env: NodeJS.ProcessEnv = process.env,
): CodexThreads {
  const path = controlSocket(env);
  return {
    async isIdle(threadId) {
      try {
        return await connected(path, (session) => idle(session, threadId));
      } catch {
        return false;
      }
    },
    async send(threadId, text) {
      let sent = false;
      try {
        return await connected(path, async (session) => {
          if (!(await idle(session, threadId))) return "unavailable";
          sent = true;
          turnSchema.parse(
            await session.call("turn/start", {
              threadId,
              input: [{ type: "text", text }],
            }),
          );
          return "started";
        });
      } catch (error) {
        return sent && !(error instanceof RefusedError)
          ? "uncertain"
          : "unavailable";
      }
    },
  };
}
