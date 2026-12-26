import pg from "pg";
import { sql } from "drizzle-orm";
import type { DatabaseExecutor } from "./models/executor.ts";

/** PostgreSQL refuses longer ones. */
const MAX_PAYLOAD_BYTES = 7_900;
const channelName = /^[a-z_]{1,40}$/u;

/**
 * Tells every process that listens. Inside a transaction it is sent with the
 * commit, or not at all. It can be lost, so it may only save someone a wait.
 */
export async function announce(
  db: DatabaseExecutor,
  channel: string,
  payload: string,
): Promise<void> {
  if (Buffer.byteLength(payload) > MAX_PAYLOAD_BYTES)
    throw new Error("Notification is too long");
  await db.execute(sql`SELECT pg_notify(${channel}, ${payload})`);
}

export type DatabaseListener = {
  /** Settles once it listens for the first time. */
  ready: Promise<void>;
  close: () => Promise<void>;
};
/**
 * Listens on a connection of its own and connects again when it breaks.
 * `onGap` runs after each break, because something may have been missed.
 */
export function listenDatabase(options: {
  connectionString: string;
  channel: string;
  onMessage: (payload: string) => void;
  onGap?: () => void;
  retryMs?: number;
}): DatabaseListener {
  const { connectionString, channel, onMessage, onGap } = options;
  if (!channelName.test(channel)) throw new Error("Invalid channel");
  const retryMs = options.retryMs ?? 1_000;
  let closed = false;
  let client: pg.Client | undefined;
  let timer: NodeJS.Timeout | undefined;
  let first = true;
  let settle: () => void = () => undefined;
  const ready = new Promise<void>((resolve) => {
    settle = resolve;
  });
  const connect = async () => {
    const next = new pg.Client({
      ...{ connectionString, connectionTimeoutMillis: 5_000, keepAlive: true },
    });
    client = next;
    let over = false;
    const again = () => {
      if (over) return;
      over = true;
      void next.end().catch(() => undefined);
      if (!closed) timer = setTimeout(() => void connect(), retryMs);
    };
    next.on("error", again);
    next.on("end", again);
    next.on("notification", ({ payload }) => {
      if (payload) onMessage(payload);
    });
    try {
      await next.connect();
      await next.query(`LISTEN ${channel}`);
      if (!first) onGap?.();
      first = false;
      settle();
    } catch {
      again();
    }
  };
  void connect();
  return {
    ready,
    async close() {
      closed = true;
      clearTimeout(timer);
      settle();
      await client?.end().catch(() => undefined);
    },
  };
}
