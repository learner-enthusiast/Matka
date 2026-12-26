import { MAX_ACTIVITY, type Activity, type SessionView } from "@matka/protocol";
import type { SessionEvent, HookName } from "@matka/protocol";

/** What became of a question or message that goes through the server. */
export type RemoteStep = Omit<
  Extract<Activity["what"], { kind: "remote" }>,
  "kind"
>;

/** The latest things that happened, in memory and bounded. */
export class ActivityFeed {
  private readonly entries: Activity[] = [];
  private readonly known = new Map<string, string>();
  private n = 0;
  private readonly now: () => number;
  constructor(now: () => number = Date.now) {
    this.now = now;
  }

  private add(view: SessionView, what: Activity["what"]) {
    const { agent, sessionId, status } = view;
    this.n += 1;
    this.entries.push({
      ...{ n: this.n, at: new Date(this.now()).toISOString() },
      ...{ agent, sessionId, status, what },
    });
    if (this.entries.length > MAX_ACTIVITY) this.entries.shift();
  }

  /** After a hook reported something about this session. */
  seen(view: SessionView) {
    const key = `${view.agent}:${view.sessionId}`;
    const state = `${view.instanceId}:${view.status}`;
    const before = this.known.get(key);
    if (before === state) return;
    this.known.delete(key);
    this.known.set(key, state);
    const [oldest] = this.known.keys();
    if (this.known.size > MAX_ACTIVITY && oldest) this.known.delete(oldest);
    // Of a tracked session, the event itself is shown.
    if (!before?.startsWith(view.instanceId))
      this.add(view, { kind: "discovered" });
    else if (!view.tracking?.active) this.add(view, { kind: "status" });
  }
  tracking(view: SessionView, active: boolean) {
    this.add(view, { kind: active ? "tracked" : "untracked" });
  }
  event(
    view: SessionView,
    { event, seq }: SessionEvent,
    hook: HookName | undefined,
  ) {
    this.add(view, {
      ...{ kind: "event", type: event.type, seq: Number(seq) },
      ...(hook ? { hook } : {}),
    });
  }

  remote(view: SessionView, step: RemoteStep) {
    this.add(view, { kind: "remote", ...step });
  }

  after(n: number): Activity[] {
    return this.entries.filter((entry) => entry.n > n);
  }
}
