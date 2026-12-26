import {
  liveMessageSchema,
  liveProtocols,
  ticketResponseSchema,
  type LiveRequest,
  type Signal,
  type WatchedPage,
} from "@matka/protocol";

/** `ended`: signed out, or not allowed. It does not try again. */
export type LiveState = "connecting" | "live" | "offline" | "ended";
export type LiveOptions = {
  /** The address over HTTPS. The connection uses the same one. */
  url: string;
  /** `fresh` asks for a token that no cache has seen. */
  getToken: (fresh?: boolean) => Promise<string | null>;
  onSignal: (signal: Signal) => void;
  onState: (state: LiveState) => void;
  signal: AbortSignal;
  request?: typeof fetch;
  /** Injected by tests, like the next one. */
  Socket?: typeof WebSocket;
  random?: () => number;
};
export type Watcher = {
  onPage: (page: WatchedPage) => void;
  /** The session does not exist for this person. */
  onEnd: () => void;
};
export type LiveConnection = {
  /** Settles when it ended for good. */
  done: Promise<void>;
  /**
   * Follows the output of one session until the returned function is called,
   * across broken connections and without repeating anything. `after` is the
   * last cursor that the caller already has.
   */
  watch: (sessionId: string, watcher: Watcher, after?: string) => () => void;
};

/** The server says something at least every 15 seconds. */
const SILENCE_MS = 40_000;
const REQUEST_MS = 10_000;
const BACKOFF_MS = 1_000;
const MAX_BACKOFF_MS = 30_000;

const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal.addEventListener("abort", done);
    if (signal.aborted) done();
  });

type Ticket = { ticket: string; renewAfterMs: number };

/**
 * Listens for changes until aborted. Every connection starts with `ready`,
 * after which everything is read again, so nothing is missed in between.
 */
export function listen(options: LiveOptions): LiveConnection {
  const { url, getToken, onSignal, onState, signal } = options;
  const request = options.request ?? fetch;
  const Socket = options.Socket ?? WebSocket;
  const random = options.random ?? Math.random;
  const watched = new Map<string, { watcher: Watcher; cursor?: string }>();
  let open: ((message: LiveRequest) => void) | undefined;

  /** `refused` when the server does not accept the sign-in. */
  async function getTicket(fresh: boolean): Promise<Ticket | "refused" | null> {
    const token = await getToken(fresh);
    // Signing out may have happened while waiting for the token.
    if (signal.aborted || !token) return null;
    const stop = new AbortController();
    const abort = () => {
      stop.abort();
    };
    const timer = setTimeout(abort, REQUEST_MS);
    signal.addEventListener("abort", abort);
    try {
      const response = await request(url + "/ticket", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
        credentials: "omit",
        redirect: "error",
        signal: stop.signal,
      });
      if (response.status === 401 || response.status === 403) return "refused";
      if (!response.ok) throw new Error("unavailable");
      return ticketResponseSchema.parse(await response.json());
    } finally {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
    }
  }

  const follow = (sessionId: string) => {
    const cursor = watched.get(sessionId)?.cursor;
    open?.({
      ...{ type: "watch", sessionId },
      ...(cursor === undefined ? {} : { after: cursor }),
    });
  };

  /** Settles when it closed. True if it ever worked. */
  const connect = ({ ticket, renewAfterMs }: Ticket) =>
    new Promise<boolean>((resolve) => {
      const socket = new Socket(
        url.replace(/^http/u, "ws"),
        liveProtocols(ticket),
      );
      let worked = false;
      let over = false;
      let silence: ReturnType<typeof setTimeout> | undefined;
      let renewal: ReturnType<typeof setTimeout> | undefined;
      const finish = () => {
        if (over) return;
        over = true;
        open = undefined;
        clearTimeout(silence);
        clearTimeout(renewal);
        signal.removeEventListener("abort", finish);
        socket.close();
        resolve(worked);
      };
      const heard = () => {
        clearTimeout(silence);
        silence = setTimeout(finish, SILENCE_MS);
      };
      const renew = (wait: number, fresh = false) => {
        renewal = setTimeout(() => {
          getTicket(fresh).then(
            (next) => {
              if (over) return;
              if (next && next !== "refused") {
                socket.send(
                  JSON.stringify({ type: "renew", ticket: next.ticket }),
                );
                renew(next.renewAfterMs);
              }
              // Once more with a new token. Then the next attempt decides.
              else if (next && !fresh) renew(0, true);
              else finish();
            },
            () => {
              // The server waits longer than this for a new ticket.
              if (!over) renew(Math.min(wait, 5_000));
            },
          );
        }, wait);
      };
      signal.addEventListener("abort", finish);
      if (signal.aborted) finish();
      heard();
      socket.onclose = finish;
      socket.onerror = finish;
      socket.onmessage = ({ data }: { data: unknown }) => {
        if (over) return;
        heard();
        let json: unknown;
        try {
          json = JSON.parse(String(data));
        } catch {
          return;
        }
        // A newer server may say things this page does not know.
        const message = liveMessageSchema.safeParse(json).data;
        if (!message || message.type === "alive") return;
        if (message.type === "terminal" || message.type === "unwatched") {
          const { sessionId } = message;
          const entry = watched.get(sessionId);
          if (!entry) return;
          if (message.type === "unwatched") {
            watched.delete(sessionId);
            entry.watcher.onEnd();
            return;
          }
          const { page, reset, cursor } = message;
          entry.cursor = cursor;
          entry.watcher.onPage({ page, reset, cursor });
          return;
        }
        if (message.type === "ready" && !worked) {
          worked = true;
          open = (next) => {
            socket.send(JSON.stringify(next));
          };
          renew(renewAfterMs);
          onState("live");
          for (const id of watched.keys()) follow(id);
        }
        onSignal(message);
      };
    });

  async function run() {
    let failures = 0;
    let refusals = 0;
    onState("connecting");
    while (!signal.aborted) {
      let worked = false;
      try {
        const ticket = await getTicket(refusals > 0);
        if (signal.aborted) return;
        // A token can expire on the way. A second refusal is meant.
        if (!ticket || (ticket === "refused" && ++refusals > 1)) {
          onState("ended");
          return;
        }
        if (ticket !== "refused") {
          refusals = 0;
          worked = await connect(ticket);
        }
      } catch {
        // Offline. The next attempt reads everything again.
      }
      // Callbacks may abort, which the compiler cannot see.
      if ((signal as { aborted: boolean }).aborted) return;
      onState("offline");
      if (worked) failures = 0;
      const limit = Math.min(MAX_BACKOFF_MS, BACKOFF_MS * 2 ** failures++);
      await pause(limit / 2 + random() * (limit / 2), signal);
    }
  }
  return {
    done: run(),
    watch(sessionId, watcher, after) {
      const entry = {
        watcher,
        ...(after === undefined ? {} : { cursor: after }),
      };
      // One at a time for each session. The newest counts.
      watched.set(sessionId, entry);
      follow(sessionId);
      return () => {
        if (watched.get(sessionId) !== entry) return;
        watched.delete(sessionId);
        open?.({ type: "unwatch", sessionId });
      };
    },
  };
}
