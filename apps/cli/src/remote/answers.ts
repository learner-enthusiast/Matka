import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { adapters } from "@matka/adapters";
import {
  InterventionBook,
  TrackingError,
  type Change,
  type RunEnd,
  type RunListener,
  type SessionRegistry,
} from "@matka/core/tracking";
import {
  INTERVENTION_VERSION,
  MAX_OPEN_INTERVENTIONS,
  type AgentKind,
  type CancelReason,
  type Destination,
  type InterventionDecision,
  type InterventionRequest,
  type LocalResult,
  type Observation,
  type RemoteStatus,
  type ServerFrame,
  type SessionSelector,
  type SessionView,
} from "@matka/protocol";
import { ApiError, type Api } from "../auth/api.ts";
import type { Credentials } from "../auth/store.ts";
import { StorageError } from "../local/files.ts";
import type { Sharing } from "../sync/sharing.ts";
import { accountKey } from "../sync/uploader.ts";
import { codexThreads, type CodexThreads } from "./codex-thread.ts";
import { Journal, journalPath } from "./journal.ts";
import { DeviceSocket } from "./socket.ts";

export type RemoteOptions = {
  credentials?: () => Promise<Credentials | undefined>;
  api?: (server: string) => Pick<Api, "remote" | "register" | "report">;
  codex?: CodexThreads;
  cooldownMs?: number;
  /** Shortens every wait for an answer. */
  waitMs?: number;
};

/** The server must have stored the question by then, or the hook goes on. */
const REGISTER_MS = 5_000;
/** How long to try again while the server does not answer at all. */
const LOST_MS = 1_500;
/** A hook that was told to wait has this long to do so. */
const CLAIM_MS = 3_000;
/** A hook that got an answer has this long to say that it passed it on. */
const HANDOFF_MS = 5_000;
/** How long an idle session can be sent a message. */
const REPLY_MS = 3_600_000;
const MAX_REPORT_DELAY_MS = 30_000;

/** One session whose owner lets the dashboard answer. */
type Grant = {
  tracked: string;
  /** The shared run, which is what the server knows. */
  runId: string;
  agent: AgentKind;
  sessionId: string;
  account: string;
};
type Question = {
  id: string;
  grant: Grant;
  kind: InterventionRequest["kind"];
  registered: boolean;
  registering: Promise<void>;
  deadline: number;
  timer: NodeJS.Timeout;
  claimed: boolean;
  answer: (decision: InterventionDecision | null) => void;
  answered: Promise<InterventionDecision | null>;
};

const endReasons: Record<RunEnd, CancelReason> = {
  session_ended: "session_ended",
  resumed: "session_moved_on",
  untracked: "sharing_ended",
  expired: "sharing_ended",
};

/**
 * Lets the dashboard answer the questions of chosen sessions. The agent's own
 * prompt always remains the fallback: whenever something is missing, late or
 * broken, the hook is told to go on without an answer.
 */
export class RemoteAnswers {
  private readonly journal: Journal | undefined;
  private readonly book = new InterventionBook();
  private readonly socket: DeviceSocket;
  private readonly grants = new Map<string, Grant>();
  private readonly questions = new Map<string, Question>();
  private readonly credentials: () => Promise<Credentials | undefined>;
  private readonly api: NonNullable<RemoteOptions["api"]>;
  private readonly codex: CodexThreads;
  private readonly sharing: Sharing;
  private readonly options: RemoteOptions;
  private registry: SessionRegistry | undefined;
  private reporting: Promise<void> | undefined;
  private consent: Promise<unknown> = Promise.resolve();
  /** Sessions being turned on. They have no grant yet. */
  private enabling = 0;
  private readonly stopping = new AbortController();

  constructor(
    home: string,
    sharing: Sharing,
    options: RemoteOptions &
      Required<Pick<RemoteOptions, "credentials" | "api">>,
  ) {
    this.sharing = sharing;
    this.options = options;
    this.credentials = options.credentials;
    this.api = options.api;
    this.codex = options.codex ?? codexThreads();
    try {
      this.journal = new Journal(journalPath(home));
    } catch (error) {
      // Sharing works without it. Turning on remote answers reports this.
      if (!(error instanceof StorageError)) throw error;
    }
    this.socket = new DeviceSocket({
      account: this.credentials,
      open: () =>
        this.book.open().filter((id) => this.questions.get(id)?.registered),
      onFrame: (frame) => {
        this.receive(frame);
      },
      onRefused: () => {
        this.revoked();
      },
      ...(options.cooldownMs === undefined
        ? {}
        : { cooldownMs: options.cooldownMs }),
    });
    this.report();
  }

  /** Needed to look at a session again after waiting for something. */
  connect(registry: SessionRegistry) {
    this.registry = registry;
  }

