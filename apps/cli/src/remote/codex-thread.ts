import { realpath, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, isAbsolute, join } from "node:path";
import type { NativeCommandId } from "@matka/protocol";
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
/** Codex drops a message that it took if its turn is stopped before. */
export type MessageFate =
  /** It is part of the conversation. */
  | "read"
  /** The turn that took it is still running. */
  | "waiting"
  /** Somebody stopped the turn first. The message is gone. */
  | "interrupted"
  /** The turn ended without it. */
  | "dropped"
  | "unknown";
export type CodexThreads = {
  /** Whether a message can reach this very session now. */
  isIdle: (threadId: string) => Promise<boolean>;
  send: (threadId: string, text: string) => Promise<SendResult>;
  /**
   * Starts a turn with a message, or adds it to the turn that is running, and
   * returns the ID of that turn. `begin` is asked right before, and false
   * stops it. Only `fate` tells whether the message was read.
   */
  prompt: (
    threadId: string,
    message: { id: string; text: string },
    begin: () => boolean,
  ) => Promise<Exclude<SendResult, "started"> | { turnId: string }>;
  fate: (
    threadId: string,
    message: { id: string; turnId: string },
  ) => Promise<MessageFate>;
  /**
   * Runs one of Codex's own commands in an idle session, by its typed call and
   * never as text. `begin` is asked right before, and false stops it.
   */
  command: (
    threadId: string,
    command: NativeCommandId,
    begin: () => boolean,
  ) => Promise<SendResult>;
};

/** What the command of the same name does in Codex's own interface. */
const commandCalls: Record<NativeCommandId, readonly [string, object]> = {
  compact: ["thread/compact/start", {}],
  review: ["review/start", { target: { type: "uncommittedChanges" } }],
};

const TIMEOUT_MS = 3_000;
const responseSchema = z.looseObject({
  id: z.number(),
  result: z.looseObject({}).optional(),
});
const threadSchema = z.looseObject({
  thread: z.looseObject({
    id: z.string(),
    status: z.looseObject({
      type: z.string(),
      activeFlags: z.array(z.string()).optional(),
    }),
  }),
});
const turnsSchema = z.looseObject({
  data: z.array(
    z.looseObject({
      id: z.string(),
      status: z.string(),
      completedAt: z.number().nullish(),
    }),
  ),
});
const itemsSchema = z.looseObject({
  data: z.array(
    z.looseObject({ item: z.looseObject({ clientId: z.string().nullish() }) }),
  ),
  nextCursor: z.string().nullish(),
});
const steerSchema = z.looseObject({ turnId: z.string() });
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

/** Undefined unless this very session is loaded in the shared server. */
async function statusOf({ call }: Session, threadId: string) {
  // Reading a thread that is not loaded here would find only its history.
  const { data } = z
    .looseObject({ data: z.array(z.string()) })
    .parse(await call("thread/loaded/list", {}));
  if (!data.includes(threadId)) return undefined;
  const { thread } = threadSchema.parse(
    await call("thread/read", { threadId, includeTurns: false }),
  );
  return thread.id === threadId ? thread.status : undefined;
}
const idle = async (session: Session, threadId: string) =>
  (await statusOf(session, threadId))?.type === "idle";

/** What to call to give the session a message now, if anything. */
async function wayIn(session: Session, threadId: string) {
  const status = await statusOf(session, threadId);
  if (status?.type === "idle") return ["turn/start", {}] as const;
  // The text would not be the answer that Codex waits for.
  if (
    status?.type !== "active" ||
    status.activeFlags?.includes("waitingOnUserInput")
  )
    return undefined;
  const { data } = turnsSchema.parse(
    await session.call("thread/turns/list", { threadId, limit: 1 }),
  );
  const [turn] = data;
  // Codex refuses it if another turn runs by then.
  return turn?.status === "inProgress"
    ? (["turn/steer", { expectedTurnId: turn.id }] as const)
    : undefined;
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
    async prompt(threadId, { id, text }, begin) {
      let sent = false;
      try {
        return await connected(path, async (session) => {
          const way = await wayIn(session, threadId);
          if (!way || !begin()) return "unavailable";
          sent = true;
          const [method, details] = way;
          const result = await session.call(method, {
            ...{ threadId, input: [{ type: "text", text }] },
            ...{ clientUserMessageId: id, ...details },
          });
          return {
            turnId:
              method === "turn/steer"
                ? steerSchema.parse(result).turnId
                : turnSchema.parse(result).turn.id,
          };
        });
      } catch (error) {
        return sent && !(error instanceof RefusedError)
          ? "uncertain"
          : "unavailable";
      }
    },
    async command(threadId, command, begin) {
      let sent = false;
      try {
        return await connected(path, async (session) => {
          if (!(await idle(session, threadId)) || !begin())
            return "unavailable";
          sent = true;
          const [method, details] = commandCalls[command];
          await session.call(method, { threadId, ...details });
          return "started";
        });
      } catch (error) {
        return sent && !(error instanceof RefusedError)
          ? "uncertain"
          : "unavailable";
      }
    },
    async fate(threadId, { id, turnId }) {
      try {
        return await connected(path, async ({ call }) => {
          // The state first. Whatever that turn read is listed by then.
          const { data } = turnsSchema.parse(
            await call("thread/turns/list", { threadId, limit: 10 }),
          );
          const turn = data.find((one) => one.id === turnId);
          // The list of turns names only the first message of each.
          const items = itemsSchema.parse(
            await call("thread/items/list", {
              ...{ threadId, turnId, sortDirection: "desc", limit: 50 },
            }),
          );
          if (items.data.some(({ item }) => item.clientId === id))
            return "read";
          if (!turn) return "unknown";
          // One that only just started can be called interrupted, too.
          if (turn.status === "inProgress" || !turn.completedAt)
            return "waiting";
          if (items.nextCursor) return "unknown";
          return turn.status === "interrupted" ? "interrupted" : "dropped";
        });
      } catch {
        return "unknown";
      }
    },
  };
}
