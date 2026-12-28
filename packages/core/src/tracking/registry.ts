import {
  LOCAL_PROTOCOL_VERSION,
  MAX_LISTED_SESSIONS,
  type AgentKind,
  type AgentStatus,
  type ControlAction,
  type HookName,
  type LocalErrorCode,
  type Observation,
  type SessionEvent,
  type SessionSelector,
  type SessionView,
} from "@matka/protocol";
import { nextStatus } from "./status.ts";

export const limits = {
  sessions: MAX_LISTED_SESSIONS,
  tracked: 32,
  eventsPerRun: 500,
  recentIds: 256,
  /** Silence after which a session can no longer be chosen from outside. */
  staleMs: 30 * 60_000,
  /** How long to remember sessions that nobody tracks. */
  untrackedMs: 12 * 3_600_000,
  endedMs: 10 * 60_000,
  /** Even a tracked session is forgotten after this much silence. */
  trackedMs: 24 * 3_600_000,
} as const;

/** What was tracked of one conversation. It goes on when that is resumed. */
type Run = {
  id: string;
  startedAt: number;
  /** False once the instance ended. Its events stay readable for a while. */
  active: boolean;
  seq: bigint;
  events: SessionEvent[];
};
type Session = {
  agent: AgentKind;
  sessionId: string;
  profile: string | undefined;
  instanceId: string;
  project: string | undefined;
  status: AgentStatus;
  firstSeenAt: number;
  lastSeenAt: number;
  /** When the newest event that was applied happened. */
  statusAt: number;
  /** When this instance was opened. Ends from before belong to another. */
  openedAt: number;
  /** Seen from its very first moment, so nobody can know it from before. */
  isNew: boolean;
  run: Run | undefined;
  /** What was tracked before it was resumed, until it is tracked again. */
  past: Run | undefined;
  /** Bounded list used to drop repeated deliveries. */
  recent: string[];
};

export class TrackingError extends Error {
  readonly code: LocalErrorCode;
  constructor(code: LocalErrorCode) {
    super(code);
    this.code = code;
  }
}

export type RunEnd = "session_ended" | "resumed" | "untracked" | "expired";
/**
 * Follows tracked runs, synchronously and in order. A run can end more than
 * once, for example when an ended one is untracked later.
 */
export type RunListener = {
  event: (
    event: SessionEvent,
    status: AgentStatus,
    hook: HookName | undefined,
    toolKey: string | undefined,
  ) => void;
  ended: (runId: string, reason: RunEnd) => void;
};

type Options = {
  listener?: RunListener;
  now?: () => number;
  newId: () => string;
  /** Folder names are dropped on arrival unless this is set. */
  keepProjectNames?: boolean;
};
export type Change = { session: SessionView; changed: boolean };

const iso = (time: number) => new Date(time).toISOString();
const keyOf = ({
  agent,
  sessionId,
  profile = "",
}: Pick<Observation, "agent" | "sessionId" | "profile">) =>
  `${agent}:${profile}:${sessionId}`;

/**
 * Knows every session that hooks reported and which of them a person chose to
 * track. Pure state in memory: no files, clocks or sockets of its own. After a
 * restart nothing is tracked.
 */
export class SessionRegistry {
  private readonly sessions = new Map<string, Session>();
  private readonly now: () => number;
  private readonly newId: () => string;
  private readonly keepProjectNames: boolean;
  private readonly listener: RunListener | undefined;
  constructor(options: Options) {
    this.now = options.now ?? Date.now;
    this.newId = options.newId;
    this.listener = options.listener;
    this.keepProjectNames = options.keepProjectNames ?? false;
  }

  /** Applies one hook report. `id` identifies the delivery. */
  observe(id: string, observation: Observation): void {
    this.prune();
    this.apply(id, observation);
  }

  /** An exact command given inside the session, so its identity is certain. */
  control(id: string, action: ControlAction, observation: Observation): Change {
    this.prune();
    const { agent, sessionId, occurredAt, project, profile } = observation;
    const session = this.apply(id, {
      ...{ agent, sessionId, occurredAt },
      ...(profile ? { profile } : {}),
      ...(project ? { project } : {}),
    });
    if (!session) throw new TrackingError("limit_reached");
    if (action === "status") return this.changeOf(session, false);
    return action === "start" ? this.start(session) : this.stop(session);
  }