  readonly listener: RunListener = {
    event: (event, _status, _hook, toolKey) => {
      const { runId, event: body } = event;
      const grant = this.grants.get(runId);
      if (!grant) return;
      for (const { id, reason } of this.book.settledBy(runId, body, toolKey))
        this.settle(id, reason);
      if (body.type === "turn.completed" || body.type === "turn.interrupted")
        void this.offerReply(grant);
    },
    ended: (runId, reason) => {
      this.revoke(runId, endReasons[reason]);
    },
  };

  decorate(session: SessionView): SessionView {
    const runId = session.tracking?.runId;
    return runId && this.grants.has(runId)
      ? { ...session, remote: true }
      : session;
  }
  status(): RemoteStatus {
    return {
      sessions: this.grants.size,
      waiting: this.book.open().length,
      connection: this.socket.status(),
    };
  }

  // Consent

  async enable(
    registry: SessionRegistry,
    selector: SessionSelector,
    destination: Destination,
  ): Promise<Change> {
    if (!this.journal) throw new TrackingError("storage_failed");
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
    const before = this.shared(registry, selector);
    if (this.grants.has(before.tracked))
      return { session: this.view(registry, selector), changed: false };
    let grant: Grant;
    this.enabling++;
    try {
      await this.setConsent(account);
      // The session may have ended or changed while the server answered.
      const now = this.shared(registry, selector);
      if (now.tracked !== before.tracked || now.runId !== before.runId)
        throw new TrackingError("not_shared");
      grant = { ...now, account: accountKey(account) };
      this.grants.set(now.tracked, grant);
    } finally {
      this.enabling--;
      this.release();
    }
    const session = this.view(registry, selector);
    if (session.status === "idle" || session.status === "interrupted")
      void this.offerReply(grant);
    return { session, changed: true };
  }

  /** The session, if its events reach the server. Anything else is refused. */
  private shared(registry: SessionRegistry, selector: SessionSelector) {
    const session = this.sharing.decorate(registry.get(selector));
    const { tracking, sharing, agent, sessionId } = session;
    if (!tracking?.active || sharing?.state !== "active")
      throw new TrackingError("not_shared");
    return {
      ...{ tracked: tracking.runId, runId: sharing.runId },
      ...{ agent, sessionId },
    };
  }
  private view = (registry: SessionRegistry, selector: SessionSelector) =>
    this.decorate(this.sharing.decorate(registry.get(selector)));

  /** One change at a time, so an older one can never win. */
  private setConsent(account: Credentials) {
    const change = this.consent.then(() =>
      this.api(account.server).remote(
        account.token,
        { v: INTERVENTION_VERSION, enabled: true },
        AbortSignal.timeout(REGISTER_MS),
      ),
    );
    this.consent = change.catch(() => undefined);
    return change.catch((error: unknown) => {
      if (error instanceof ApiError)
        throw new TrackingError(
          error.failure === "unauthorized" ? "not_paired" : "unreachable",
        );
      throw error;
    });
  }

  disable(registry: SessionRegistry, selector: SessionSelector): Change {
    const session = registry.get(selector);
    const runId = session.tracking?.runId;
    const changed = runId !== undefined && this.revoke(runId, "remote_off");
    return { session: this.view(registry, selector), changed };
  }

  /** Withdraws consent for one run. Nothing of it is delivered from here on. */
  revoke(tracked: string, reason: CancelReason): boolean {
    if (!this.grants.delete(tracked)) return false;
    for (const { id } of this.book.of(tracked)) this.settle(id, reason);
    this.release();
    return true;
  }

  /**
   * Tells the server when no session is left. Only a second lock, since the
   * server also refuses closed questions. Whether it is still true is decided
   * when its turn comes, so it never undoes a session that was just turned on.
   */
  private release() {
    const unused = () =>
      !this.grants.size && !this.enabling && !this.stopping.signal.aborted;
    if (!unused()) return;
    this.consent = this.consent
      .then(async () => {
        const account = await this.credentials();
        if (account && unused())
          await this.api(account.server).remote(
            account.token,
            { v: INTERVENTION_VERSION, enabled: false },
            AbortSignal.timeout(REGISTER_MS),
          );
      })
      .catch(() => undefined);
  }

  /** For logout. The server closes the questions with the credential. */
  withdraw() {
    this.revoked();
    try {
      this.journal?.clear();
    } catch {
      // It holds no content, and another account cannot report from it.
    }
  }
  private revoked() {
    this.grants.clear();
    for (const id of [...this.questions.keys()])
      this.settle(id, "access_revoked");
    this.socket.update();
  }

  // Questions

