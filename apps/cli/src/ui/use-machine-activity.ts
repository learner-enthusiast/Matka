import { MAX_ACTIVITY, type Activity, type LocalResult } from "@matka/protocol";
import { useEffect, useState } from "react";
import { DaemonError } from "../local/client.ts";
import type { Context } from "../commands/registry.ts";
import { daemonClient } from "../commands/sessions.ts";

/** Asks a program on this machine, never the network. */
const INTERVAL_MS = 1_000;

export type MachineFeed =
  | { state: "stopped" }
  | { state: "silent" }
  | {
      state: "running";
      status: LocalResult<"status">;
      readAt: number;
      entries: readonly Activity[];
    };

/** What the daemon reports. Undefined when it is not wanted or not known. */
export function useMachineActivity(context: Context, wanted: boolean) {
  const [feed, setFeed] = useState<MachineFeed>();
  useEffect(() => {
    if (!wanted) return;
    const stop = new AbortController();
    const { signal } = stop;
    const client = daemonClient(context);
    let startedAt: string | undefined;
    let entries: readonly Activity[] = [];
    let timer: NodeJS.Timeout | undefined;
    async function read() {
      try {
        const status = await client.request("status", {}, { signal });
        // Another daemon counts from the beginning.
        if (status.startedAt !== startedAt) entries = [];
        startedAt = status.startedAt;
        const after = entries.at(-1)?.n ?? 0;
        const next = await client.request("activity", { after }, { signal });
        entries = [...entries, ...next.entries].slice(-MAX_ACTIVITY);
        if (!signal.aborted)
          setFeed({
            ...{ state: "running", status, entries },
            readAt: Date.now(),
          });
      } catch (error) {
        if (signal.aborted) return;
        const absent =
          error instanceof DaemonError && error.code === "not_running";
        setFeed({ state: absent ? "stopped" : "silent" });
      }
      if (!signal.aborted) timer = setTimeout(() => void read(), INTERVAL_MS);
    }
    void read();
    return () => {
      stop.abort();
      clearTimeout(timer);
    };
  }, [context, wanted]);
  return feed;
}
