import { setTimeout as delay } from "node:timers/promises";
import { describeError, type Logger } from "@matka/logger";

const INTERVAL_MS = 5_000;

type Expiring = { expireDue(): Promise<unknown> };

/** Records questions and messages that expired. */
export function startSweeper(
  expiring: readonly Expiring[],
  logger: Logger,
  intervalMs = INTERVAL_MS,
) {
  const abort = new AbortController();
  async function loop() {
    while (!abort.signal.aborted) {
      try {
        for (const item of expiring) await item.expireDue();
      } catch (error) {
        logger.warn("sweep failed", describeError(error));
      }
      await delay(intervalMs, undefined, { signal: abort.signal }).catch(
        () => undefined,
      );
    }
  }
  const done = loop();
  return {
    stop() {
      abort.abort();
      return done;
    },
  };
}