  /** Decides at once whether a hook should wait. Never throws. */
  ask(
    registry: SessionRegistry,
    { agent, sessionId, toolKey }: Observation,
    request: InterventionRequest,
  ): LocalResult<"ask"> {
    const no = { interventionId: null, waitMs: 0 };
    try {
      const { tracking } = registry.get({ agent, id: sessionId });
      const grant = tracking?.active && this.grants.get(tracking.runId);
      if (!grant || request.kind === "reply") return no;
      const waitMs = this.options.waitMs ?? adapters[agent].waitMs;
      const question = this.open(grant, request, waitMs, toolKey);
      if (!question) return no;
      setTimeout(() => {
        if (!question.claimed) this.settle(question.id, "receiver_gone");
      }, CLAIM_MS).unref();
      return { interventionId: question.id, waitMs };
    } catch {
      return no;
    }
  }

  private open(
    grant: Grant,
    request: InterventionRequest,
    waitMs: number,
    toolKey?: string,
  ): Question | undefined {
    if (
      !this.journal ||
      this.stopping.signal.aborted ||
      !adapters[grant.agent].capabilities.remote[request.kind] ||
      this.book.size >= MAX_OPEN_INTERVENTIONS
    )
      return undefined;
    const id = randomUUID();
    this.journal.open(id, grant.account);
    this.book.add({ id, runId: grant.tracked, request, toolKey });
    let answer: Question["answer"] = () => undefined;
    const answered = new Promise<InterventionDecision | null>((resolve) => {
      answer = resolve;
    });
    const question: Question = {
      ...{ id, grant, kind: request.kind, answer, answered },
      ...{ registered: false, claimed: false },
      registering: Promise.resolve(),
      deadline: Date.now() + waitMs,
      timer: setTimeout(() => {
        this.settle(id, "timed_out");
      }, waitMs),
    };
    this.questions.set(id, question);
    question.registering = this.register(question, request).catch(() => {
      this.settle(id, "timed_out");
    });
    return question;
  }

  /**
   * Stores the question on the server before anyone relies on it. When no
   * answer comes, the server may have stored it all the same, and a person may
   * be answering it. Asking again with the same ID is harmless.
   */
  private async register(question: Question, request: InterventionRequest) {
    const { id, grant, deadline, kind } = question;
    const until = Date.now() + REGISTER_MS;
    // An agent waits for a question, but nobody for an offer.
    const patience = Date.now() + (kind === "reply" ? REGISTER_MS : LOST_MS);
    const signal = AbortSignal.any([
      AbortSignal.timeout(REGISTER_MS),
      this.stopping.signal,
    ]);
    while (this.book.has(id) && Date.now() < until) {
      const account = await this.credentials();
      if (!account || accountKey(account) !== grant.account) break;
      const seconds = Math.floor((deadline - Date.now()) / 1_000);
      if (seconds < 5) break;
      let result;
      try {
        result = await this.api(account.server).register(
          account.token,
          {
            ...{ v: INTERVENTION_VERSION, id, runId: grant.runId, request },
            ttlSeconds: Math.min(seconds, 3_600),
          },
          signal,
        );
      } catch (error) {
        const lost =
          error instanceof ApiError &&
          ["unreachable", "unavailable"].includes(error.failure);
        if (!lost || Date.now() > patience) throw error;
        await delay(200, undefined, { signal });
        continue;
      }
      if (result.status === "registered") {
        question.registered = true;
        this.socket.update();
        return;
      }
      if (result.reason !== "unknown_run") break;
      // The run's first events are still on their way.
      await delay(200, undefined, { signal });
    }
    this.settle(id, "timed_out");
  }

  /** The hook's side of the wait. Its connection ends when the hook does. */
  async wait(
    id: string,
    gone: AbortSignal,
  ): Promise<InterventionDecision | null> {
    const question = this.questions.get(id);
    if (!question || question.claimed || question.kind === "reply") return null;
    question.claimed = true;
    const stop = () => {
      // Has no effect once an answer is on its way.
      this.settle(id, "receiver_gone");
    };
    gone.addEventListener("abort", stop);
    if (gone.aborted) stop();
    try {
      return await question.answered;
    } finally {
      gone.removeEventListener("abort", stop);
    }
  }

  /** The agent has the answer. What it does with it is a separate matter. */
  handed(id: string) {
    this.finish(id, { outcome: "handed_off" });
  }

