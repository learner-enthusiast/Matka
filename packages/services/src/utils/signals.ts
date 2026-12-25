import type { Signal } from "@matka/protocol";

/** Something was committed that concerns one person or one machine. */
export type DeviceNotice =
  /** An answer is ready, or a question closed. */
  | { type: "intervention"; id: string }
  /** The machine lost its access. */
  | { type: "revoked" };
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
  get size() {
    return this.listeners.size;
  }
}

/**
 * Tells open connections of this process that something changed. Services call
 * it only after their transaction committed. A lost notice is harmless:
 * everyone reads the database again when they connect. It does not reach other
 * processes, so only one server may run. See docs/remote-answers.md.
 */
export class Signals {
  readonly users = new Topic<Signal>();
  readonly devices = new Topic<DeviceNotice>();
}
