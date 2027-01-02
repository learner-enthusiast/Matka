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
  createReader,
  LATER_MS,
  listen,
  nothingRead,
  type LiveConnection,
  type LiveState,
  type Reader,
  type Reading,
} from "@matka/client";
import { found, lost } from "./notify";

type Listener = (signal: Signal) => void;
type Live = {
  /** For following output. Absent until it was opened. */
  connection: LiveConnection | undefined;
  state: LiveState;
  subscribe: (listener: Listener) => () => void;
  /** Unsent text by question. It ends with the page and the account. */
  drafts: Map<string, string[]>;
};
const LiveContext = createContext<Live | undefined>(undefined);

/**
 * One connection for the page. It is mounted below the key of the signed-in user,
 * so signing out or switching accounts ends it and drops every draft.
 */
export function LiveProvider({
  url,
  getToken,
  children,
}: {
  url: string;
  getToken: (fresh?: boolean) => Promise<string | null>;
  children: ReactNode;
}) {
  const [state, setState] = useState<LiveState>("connecting");
  const [connection, setConnection] = useState<LiveConnection>();
  const [listeners] = useState(() => new Set<Listener>());
  const [drafts] = useState(() => new Map<string, string[]>());
  useEffect(() => {
    const abort = new AbortController();
    const opened = listen({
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
    setConnection(opened);
    return () => {
      abort.abort();
    };
  }, [url, getToken, listeners]);
  // The same one as long as the provider lives, so a change of the state does
  // not make every reader start over.
  const subscribe = useCallback(
    (listener: Listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    [listeners],
  );
  const live = useMemo(
    () => ({ state, drafts, connection, subscribe }),
    [state, drafts, connection, subscribe],
  );
  return <LiveContext.Provider value={live}>{children}</LiveContext.Provider>;
}
export function useLive(): Live {
  const live = useContext(LiveContext);
  if (!live) throw new Error("LiveProvider is missing");
  return live;
}

export type Resource<T> = Reading<T> & Pick<Reader, "refresh">;

/** Keeps what `createReader` reads for as long as this is on the page. */
export function useResource<T>(
  load: (options: { signal: AbortSignal }) => Promise<T>,
  concerns: (signal: Signal) => boolean,
  gapMs = LATER_MS,
): Resource<T> {
  const { subscribe } = useLive();
  const [value, setValue] = useState<Reading<T>>(nothingRead);
  const latest = useRef(concerns);
  useEffect(() => {
    latest.current = concerns;
  });
  const reader = useRef<Reader>(undefined);
  useEffect(() => {
    const current = createReader({
      ...{ load, subscribe, gapMs, onChange: setValue },
      concerns: (signal) => latest.current(signal),
    });
    reader.current = current;
    return current.close;
  }, [load, subscribe, gapMs]);
  const refresh = useCallback(
    () => reader.current?.refresh() ?? Promise.resolve(),
    [],
  );
  // One notice for the page, wherever the person has scrolled to.
  const { error } = value;
  const [part] = useState(() => ({}));
  useEffect(() => {
    if (error) lost(part, error, refresh);
    else found(part);
  }, [part, error, refresh]);
  useEffect(
    () => () => {
      found(part, true);
    },
    [part],
  );
  return { ...value, refresh };
}

const words: Record<LiveState, string> = {
  live: "Live",
  connecting: "Connecting…",
  offline: "Not live. Trying to reconnect…",
  ended: "Not live. Reload the page to sign in again.",
};
const dots: Record<LiveState, string> = {
  live: "bg-reply",
  connecting: "animate-beat bg-work",
  offline: "animate-beat bg-fail",
  ended: "bg-fail",
};
/** Always present, so a change is announced and never moves the page. */
export function LiveStatus() {
  const { state } = useLive();
  return (
    <div className="flex min-h-8 items-center gap-2 text-body leading-5 text-muted-foreground">
      <span
        aria-hidden
        className={`size-2.5 shrink-0 rounded-full ${dots[state]}`}
      />
      <p role="status">{words[state]}</p>
    </div>
  );
}
