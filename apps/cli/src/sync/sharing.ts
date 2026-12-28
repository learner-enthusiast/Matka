import { randomUUID } from "node:crypto";
import {
  toRunEvent,
  TrackingError,
  type RunListener,
  type SessionRegistry,
} from "@matka/core/tracking";
import {
  continueRunRequestSchema,
  INGEST_VERSION,
  type ContinueRunResponse,
  type Destination,
  type SessionSelector,
  type SessionView,
  type SyncStatus,
} from "@matka/protocol";
import { ApiError } from "../auth/api.ts";
import type { Credentials } from "../auth/store.ts";
import type { DaemonApi } from "../link/api.ts";
import { StorageError } from "../local/files.ts";
import { Outbox, outboxPath, type Conversation } from "./outbox.ts";
import { accountKey } from "./account.ts";
import { Uploader, type UploaderDeps } from "./uploader.ts";

export type SharingOptions = Pick<UploaderDeps, "credentials"> & {
  api: (
    server: string,
  ) => ReturnType<UploaderDeps["api"]> &
    Partial<Pick<DaemonApi, "continueRun">>;
} & Partial<Pick<UploaderDeps, "link" | "minIntervalMs">>;

/** The server has this long to say which run a conversation has. */
const ASK_MS = 5_000;
export type Shared = { session: SessionView; changed: boolean };
type Runs = Extract<ContinueRunResponse, { status: "several" }>["runs"];

const conversationOf = (session: SessionView): Conversation => ({
  ...{ agent: session.agent, agentSessionId: session.sessionId },
  profile: session.profile,
});

/**
 * Connects tracking with the outbox and the uploader. Only a run that its
 * owner shared explicitly is ever written to the outbox.
 */
export class Sharing {
  private readonly outbox: Outbox | undefined;
  private readonly uploader: Uploader | undefined;
  readonly credentials: UploaderDeps["credentials"];
  private readonly api: SharingOptions["api"] | undefined;
  /** Tracking runs that lost an event and must never get another one. */
  private readonly broken = new Set<string>();

  constructor(home: string, options: SharingOptions) {
    this.credentials = options.credentials;
    try {
      this.outbox = new Outbox(outboxPath(home));
      // Nothing is tracked after a restart, so no run can continue. What was
      // stored before was agreed to, and is still delivered.
      this.outbox.finishAll("daemon_stopped");
    } catch (error) {
      // Local monitoring works without it. Status and doctor report this.
      if (!(error instanceof StorageError)) throw error;
      return;
    }
    this.api = options.api;
    this.uploader = new Uploader({ outbox: this.outbox, ...options });
  }

  linkChanged() {
    this.uploader?.linkChanged();
  }

  readonly listener: RunListener = {
    event: (event, status, hook) => {
      const { runId } = event;
      this.attempt(runId, (outbox) => {
        const stored = outbox.append(runId, toRunEvent(event, status, hook));
        if (stored !== "ignored") this.uploader?.wake();
      });
    },
    ended: (runId, reason) => {
      this.attempt(runId, (outbox) => {
        // Untracking withdraws consent. Any other end only stops new events.
        if (reason === "untracked")
          this.uploader?.cancel(outbox.discard(runId, reason));
        else if (outbox.finish(runId, reason)) this.uploader?.wake();
      });
      if (reason !== "session_ended") this.broken.delete(runId);
    },
  };

  /** A storage failure ends sharing. It never disturbs a hook. */
  private attempt(runId: string, action: (outbox: Outbox) => void) {
    if (!this.outbox || this.broken.has(runId)) return;
    try {
      action(this.outbox);
    } catch {
      this.broken.add(runId);
      try {
        this.outbox.finish(runId, "storage_failed");
        this.uploader?.wake();
      } catch {
        // The next start of the daemon closes it.
      }
    }
  }

  private usable(): Outbox {
    if (!this.outbox) throw new TrackingError("storage_failed");
    return this.outbox;
  }

  /**
   * Goes on sharing a conversation that is tracked again, in the same run. Only
   * if it was shared until the end, by the same account. An owner who stopped
   * that, or this machine's access, has to choose it anew.
   */
  goOn(session: SessionView): boolean {
    const { tracking } = session;
    if (!this.outbox || !tracking?.active) return false;
    this.broken.delete(tracking.runId);
    const conversation = conversationOf(session);
    try {
      const memory = this.outbox.agreed(conversation);
      if (!memory) return false;
      const changed = this.outbox.resume({
        ...{ conversation, memory, tracked: tracking.runId },
        event: { id: randomUUID(), status: session.status },
      });
      // Before anything is sent, the uploader checks that it is this account.
      if (changed) this.uploader?.wake();
      return changed;
    } catch {
      return false;
    }
  }

