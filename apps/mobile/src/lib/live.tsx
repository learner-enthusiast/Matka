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
import { AppState } from "react-native";
import { useIsFocused } from "expo-router";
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
import type { Signal } from "@matka/protocol";
import { advice, strictFetch } from "./api";

type Listener = (signal: Signal) => void;
type Live = {
  /** For following output. Absent until it was opened. */
  connection: LiveConnection | undefined;
  state: LiveState;
  /** The app is on screen. Otherwise nothing is open and nothing is read. */
  awake: boolean;
  subscribe: (listener: Listener) => () => void;
  /** Unsent text by question. In memory only, and of this account only. */
  drafts: Map<string, string[]>;
};
const LiveContext = createContext<Live | undefined>(undefined);

/** A notification shade over the app is no reason to stop listening. */
function useAwake() {
  const [awake, setAwake] = useState(AppState.currentState !== "background");
  useEffect(() => {
    const change = AppState.addEventListener("change", (next) => {
      setAwake(next !== "background");
    });
    return () => {
      change.remove();
    };
  }, []);
  return awake;
}

/**
 * One connection for the app while it is on screen. It is mounted below the key of
 * the signed-in person, so signing out or switching ends it and drops drafts.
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
  const awake = useAwake();
  const [state, setState] = useState<LiveState>("connecting");
  const [connection, setConnection] = useState<LiveConnection>();
  const [listeners] = useState(() => new Set<Listener>());
  const [drafts] = useState(() => new Map<string, string[]>());
  useEffect(() => {
    if (!awake) return;
    const abort = new AbortController();
    const opened = listen({
      ...{ url, getToken, signal: abort.signal, request: strictFetch },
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
  }, [url, getToken, listeners, awake]);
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
    () => ({ state, awake, drafts, connection, subscribe }),
    [state, awake, drafts, connection, subscribe],
  );
  return <LiveContext.Provider value={live}>{children}</LiveContext.Provider>;
}
export function useLive(): Live {
  const live = useContext(LiveContext);
  if (!live) throw new Error("LiveProvider is missing");
  return live;
}

export type Resource<T> = Reading<T> & Pick<Reader, "refresh">;

/**
 * Keeps what `createReader` reads while it is needed. Coming back to it reads
 * again, and shows the earlier content until then.
 */
export function useResource<T>(
  load: (options: { signal: AbortSignal }) => Promise<T>,
  concerns: (signal: Signal) => boolean,
  { gapMs = LATER_MS, shown = true } = {},
): Resource<T> {
  const { subscribe, awake } = useLive();
  const [value, setValue] = useState<Reading<T>>(nothingRead);
  const latest = useRef(concerns);
  useEffect(() => {
    latest.current = concerns;
  });
  const reader = useRef<Reader>(undefined);
  const needed = awake && shown;
  useEffect(() => {
    if (!needed) return;
    const current = createReader({
      ...{ load, subscribe, gapMs, onChange: setValue, advice },
      concerns: (signal) => latest.current(signal),
    });
    reader.current = current;
    return () => {
      reader.current = undefined;
      current.close();
    };
  }, [load, subscribe, gapMs, needed]);
  const refresh = useCallback(
    () => reader.current?.refresh() ?? Promise.resolve(),
    [],
  );
  return { ...value, refresh };
}

/** For a screen: other tabs and screens below it stop reading. */
export function useScreenResource<T>(
  load: (options: { signal: AbortSignal }) => Promise<T>,
  concerns: (signal: Signal) => boolean,
  gapMs?: number,
) {
  const shown = useIsFocused();
  return useResource(load, concerns, {
    shown,
    ...(gapMs === undefined ? {} : { gapMs }),
  });
}