  private receive(frame: Exclude<ServerFrame, { type: "ready" }>) {
    const question = this.questions.get(frame.id);
    if (!question) return;
    const { id, grant, kind } = question;
    if (frame.type === "closed") {
      this.settle(
        id,
        frame.status === "expired" ? "timed_out" : "sharing_ended",
      );
      return;
    }
    if (frame.runId !== grant.runId || !this.grants.has(grant.tracked)) return;
    const { decision } = frame;
    if (this.book.decide(id, grant.tracked, decision) !== "deliver") return;
    clearTimeout(question.timer);
    try {
      // Stored first. After a crash the answer counts as possibly given.
      if (!this.journal?.startDelivery(id)) throw new StorageError("");
    } catch {
      this.finish(id, { outcome: "uncertain" });
      return;
    }
    this.report();
    if (kind === "reply") {
      if (decision.kind === "reply") void this.send(question, decision.text);
      return;
    }
    question.answer(decision);
    question.timer = setTimeout(() => {
      this.finish(id, { outcome: "uncertain" });
    }, HANDOFF_MS);
    this.socket.update();
  }

  private async send({ id, grant }: Question, text: string) {
    const result = await this.codex.send(grant.sessionId, text);
    this.finish(
      id,
      result === "started"
        ? { outcome: "handed_off" }
        : result === "uncertain"
          ? { outcome: "uncertain" }
          : { outcome: "closed", reason: "session_moved_on" },
    );
  }

  /** An idle session of an agent that can be sent a message from outside. */
  private async offerReply(grant: Grant) {
    const { tracked, agent, sessionId } = grant;
    if (!adapters[agent].capabilities.remote.reply) return;
    // Codex reports the end of a turn shortly before it is idle.
    for (const pause of [100, 400, 1_000, 2_000]) {
      await delay(pause);
      if (this.stopping.signal.aborted || this.grants.get(tracked) !== grant)
        return;
      if (!this.isIdle(grant)) return;
      if (!(await this.codex.isIdle(sessionId))) continue;
      const taken = this.book
        .of(tracked)
        .some(({ request }) => request.kind === "reply");
      if (taken || this.grants.get(tracked) !== grant || !this.isIdle(grant))
        return;
      try {
        this.open(grant, { kind: "reply" }, REPLY_MS);
      } catch {
        // The session just cannot be sent a message.
      }
      return;
    }
  }
  private isIdle({ agent, sessionId, tracked }: Grant) {
    try {
      const session = this.registry?.get({ agent, id: sessionId });
      return (
        session?.tracking?.runId === tracked &&
        ["idle", "interrupted"].includes(session.status)
      );
    } catch {
      return false;
    }
  }

  /** Ends the wait without an answer, unless one is already on its way. */
  private settle(id: string, reason: CancelReason) {
    if (!this.book.close(id)) return;
    this.conclude(id, { outcome: "closed", reason });
  }
  private finish(id: string, outcome: Parameters<Journal["finish"]>[1]) {
    if (!this.book.finish(id)) return;
    this.conclude(id, outcome);
  }
  private conclude(id: string, outcome: Parameters<Journal["finish"]>[1]) {
    const question = this.questions.get(id);
    this.questions.delete(id);
    clearTimeout(question?.timer);
    question?.answer(null);
    try {
      this.journal?.finish(id, outcome);
    } catch {
      // The next start reports it as uncertain or closed.
    }
    this.socket.update();
    // Sent after the question itself, which may still be on its way.
    void question?.registering.then(() => {
      this.report();
    });
  }

  /** Sends stored reports in order, and keeps trying. */
  private report() {
    this.reporting ??= this.sendReports()
      .catch(() => undefined)
      .finally(() => {
        this.reporting = undefined;
      });
  }
  private async sendReports() {
    let failures = 0;
    const { journal } = this;
    while (journal?.hasReports()) {
      const account = await this.credentials();
      if (!account) return;
      const next = journal.nextReport(accountKey(account));
      if (!next) return;
      await this.questions.get(next.body.id)?.registering;
      try {
        await this.api(account.server).report(
          account.token,
          next.body,
          AbortSignal.timeout(REGISTER_MS),
        );
        failures = 0;
      } catch (error) {
        if (!(error instanceof ApiError)) throw error;
        if (error.failure === "unauthorized") return;
        if (!error.rejected) {
          if (this.stopping.signal.aborted) return;
          const limit = Math.min(MAX_REPORT_DELAY_MS, 500 * 2 ** failures++);
          await delay(limit / 2 + (Math.random() * limit) / 2, undefined, {
            signal: this.stopping.signal,
          });
          continue;
        }
      }
      journal.reported(next.n);
    }
  }

  /** Lets every hook go on, and gives the last reports a moment. */
  async stop(flushMs: number) {
    this.stopping.abort();
    this.grants.clear();
    for (const id of [...this.questions.keys()])
      this.settle(id, "daemon_stopped");
    this.socket.stop();
    this.report();
    await Promise.race([
      this.reporting,
      delay(flushMs, undefined, { ref: false }),
    ]);
    for (const { timer } of this.questions.values()) clearTimeout(timer);
    this.journal?.close();
  }
}
