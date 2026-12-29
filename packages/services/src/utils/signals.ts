import { randomUUID } from "node:crypto";
import { announce, type DatabaseExecutor, type MatkaDatabase } from "@matka/db";
import {
  CHANGE_CHANNEL,
  changeNoticeSchema,
  MAX_CHANGES,
  type Change,
  type ChangeNotice,
  type DeviceNotice,
  type Signal,
} from "@matka/protocol";

type Listener<T> = (notice: T) => void;

class Topic<T> {
  private readonly listeners = new Map<string, Set<Listener<T>>>();

  on(key: string, listener: Listener<T>): () => void {
    const set = this.listeners.get(key) ?? new Set();
    set.add(listener);
    this.listeners.set(key, set);
    return () => {
      set.delete(listener);
      if (!set.size && this.listeners.get(key) === set)
        this.listeners.delete(key);
    };
  }
  emit(key: string, notice: T) {
    // A copy, because a listener may remove itself.
    for (const listener of [...(this.listeners.get(key) ?? [])]) {
      try {
        listener(notice);
      } catch {
        // One broken connection must not affect others, or the caller.
      }
    }
  }
  emitAll(notice: T) {
    for (const key of [...this.listeners.keys()]) this.emit(key, notice);
  }
  get size() {
    return this.listeners.size;
  }
}

/**
 * Tells open connections of this process that something was committed. A lost
 * notice is harmless: everyone reads the database again when they connect, and
 * after the process may have missed something. See `publish` for how it
 * reaches other processes.
 */
export class Signals {
  /** Names this process in what it tells the others. */
  readonly source = randomUUID();
  readonly users = new Topic<Signal>();
  readonly devices = new Topic<DeviceNotice>();
  /** By session. After `missed`, either of the others may have happened. */
  readonly terminals = new Topic<"stored" | "deleted" | "missed">();
  /** Machines that are connected to this process. */
  readonly online = new Set<string>();

  emit(changes: readonly Change[]) {
    for (const change of changes)
      if (change.to === "user") this.users.emit(change.userId, change.signal);
      else if (change.to === "device")
        this.devices.emit(change.deviceId, change.notice);
      else this.terminals.emit(change.sessionId, change.what);
  }

  /** From another process. Its own notices come back and are left out. */
  hear(payload: string) {
    let json: unknown;
    try {
      json = JSON.parse(payload);
    } catch {
      return;
    }
    const { data } = changeNoticeSchema.safeParse(json);
    if (data && data.from !== this.source) this.emit(data.changes);
  }

  /** Something may have been missed, so everyone reads again. */
  missed() {
    this.users.emitAll({ type: "ready" });
    this.terminals.emitAll("missed");
  }
}

/**
 * A transaction that tells what it changed: other processes with the commit
 * itself, and this one right after. Nothing is told when it is rolled back.
 */
export async function publish<T>(
  db: MatkaDatabase,
  signals: Signals,
  run: (
    tx: DatabaseExecutor,
    tell: (...changes: Change[]) => void,
  ) => Promise<T>,
): Promise<T> {
  const changes: Change[] = [];
  const result = await db.transaction(async (tx) => {
    const result = await run(tx, (...more) => {
      changes.push(...more);
    });
    for (let from = 0; from < changes.length; from += MAX_CHANGES)
      await announce(
        tx,
        CHANGE_CHANNEL,
        JSON.stringify({
          from: signals.source,
          changes: changes.slice(from, from + MAX_CHANGES),
        } satisfies ChangeNotice),
      );
    return result;
  });
  signals.emit(changes);
  return result;
}

/** One question changed: for its owner's pages, and for its machine. */
export function questionChange(
  target: { userId: string; deviceId: string; runId: string; id: string },
  machine = true,
): Change[] {
  const { userId, deviceId, runId, id } = target;
  return [
    {
      ...{ to: "user", userId },
      signal: { type: "intervention", sessionId: runId, id },
    },
    ...(machine
      ? ([
          { to: "device", deviceId, notice: { type: "intervention", id } },
        ] satisfies Change[])
      : []),
  ];
}
/** Only for the pages of its owner. The machine is told apart from that. */
export const launchChange = (userId: string, id: string): Change => ({
  ...{ to: "user", userId, signal: { type: "launch", id } },
});
export const sessionChange = (userId: string, sessionId: string): Change => ({
  ...{ to: "user", userId, signal: { type: "session", sessionId } },
});