  list(): SessionView[] {
    this.prune();
    return [...this.sessions.values()]
      .sort((a, b) => b.lastSeenAt - a.lastSeenAt)
      .map((session) => this.view(session));
  }

  counts() {
    this.prune();
    const all = [...this.sessions.values()];
    return {
      sessions: all.filter((session) => session.status !== "ended").length,
      tracked: all.filter((session) => session.run?.active).length,
    };
  }

  track(selector: SessionSelector): Change {
    const session = this.find(selector);
    if (session.run?.active) return this.changeOf(session, false);
    // From outside, only a session that is demonstrably alive can be chosen.
    if (session.status === "ended" || this.isStale(session))
      throw new TrackingError("not_live");
    return this.start(session);
  }

  /** The session a selector names, without changing anything. */
  get(selector: SessionSelector): SessionView {
    return this.view(this.find(selector));
  }

  /** Names the session of a hook, also when another has the same ID. */
  selectorOf(
    one: Pick<Observation, "agent" | "sessionId" | "profile">,
  ): SessionSelector {
    const { agent, sessionId: id } = one;
    const instanceId = this.sessions.get(keyOf(one))?.instanceId;
    return { agent, id, ...(instanceId ? { instanceId } : {}) };
  }

  /** False when the conversation may have been known before this daemon. */
  isNew(selector: SessionSelector): boolean {
    return this.find(selector).isNew;
  }

  untrack(selector: SessionSelector): Change {
    return this.stop(this.find(selector));
  }

  events(
    selector: SessionSelector,
    limit: number,
  ): { session: SessionView; events: SessionEvent[] } {
    const session = this.find(selector);
    if (!session.run) throw new TrackingError("not_tracked");
    return {
      session: this.view(session),
      events: session.run.events.slice(-limit),
    };
  }

  private start(session: Session): Change {
    if (session.run?.active) return this.changeOf(session, false);
    if (this.counts().tracked >= limits.tracked)
      throw new TrackingError("limit_reached");
    // The same conversation goes on in the same run, with its events.
    session.run = session.run ??
      session.past ?? {
        id: this.newId(),
        startedAt: this.now(),
        active: true,
        seq: 0n,
        events: [],
      };
    session.run.active = true;
    session.past = undefined;
    return this.changeOf(session, true);
  }

  /** Forgets the run and everything collected for it, at once. */
  private stop(session: Session): Change {
    session.run ??= session.past;
    const changed = session.run !== undefined;
    this.close(session, "untracked");
    session.run = undefined;
    session.past = undefined;
    return this.changeOf(session, changed);
  }

  private close({ run }: Session, reason: RunEnd) {
    if (!run) return;
    run.active = false;
    this.listener?.ended(run.id, reason);
  }

  private apply(id: string, observation: Observation): Session | undefined {
    const { event, toolCallId } = observation;
    const key = keyOf(observation);
    const at = Date.parse(observation.occurredAt);
    let session = this.sessions.get(key);

    if (session && this.isRepeat(session, id, event?.type, toolCallId))
      return session;
    // The process before this one took long to say that it ended.
    if (session && event?.type === "session.ended" && at < session.openedAt)
      return session;
    const reopened =
      session &&
      ((event?.type === "session.started" &&
        ["resume", "clear", "fork"].includes(event.source)) ||
        // Something newer than the end shows that the conversation is open
        // again. Something older was only delivered late.
        // Some agents say more than once that it ended.
        (session.status === "ended" &&
          event?.type !== "session.ended" &&
          at > session.statusAt));
    if (!session || reopened) {
      // The same conversation in a new instance starts untracked.
      if (session) this.close(session, "resumed");
      else if (!this.makeRoom()) return undefined;
      session = this.open(observation, at, session);
      this.isRepeat(session, id, event?.type, toolCallId);
      this.sessions.set(key, session);
    }
    if (session.status === "ended") return session;
    session.lastSeenAt = this.now();
    if (this.keepProjectNames && observation.project)
      session.project = observation.project;
    if (!event) return session;

    if (at >= session.statusAt) {
      session.status = nextStatus(session.status, event);
      session.statusAt = at;
    }
    const { run } = session;
    if (!run?.active) return session;
    run.seq += 1n;
    const entry: SessionEvent = {
      v: LOCAL_PROTOCOL_VERSION,
      id,
      runId: run.id,
      seq: run.seq.toString(),
      occurredAt: observation.occurredAt,
      event,
    };
    run.events.push(entry);
    if (run.events.length > limits.eventsPerRun) run.events.shift();
    const { hook, toolKey } = observation;
    this.listener?.event(entry, session.status, hook, toolKey);
    if (session.status === "ended") this.close(session, "session_ended");
    return session;
  }

