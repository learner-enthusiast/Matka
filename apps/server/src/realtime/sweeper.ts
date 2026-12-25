import { setTimeout as delay } from "node:timers/promises";
import { describeError, type Logger } from "@matka/logger";
import type { InterventionService } from "@matka/services/auth";

const INTERVAL_MS = 5_000;

/** Records questions that expired without an answer. */
export function startSweeper(
  interventions: Pick<InterventionService, "expireDue">,
  logger: Logger,
  intervalMs = INTERVAL_MS,
) {
  const abort = new AbortController();
  async function loop() {
    while (!abort.signal.aborted) {
      try {
        await interventions.expireDue();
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
