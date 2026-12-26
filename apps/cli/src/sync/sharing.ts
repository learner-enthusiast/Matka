import { randomUUID } from "node:crypto";
import {
  toRunEvent,
  TrackingError,
  type RunListener,
  type SessionRegistry,
} from "@matka/core/tracking";
import type {
  Destination,
  SessionSelector,
  SessionView,
  SyncStatus,
} from "@matka/protocol";
import { createApi } from "../auth/api.ts";
import { Store } from "../auth/store.ts";
import { StorageError } from "../local/files.ts";
import { Outbox, outboxPath } from "./outbox.ts";
import { accountKey, Uploader, type UploaderDeps } from "./uploader.ts";

export type SharingOptions = Partial<
  Pick<UploaderDeps, "credentials" | "api" | "minIntervalMs">
>;

/**
 * Connects tracking with the outbox and the uploader. Only a run that its
 * owner shared explicitly is ever written to the outbox.
 */
export class Sharing {
  private readonly outbox: Outbox | undefined;
  private readonly uploader: Uploader | undefined;
  readonly credentials: UploaderDeps["credentials"];
  /** Tracking runs that lost an event and must never get another one. */
  private readonly broken = new Set<string>();

  constructor(home: string, options: SharingOptions = {}) {
    const store = new Store(home);
    this.credentials = options.credentials ?? (() => store.readCredentials());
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
    this.uploader = new Uploader({
      outbox: this.outbox,
      credentials: this.credentials,
      api: options.api ?? ((server) => createApi(server)),
      ...(options.minIntervalMs === undefined
        ? {}
        : { minIntervalMs: options.minIntervalMs }),
    });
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

  async share(
    registry: SessionRegistry,
    selector: SessionSelector,
    destination: Destination,
  ): Promise<{ session: SessionView; changed: boolean }> {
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
    // From here on synchronous, so the session cannot change in between.
    const session = registry.get(selector);
    const { tracking } = session;
    if (!tracking?.active) throw new TrackingError("not_tracked");
    if (this.broken.has(tracking.runId))
      throw new TrackingError("storage_failed");
    if (outbox.summary(tracking.runId)?.state === "active")
      return { session: this.decorate(session), changed: false };
    const startedAt = new Date().toISOString();
    try {
      outbox.start({
        run: {
          id: randomUUID(),
          agent: session.agent,
          agentSessionId: session.sessionId,
          startedAt,
        },
        tracked: tracking.runId,
        account: accountKey(account),
        first: {
          id: randomUUID(),
          occurredAt: startedAt,
          status: session.status,
          event: { type: "tracking.started" },
        },
      });
    } catch {
      throw new TrackingError("storage_failed");
    }
    this.uploader?.wake();
    return { session: this.decorate(session), changed: true };
  }

  unshare(registry: SessionRegistry, selector: SessionSelector) {
    const session = registry.get(selector);
    const outbox = this.usable();
    const runId = session.tracking?.runId;
    const runs = runId ? outbox.discard(runId, "unshared") : [];
    this.uploader?.cancel(runs);
    // Decorated as it is now: withdrawn, whatever the server still learns.
    return { session, changed: runs.length > 0 };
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
