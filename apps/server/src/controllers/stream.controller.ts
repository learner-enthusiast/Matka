import { AppError } from "@matka/core";
import type { Signal } from "@matka/protocol";
import type { Signals } from "@matka/services/auth";
import type { Context } from "hono";
import { streamSSE } from "hono/streaming";
import type { HumanEnv } from "../types.ts";

export const streamLimits = {
  /** The page connects again with a new token, so access is checked often. */
  lifetimeMs: 60_000,
  heartbeatMs: 15_000,
  /** Open pages of one person. */
  perUser: 10,
  /** Different things to read again. More are replaced by one `ready`. */
  pending: 100,
} as const;

/** Server-sent events that say what changed, never what it says. */
export function createStreamController(
  signals: Pick<Signals, "users">,
  limits: { lifetimeMs: number; heartbeatMs: number } = streamLimits,
) {
  const open = new Map<string, number>();
  return {
    stream: (c: Context<HumanEnv>) => {
      const { userId } = c.get("human");
      const count = open.get(userId) ?? 0;
      if (count >= streamLimits.perUser) throw new AppError("RATE_LIMITED");
      open.set(userId, count + 1);
      const release = () => {
        const left = (open.get(userId) ?? 1) - 1;
        if (left > 0) open.set(userId, left);
        else open.delete(userId);
      };

      // Keyed, so repeated changes of one session need only one line.
      const pending = new Map<string, Signal>();
      let wake: () => void = () => undefined;
      const unsubscribe = signals.users.on(userId, (signal) => {
        if (pending.size >= streamLimits.pending) {
          pending.clear();
          pending.set("ready", { type: "ready" });
        } else if (!pending.has("ready"))
          pending.set(JSON.stringify(signal), signal);
        wake();
      });
      // Listening came first, so whatever the page reads after this line is
      // either complete or followed by a signal.
      pending.set("ready", { type: "ready" });

      c.header("Cache-Control", "no-store");
      c.header("X-Accel-Buffering", "no");
      return streamSSE(c, async (stream) => {
        const ends = Date.now() + limits.lifetimeMs;
        stream.onAbort(() => {
          wake();
        });
        try {
          while (!stream.aborted && Date.now() < ends) {
            const lines = [...pending.values()];
            pending.clear();
            for (const signal of lines)
              await stream.writeSSE({ data: JSON.stringify(signal) });
            if (pending.size) continue;
            const wait = Math.min(limits.heartbeatMs, ends - Date.now());
            let timer: NodeJS.Timeout | undefined;
            const woken = await new Promise<boolean>((resolve) => {
              wake = () => {
                resolve(true);
              };
              timer = setTimeout(() => {
                resolve(false);
              }, wait);
              if (stream.aborted) resolve(true);
            });
            clearTimeout(timer);
            if (!woken) await stream.write(": \n\n");
          }
        } finally {
          unsubscribe();
          release();
        }
      });
    },
  };
}