  async share(
    registry: SessionRegistry,
    selector: SessionSelector,
    destination: Destination,
    chosen?: string,
  ): Promise<Shared & { choose?: Runs }> {
    const outbox = this.usable();
    let account;
    try {
      account = await this.credentials();
    } catch (error) {
      if (error instanceof StorageError) throw new TrackingError("not_paired");
      throw error;
    }
    if (!account) throw new TrackingError("not_paired");
    if (
      account.server !== destination.server ||
      account.deviceId !== destination.deviceId
    )
      throw new TrackingError("destination_changed");
    const key = accountKey(account);
    // Whenever nothing is awaited, the session cannot change in between.
    const look = () => {
      const session = registry.get(selector);
      const { tracking } = session;
      if (!tracking?.active) throw new TrackingError("not_tracked");
      if (this.broken.has(tracking.runId))
        throw new TrackingError("storage_failed");
      return { session, tracked: tracking.runId };
    };
    const { session, tracked } = look();
    const isShared = () => outbox.summary(tracked)?.state === "active";
    if (isShared()) return { session: this.decorate(session), changed: false };
    const conversation = conversationOf(session);
    let memory = outbox.known(conversation, key);
    if (!memory?.certain && (memory ?? !registry.isNew(selector))) {
      const answer = await this.ask(
        account,
        conversation,
        memory?.run ?? chosen,
      );
      if (look().tracked !== tracked) throw new TrackingError("not_tracked");
      if (isShared())
        return { session: this.decorate(session), changed: false };
      const found =
        answer.status === "found"
          ? [answer]
          : answer.status === "several"
            ? answer.runs
            : [];
      // Several, or one that may belong to another directory of the agent.
      const unclear = conversation.profile && !memory && !chosen;
      if (answer.status === "several" || (unclear && found.length))
        return {
          ...{ session: this.decorate(session), changed: false },
          choose: found.map(({ runId, startedAt, lastEventAt }) => ({
            ...{ runId, startedAt, lastEventAt },
          })),
        };
      memory =
        answer.status === "found"
          ? {
              ...{ account: key, run: answer.runId, tracked },
              ...{ startedAt: answer.startedAt, lastSeq: answer.lastSeq },
              ...{
                lastAt: answer.lastEventAt,
                reason: memory?.reason ?? answer.endReason,
              },
              ...{ agreed: true, certain: false },
            }
          : undefined;
    }
    const startedAt = new Date().toISOString();
    try {
      if (memory)
        outbox.resume({
          ...{ conversation, memory, tracked },
          event: { id: randomUUID(), status: look().session.status },
        });
      else
        outbox.start({
          run: {
            id: randomUUID(),
            agent: session.agent,
            agentSessionId: session.sessionId,
            startedAt,
          },
          ...{ tracked, account: key, profile: session.profile },
          first: {
            id: randomUUID(),
            occurredAt: startedAt,
            status: look().session.status,
            event: { type: "tracking.started" },
          },
        });
    } catch (error) {
      if (error instanceof TrackingError) throw error;
      throw new TrackingError("storage_failed");
    }
    this.uploader?.wake();
    return { session: this.decorate(session), changed: true };
  }

  /** Which run the server has. It accepts nothing older for it any more. */
  private async ask(
    { server, token }: Credentials,
    { agent, agentSessionId }: Conversation,
    runId: string | undefined,
  ): Promise<ContinueRunResponse> {
    const api = this.api?.(server);
    if (!api?.continueRun) throw new TrackingError("unreachable");
    try {
      return await api.continueRun(
        token,
        continueRunRequestSchema.parse({
          ...{ v: INGEST_VERSION, agent, agentSessionId },
          ...(runId ? { runId } : {}),
        }),
        AbortSignal.timeout(ASK_MS),
      );
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      throw new TrackingError(
        error.failure === "unauthorized" ? "not_paired" : "unreachable",
      );
    }
  }

  unshare(registry: SessionRegistry, selector: SessionSelector) {
    const session = registry.get(selector);
    const outbox = this.usable();
    const runId = session.tracking?.runId;
    const runs = runId ? outbox.discard(runId, "unshared") : [];
    this.uploader?.cancel(runs);
    // Also when it was only going to go on once it is tracked again.
    const withdrawn = outbox.withdraw(conversationOf(session), "unshared");
    // Decorated as it is now: withdrawn, whatever the server still learns.
    return { session, changed: runs.length > 0 || withdrawn };
  }

  /** Untracking also takes back that it may go on by itself. */
  forget(session: SessionView) {
    try {
      this.outbox?.withdraw(conversationOf(session), "untracked");
    } catch {
      // Then it cannot be sent either.
    }
  }

  /** The server's ID for a tracking run that is shared now. */
  sharedRun(tracked: string): string | undefined {
    const summary = this.outbox?.summary(tracked);
    return summary?.state === "active" ? summary.runId : undefined;
  }

  /** For logout. The server ends the runs when it revokes the credential. */
  withdraw() {
    const runs = this.usable().clear();
    this.uploader?.cancelAll();
    return { runs };
  }

  decorate(session: SessionView): SessionView {
    const runId = session.tracking?.runId;
    const sharing = runId && this.outbox?.summary(runId);
    return sharing ? { ...session, sharing } : session;
  }

  status(): SyncStatus {
    if (!this.outbox || !this.uploader)
      return {
        ...{ state: "paused", problem: "storage", server: null },
        ...{ shared: 0, blocked: 0, queued: 0 },
        ...{ oldestAt: null, lastAcknowledgedAt: null, retryAt: null },
      };
    const { oldest, acknowledged, ...totals } = this.outbox.totals();
    const upload = this.uploader.status();
    const idle = this.outbox.isEmpty();
    return {
      ...upload,
      ...totals,
      state: idle ? "off" : upload.state,
      oldestAt: oldest === null ? null : new Date(oldest).toISOString(),
      lastAcknowledgedAt: acknowledged,
    };
  }

  /** Ends all sharing and gives the last events a moment to arrive. */
  async stop(flushMs: number) {
    if (!this.outbox || !this.uploader) return;
    try {
      this.outbox.finishAll("daemon_stopped");
    } catch {
      // The next start does it.
    }
    await this.uploader.stop(flushMs);
    this.outbox.close();
  }
}
