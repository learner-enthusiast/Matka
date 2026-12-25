"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Signal } from "@matka/protocol";
import {
  deadline,
  isLimited,
  isSignedOut,
  isUnreached,
  problem,
} from "../lib/api";
import { listen, type LiveState } from "../lib/live";

type Listener = (signal: Signal) => void;
type Live = {
  state: LiveState;
  subscribe: (listener: Listener) => () => void;
  /** Unsent text by question. It ends with the page and the account. */
  drafts: Map<string, string[]>;
};
const LiveContext = createContext<Live | undefined>(undefined);

/**
 * One stream for the page. It is mounted below the key of the signed-in user,
 * so signing out or switching accounts ends it and drops every draft.
 */
export function LiveProvider({
  url,
  getToken,
  children,
}: {
  url: string;
  getToken: () => Promise<string | null>;
  children: ReactNode;
}) {
  const [state, setState] = useState<LiveState>("connecting");
  const [listeners] = useState(() => new Set<Listener>());
  const [drafts] = useState(() => new Map<string, string[]>());
  useEffect(() => {
    const abort = new AbortController();
    void listen({
      url,
      getToken,
      signal: abort.signal,
      onState: (next) => {
        if (!abort.signal.aborted) setState(next);
      },
      onSignal: (signal) => {
        if (!abort.signal.aborted)
          for (const listener of [...listeners]) listener(signal);
      },
    });
    return () => {
      abort.abort();
    };
  }, [url, getToken, listeners]);
  const live = useMemo(
    () => ({
      state,
      drafts,
      subscribe: (listener: Listener) => {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
    }),
    [state, drafts, listeners],
  );
  return <LiveContext.Provider value={live}>{children}</LiveContext.Provider>;
}
export function useLive(): Live {
  const live = useContext(LiveContext);
  if (!live) throw new Error("LiveProvider is missing");
  return live;
}

export type Resource<T> = {
  data: T | undefined;
  error: string;
  /** When `data` was read, in this browser's time. */
  readAt: number | undefined;
  refresh: () => Promise<void>;
};

/** At least this long between two readings that signals caused. */
export const SOON_MS = 1_000;
const LATER_MS = 3_000;
/** The server's limit is per minute, so asking sooner is mostly in vain. */
const LIMITED_MS = 10_000;

/**
 * Reads something now and again whenever a signal concerns it. Requests never
 * overlap, so an older answer cannot replace a newer one, and a change during
 * a request causes one more. When the server was not reached it tries again by
 * itself, since the stream may have survived and will not say anything new.
 *
 * The first signal is followed at once, and a burst of them by one reading at
 * its end. Otherwise a few busy sessions would use up the server's limit.
 */
export function useResource<T>(
  load: (options: { signal: AbortSignal }) => Promise<T>,
  concerns: (signal: Signal) => boolean,
  gapMs = LATER_MS,
): Resource<T> {
  const { subscribe } = useLive();
  const [value, setValue] = useState<Omit<Resource<T>, "refresh">>({
    ...{ data: undefined, error: "", readAt: undefined },
  });
  const latest = useRef(concerns);
  useEffect(() => {
    latest.current = concerns;
  });
  const runner = useRef<{ refresh: () => Promise<void> }>(undefined);
  useEffect(() => {
    const abort = new AbortController();
    let running: Promise<void> | undefined;
    let again = false;
    let failures = 0;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let soon: ReturnType<typeof setTimeout> | undefined;
    let began = -Infinity;
    const once = async () => {
      const signal = AbortSignal.any([abort.signal, deadline().signal]);
      began = performance.now();
      try {
        const data = await load({ signal });
        failures = 0;
        if (!abort.signal.aborted)
          setValue({ data, error: "", readAt: Date.now() });
      } catch (cause) {
        if (abort.signal.aborted) return;
        // Keeps what is shown, except when the person may not see it.
        const signedOut = isSignedOut(cause);
        setValue((old) => ({
          ...(signedOut ? { data: undefined, readAt: undefined } : old),
          error: problem(cause),
        }));
        const limited = isLimited(cause);
        if (limited || isUnreached(cause)) {
          const least = limited ? LIMITED_MS : 1_000;
          const limit = Math.min(30_000, least * 2 ** failures++);
          retry = setTimeout(
            () => void refresh(),
            limit / 2 + Math.random() * (limit / 2),
          );
        }
      }
    };
    const refresh = () => {
      if (running) {
        again = true;
        return running;
      }
      running = (async () => {
        do {
          again = false;
          clearTimeout(retry);
          clearTimeout(soon);
          soon = undefined;
          await once();
          // Set by other callers while waiting.
        } while ((again as boolean) && !abort.signal.aborted);
        running = undefined;
      })();
      return running;
    };
    runner.current = { refresh };
    void refresh();
    const unsubscribe = subscribe((signal) => {
      if (signal.type !== "ready" && !latest.current(signal)) return;
      soon ??= setTimeout(
        () => void refresh(),
        Math.max(0, began + gapMs - performance.now()),
      );
    });
    return () => {
      abort.abort();
      clearTimeout(retry);
      clearTimeout(soon);
      unsubscribe();
    };
  }, [load, subscribe, gapMs]);
  const refresh = useCallback(
    () => runner.current?.refresh() ?? Promise.resolve(),
    [],
  );
  return { ...value, refresh };
}

const words: Record<Exclude<LiveState, "live">, string> = {
  connecting: "Connecting…",
  offline: "Not live. Trying to reconnect…",
  ended: "Not live. Reload the page to sign in again.",
};
/** Always present, so a change is announced and never moves the page. */
export function LiveStatus() {
  const { state } = useLive();
  return (
    <p role="status" className="min-h-5 text-body text-muted-foreground">
      {state === "live" ? "Live" : words[state]}
    </p>
  );
}
