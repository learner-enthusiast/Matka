import { listenDatabase } from "@matka/db";
import {
  BATCH_CHANNEL,
  CHANGE_CHANNEL,
  COMMAND_DISPATCH_CHANNEL,
  readCommandNotice,
} from "@matka/protocol";
import type { AuthRuntime } from "../auth.ts";

/**
 * Hears what workers and other servers committed and which commands are due,
 * and tells the connections of this process. A lost notice costs time and
 * nothing else: machines ask again, the relay repeats what is still
 * undelivered, and pages read again after every break.
 */
export function listenToOthers(
  connectionString: string,
  { batches, signals }: Pick<AuthRuntime, "batches" | "signals">,
) {
  const listeners = [
    listenDatabase({
      ...{ connectionString, channel: BATCH_CHANNEL },
      onMessage: (payload) => {
        batches.notice(payload);
      },
    }),
    listenDatabase({
      ...{ connectionString, channel: CHANGE_CHANNEL },
      onMessage: (payload) => {
        signals.hear(payload);
      },
      onGap: () => {
        signals.missed();
      },
    }),
    listenDatabase({
      ...{ connectionString, channel: COMMAND_DISPATCH_CHANNEL },
      onMessage(payload) {
        const notice = readCommandNotice(payload);
        if (notice)
          signals.devices.emit(notice.deviceId, {
            ...{ type: notice.kind ?? "intervention", id: notice.commandId },
          });
      },
    }),
  ];
  return {
    ready: async () => {
      await Promise.all(listeners.map(({ ready }) => ready));
    },
    close: async () => {
      await Promise.all(listeners.map((listener) => listener.close()));
    },
  };
}