  private open(
    { agent, sessionId, profile, event }: Observation,
    at: number,
    before: Session | undefined,
  ): Session {
    const now = this.now();
    return {
      ...{ agent, sessionId, profile },
      instanceId: this.newId(),
      project: undefined,
      status: "unknown",
      firstSeenAt: now,
      lastSeenAt: now,
      ...{ statusAt: at, openedAt: at },
      isNew:
        !before &&
        event?.type === "session.started" &&
        ["startup", "clear", "fork"].includes(event.source),
      run: undefined,
      past: before?.run ?? before?.past,
      recent: [],
    };
  }

  /** True for a delivery or a tool call step that was already applied. */
  private isRepeat(
    session: Session,
    id: string,
    type: string | undefined,
    toolCallId: string | undefined,
  ) {
    const keys = [id];
    if (type && toolCallId) keys.push(`${type}:${toolCallId}`);
    if (keys.some((key) => session.recent.includes(key))) return true;
    session.recent.push(...keys);
    session.recent.splice(0, session.recent.length - limits.recentIds);
    return false;
  }

  private find(selector: SessionSelector): Session {
    this.prune();
    const candidates = [...this.sessions.values()].filter(
      ({ agent, instanceId }) =>
        (!selector.agent || agent === selector.agent) &&
        (!selector.instanceId || instanceId === selector.instanceId),
    );
    const exact = candidates.filter(
      ({ sessionId }) => sessionId === selector.id,
    );
    const matches = exact.length
      ? exact
      : candidates.filter(
          ({ sessionId }) =>
            selector.id.length === 8 && sessionId.endsWith(selector.id),
        );
    const [session] = matches;
    if (!session) throw new TrackingError("not_found");
    if (matches.length > 1) throw new TrackingError("ambiguous");
    return session;
  }

  private isStale = (session: Session) =>
    this.now() - session.lastSeenAt > limits.staleMs;

  private prune() {
    for (const [key, session] of this.sessions) {
      const { run, status, lastSeenAt } = session;
      const age = this.now() - lastSeenAt;
      const limit = run
        ? limits.trackedMs
        : status === "ended"
          ? limits.endedMs
          : limits.untrackedMs;
      if (age <= limit) continue;
      this.close(session, "expired");
      this.sessions.delete(key);
    }
  }

  /** Drops the quietest untracked session when the registry is full. */
  private makeRoom(): boolean {
    if (this.sessions.size < limits.sessions) return true;
    let quietest: [string, Session] | undefined;
    for (const entry of this.sessions)
      if (
        !entry[1].run?.active &&
        (!quietest || entry[1].lastSeenAt < quietest[1].lastSeenAt)
      )
        quietest = entry;
    if (!quietest) return false;
    this.close(quietest[1], "expired");
    return this.sessions.delete(quietest[0]);
  }

  private changeOf(session: Session, changed: boolean): Change {
    return { session: this.view(session), changed };
  }

  private view(session: Session): SessionView {
    const { run, project, profile } = session;
    return {
      agent: session.agent,
      sessionId: session.sessionId,
      ...(profile ? { profile } : {}),
      instanceId: session.instanceId,
      ...(project ? { project } : {}),
      status: session.status,
      stale: session.status !== "ended" && this.isStale(session),
      firstSeenAt: iso(session.firstSeenAt),
      lastSeenAt: iso(session.lastSeenAt),
      tracking: run
        ? {
            runId: run.id,
            active: run.active,
            startedAt: iso(run.startedAt),
            events: run.events.length,
          }
        : null,
    };
  }
}
