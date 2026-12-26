import type { Signal } from "@matka/protocol";
import {
  deadline,
  isLimited,
  isSignedOut,
  isUnreached,
  problem,
  type Advice,
} from "./api.ts";

export type Reading<T> = {
  data: T | undefined;
  error: string;
  /** When `data` was read, by the clock of this device. */
  readAt: number | undefined;
};
export const nothingRead = { data: undefined, error: "", readAt: undefined };

/** At least this long between two readings that signals caused. */
export const SOON_MS = 1_000;
export const LATER_MS = 3_000;
/** The server's limit is per minute, so asking sooner is mostly in vain. */
const LIMITED_MS = 10_000;

export type ReaderOptions<T> = {
  load: (options: { signal: AbortSignal }) => Promise<T>;
  concerns: (signal: Signal) => boolean;
  subscribe: (listener: (signal: Signal) => void) => () => void;
  onChange: (change: (old: Reading<T>) => Reading<T>) => void;
  gapMs?: number;
  advice?: Advice | undefined;
};
export type Reader = { refresh: () => Promise<void>; close: () => void };

/**
 * Reads something now and again whenever a signal concerns it. Requests never
 * overlap, so an older answer cannot replace a newer one, and a change during
 * a request causes one more. When the server was not reached it tries again by
 * itself, since the stream may have survived and will not say anything new.
 *
 * The first signal is followed at once, and a burst of them by one reading at
 * its end. Otherwise a few busy sessions would use up the server's limit.
 */
export function createReader<T>(options: ReaderOptions<T>): Reader {
  const { load, concerns, subscribe, onChange, advice } = options;
  const { gapMs = LATER_MS } = options;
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
        onChange(() => ({ data, error: "", readAt: Date.now() }));
    } catch (cause) {
      if (abort.signal.aborted) return;
      // Keeps what is shown, except when the person may not see it.
      const signedOut = isSignedOut(cause);
      onChange((old) => ({
        ...(signedOut ? { data: undefined, readAt: undefined } : old),
        error: problem(cause, advice),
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
  void refresh();
  const unsubscribe = subscribe((signal) => {
    if (signal.type !== "ready" && !concerns(signal)) return;
    soon ??= setTimeout(
      () => void refresh(),
      Math.max(0, began + gapMs - performance.now()),
    );
  });
  return {
    refresh,
    close: () => {
      abort.abort();
      clearTimeout(retry);
      clearTimeout(soon);
      unsubscribe();
    },
  };
}
