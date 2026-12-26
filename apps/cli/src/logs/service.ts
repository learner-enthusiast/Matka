import { existsSync } from "node:fs";
import type { LogStatus } from "@matka/protocol";
import { replaceReceiver } from "../runtime/manager.ts";
import type { Runs } from "../runtime/runs.ts";
import {
  DELAYED_AFTER,
  LogDelivery,
  type BatchLink,
  type DeliveryOptions,
} from "./delivery.ts";
import { LogStore, logsPath } from "./store.ts";

/** The last lines of a session arrive just after its end was reported. */
const TAIL_MS = 1_000;
export type LogOptions = {
  /** The daemon's connection. Absent when a test does without one. */
  link?: BatchLink;
  delivery?: DeliveryOptions;
  tailMs?: number;
};

const isAlive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

/** The daemon's part: consent to send, delivery, and lost receivers. */
export class TerminalLogs {
  private store: LogStore | undefined;
  private failed = false;
  private delivery: LogDelivery | undefined;
  private readonly tails = new Map<string, NodeJS.Timeout>();
  /** Runs without a receiver at the last check. */
  private missing = new Set<string>();
  private readonly home: string;
  private readonly runs: Runs | undefined;
  private readonly options: LogOptions;

  constructor(home: string, runs: Runs | undefined, options: LogOptions = {}) {
    this.home = home;
    this.runs = runs;
    this.options = options;
    // Nothing is shared any more after a restart. The rest is still sent.
    this.attempt((store) => {
      store.completeAll();
    });
  }

  /** Opens the file once somebody has chosen to keep output. */
  private attempt<T>(action: (store: LogStore) => T): T | undefined {
    try {
      if (!this.store) {
        if (!existsSync(logsPath(this.home))) return undefined;
        const store = new LogStore(this.home);
        this.store = store;
        const { link, delivery: options = {} } = this.options;
        if (link) this.delivery = new LogDelivery({ store, link, options });
      }
      const result = action(this.store);
      this.failed = false;
      return result;
    } catch {
      // Tracking, events and answers do not depend on this.
      this.failed = true;
      return undefined;
    }
  }

  get canSend() {
    return this.options.link !== undefined;
  }
  /** False when its output is not kept, so there is nothing to send. */
  agree(consent: Parameters<LogStore["agree"]>[0]): boolean {
    return this.attempt((store) => store.agree(consent)) ?? false;
  }
  wake() {
    this.attempt(() => {
      this.delivery?.wake();
    });
  }
  withdraw(shared: string): boolean {
    this.cancelTail(shared);
    return this.attempt((store) => store.withdraw(shared)) ?? false;
  }
  withdrawRun(run: string): boolean {
    const upload = this.attempt((store) => store.upload(run));
    return upload ? this.withdraw(upload.shared) : false;
  }
  withdrawAll() {
    this.attempt((store) => store.keepOnly(undefined));
  }
  /** The shared run ended by itself. */
  complete(shared: string) {
    if (this.tails.has(shared)) return;
    const timer = setTimeout(() => {
      this.tails.delete(shared);
      this.attempt((store) => {
        store.complete(shared);
      });
      this.delivery?.wake();
    }, this.options.tailMs ?? TAIL_MS);
    this.tails.set(shared, timer);
  }
  private cancelTail(shared: string) {
    clearTimeout(this.tails.get(shared));
    this.tails.delete(shared);
  }

  /** Looks after runs whose receiver is gone. Called every few seconds. */
  check() {
    const missing = new Set<string>();
    this.attempt((store) => {
      for (const { run: id, state, pid } of store.captures()) {
        if (state === "ended" || (pid !== null && isAlive(pid))) continue;
        const run = this.runs?.get(id);
        if (run?.state === "starting") continue;
        // A receiver may be about to start or to write its last lines.
        missing.add(id);
        if (!this.missing.has(id)) continue;
        if (run?.state !== "running") store.finish(id);
        else if (state === "on") {
          missing.delete(id);
          void replaceReceiver(run, this.home).catch(() => undefined);
        }
      }
      store.expire();
    });
    this.missing = missing;
  }

  status(): LogStatus {
    const none = { streams: 0, blocked: 0, records: 0, bytes: 0, lost: 0 };
    const totals = this.attempt((store) => store.totals());
    const link = this.options.link;
    const state =
      this.failed || this.delivery?.working === false
        ? "storage"
        : !link
          ? "absent"
          : !link.open
            ? "offline"
            : (totals?.failures ?? 0) >= DELAYED_AFTER
              ? "delayed"
              : "ready";
    if (!totals) return { state, ...none, persistedAt: null };
    const { streams, blocked, records, bytes, lost, persistedAt } = totals;
    return {
      ...{ state, streams, blocked, records, bytes, lost },
      persistedAt: persistedAt ? new Date(persistedAt).toISOString() : null,
    };
  }

  stop() {
    for (const timer of this.tails.values()) clearTimeout(timer);
    this.delivery?.stop();
    this.store?.close();
    this.store = undefined;
  }
}
