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
  MAX_OPEN_PROMPTS,
  remoteCommands,
  type AgentKind,
  type CancelReason,
  type Command,
  type Destination,
  type InterventionDecision,
  type InterventionRequest,
  type LinkClosed,
  type LinkStatus,
  type LocalResult,
  type NativeCommandId,
  type Observation,
  type RemoteStatus,
  type SessionSelector,
  type SessionView,
} from "@matka/protocol";
import { ApiError } from "../auth/api.ts";
import type { Credentials } from "../auth/store.ts";
import type { RemoteStep } from "../local/activity.ts";
import { StorageError } from "../local/files.ts";
import type { Sharing } from "../sync/sharing.ts";
import type { DaemonApi } from "../link/api.ts";
import type { DeviceLink } from "../link/connection.ts";
import { accountKey } from "../sync/account.ts";
import { requestOf, restore } from "../host/questions.ts";
import {
  codexThreads,
  type CodexQuestion,
  type CodexThreads,
} from "./codex-thread.ts";
import { Journal, journalPath } from "./journal.ts";

export type RemoteOptions = {
  credentials?: () => Promise<Credentials | undefined>;
  api?: (server: string) => Pick<DaemonApi, "remote" | "register" | "report">;
  codex?: CodexThreads;
  /** Brings commands. Absent when a test stands in for the server. */
  link?: DeviceLink;
  /** Told what happens to questions and messages, but not what they say. */
  watch?: (
    session: { agent: AgentKind; sessionId: string },
    step: RemoteStep,
  ) => void;
  /** Shortens every wait for an answer. */
  waitMs?: number;
};

/**
 * The server must have stored the question by then, or the hook goes on. That
 * takes about ten steps in its database, which can be on another continent.
 */
const REGISTER_MS = 15_000;
/** Nobody can answer before the server knows that it is allowed. */
const CONSENT_MS = 25_000;
/** Nobody waits for a place for messages. A busy server may take its time. */
const REGISTER_PROMPT_MS = 60_000;
/** How long to try again while the server does not answer at all. */
const LOST_MS = 1_500;
/** A hook that was told to wait has this long to do so. */
const CLAIM_MS = 3_000;
/** A hook that got an answer has this long to say that it passed it on. */
const HANDOFF_MS = 5_000;
/** How long an idle session can be sent a message. */
const REPLY_MS = 3_600_000;
/** Messages that wait here for one session. The next one is refused. */
const MAX_HELD = 10;
/** How long a host waits for a message before it asks again. */
const TAKE_MS = 20_000;
const TAKE_AGAIN_MS = 250;
/** How often to look whether sessions can still be sent messages. */
const TEND_MS = 15_000;
/** How soon to try again when an agent could not take a message. */
const RETRY_MS = 500;
const MAX_RETRY_MS = 15_000;
/** Codex could not say this often in a row whether it read a message. */
const MAX_UNKNOWN = 5;
/** An agent reports the end of a turn shortly before it is idle. */
const COMMAND_MS = 4_000;
/** How long reports of closed questions go before the end of consent. */
const REPORTS_FIRST_MS = 1_000;
const MAX_REPORT_DELAY_MS = 30_000;

/** One session whose owner lets the dashboard answer. */
type Grant = {
  tracked: string;
  /** The shared run, which is what the server knows. */
  runId: string;
  agent: AgentKind;
  sessionId: string;
  profile?: string | undefined;
  /** A session that was resumed needs a new permission. */
  instanceId: string;
  account: string;
  /** Its owner also allows messages that it did not ask for. */
  prompts: boolean;
  /** And some of the agent's own commands. */
  commands: boolean;
  offeredAt: number;
  passing: boolean;
  /** Ends what follows the questions of a Codex turn. */
  following?: AbortController | undefined;
  /** Something happened in the session, so it may take a message now. */
  wake: () => void;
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
  /** Something came from the server for it. */
  used: boolean;
  /** Set once somebody used this place for a message. */
  message?: { text: string; n: number };
  /** This place also takes commands. */
  commands: boolean;
  answer: (decision: InterventionDecision | null) => void;
  answered: Promise<InterventionDecision | null>;
};

const connectionOf = (
  state: LinkStatus["state"] | undefined,
): RemoteStatus["connection"] =>
  state === "connected"
    ? "open"
    : state === "refused"
      ? "refused"
      : state === "connecting" || state === "syncing" || state === "waiting"
        ? "connecting"
        : "closed";

const canRun = (agent: AgentKind) => remoteCommands[agent].length > 0;
const isOffer = (kind: InterventionRequest["kind"]) =>
  kind === "reply" || kind === "prompt";

/** Nothing is asked from here on until the next turn. */
const turnEnds = new Set<string>([
  ...["turn.completed", "turn.failed", "turn.interrupted"],
  ...["session.started", "session.ended"],
]);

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
  private messages = 0;
  /** Messages that were given to a hook at the end of a turn. */
  private readonly continuing = new Set<string>();
  private readonly tending = setInterval(() => {
    for (const grant of this.grants.values()) this.offerPrompt(grant);
  }, TEND_MS).unref();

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
    options.link?.listen({
      change: () => {
        this.linkChanged();
      },
      command: (command) => {
        this.receive(command);
      },
      closed: (frame) => {
        this.closed(frame);
      },
    });
    this.report();
  }

  /** Both sides say what they still have, so nothing is missed. */
  private linkChanged() {
    const { link } = this.options;
    if (link?.refused) this.revoked();
    if (!link?.open) return;
    link.sync(
      this.book.open().filter((id) => this.questions.get(id)?.registered),
    );
    this.report();
    for (const grant of this.grants.values()) this.offerPrompt(grant);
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
      if (turnEnds.has(body.type)) grant.following?.abort();
      else this.follow(grant);
      for (const { id, reason } of this.book.settledBy(runId, body, toolKey))
        this.settle(id, reason);
      if (grant.prompts) {
        grant.wake();
        this.offerPrompt(grant);
      } else if (
        body.type === "turn.completed" ||
        body.type === "turn.interrupted"
      )
        void this.offerReply(grant);
    },
    ended: (runId, reason) => {
      this.revoke(runId, endReasons[reason]);
    },
  };

  decorate(session: SessionView): SessionView {
    const runId = session.tracking?.runId;
    const grant = runId && this.grants.get(runId);
    if (!grant) return session;
    return {
      ...{ ...session, remote: true },
      ...(grant.prompts ? { prompts: true } : {}),
      ...(grant.commands ? { commands: true } : {}),
    };
  }
  status(): RemoteStatus {
    return {
      sessions: this.grants.size,
      waiting: this.book
        .open()
        .filter((id) => this.questions.get(id)?.kind !== "prompt").length,
      connection: connectionOf(this.options.link?.status().state),
    };
  }

  // Consent

  async enable(
    registry: SessionRegistry,
    selector: SessionSelector,
    destination: Destination,
    also: { prompts?: true | undefined; commands?: true | undefined } = {},
  ): Promise<Change> {
    const { prompts = false } = also;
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
    const extend = (known: Grant): Change => {
      const commands = also.commands === true && canRun(known.agent);
      const changed =
        (prompts && !known.prompts) || (commands && !known.commands);
      known.prompts ||= prompts;
      known.commands ||= commands;
      if (changed) known.offeredAt = 0;
      this.offerPrompt(known);
      return { session: this.view(registry, selector), changed };
    };
    const known = this.grants.get(before.tracked);
    if (known) return extend(known);
    let grant: Grant;
    this.enabling++;
    try {
      await this.setConsent(account);
      // The session may have ended or changed while the server answered.
      const now = this.shared(registry, selector);
      if (
        now.tracked !== before.tracked ||
        now.runId !== before.runId ||
        now.instanceId !== before.instanceId
      )
        throw new TrackingError("not_shared");
      // Whoever tried again meanwhile shares one grant. A second one would
      // orphan the questions and messages of the first.
      const meanwhile = this.grants.get(now.tracked);
      if (meanwhile) return extend(meanwhile);
      grant = {
        ...{ ...now, account: accountKey(account), prompts },
        commands: also.commands === true && canRun(now.agent),
        ...{ offeredAt: 0, passing: false, wake: () => undefined },
      };
      this.grants.set(now.tracked, grant);
    } finally {
      this.enabling--;
      this.release();
    }
    const session = this.view(registry, selector);
    if (session.status !== "idle" && session.status !== "interrupted")
      this.follow(grant);
    if (prompts) this.offerPrompt(grant);
    else if (session.status === "idle" || session.status === "interrupted")
      void this.offerReply(grant);
    return { session, changed: true };
  }

  /** The session, if its events reach the server. Anything else is refused. */
  private shared(registry: SessionRegistry, selector: SessionSelector) {
    const session = this.sharing.decorate(registry.get(selector));
    const { tracking, sharing, agent, sessionId, profile, instanceId } =
      session;
    if (!tracking?.active || sharing?.state !== "active")
      throw new TrackingError("not_shared");
    return {
      ...{ tracked: tracking.runId, runId: sharing.runId },
      ...{ agent, sessionId, profile, instanceId },
    };
  }
  private view = (registry: SessionRegistry, selector: SessionSelector) =>
    this.decorate(this.sharing.decorate(registry.get(selector)));

  /** One change at a time, so an older one can never win. */
  private setConsent(account: Credentials) {
    const change = this.consent.then(async () => {
      // The daemon may have started a moment ago.
      await this.options.link?.opened(CONSENT_MS);
      return this.api(account.server).remote(
        account.token,
        { v: INTERVENTION_VERSION, enabled: true },
        AbortSignal.timeout(CONSENT_MS),
      );
    });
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
    const grant = this.grants.get(tracked);
    if (!this.grants.delete(tracked)) return false;
    grant?.following?.abort();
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
        // Otherwise the server closes the questions first, for this reason.
        await Promise.race([
          this.reporting,
          delay(REPORTS_FIRST_MS, undefined, { ref: false }),
        ]);
        if (account && unused())
          await this.api(account.server).remote(
            account.token,
            { v: INTERVENTION_VERSION, enabled: false },
            AbortSignal.timeout(CONSENT_MS),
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
    this.unfollow();
    this.grants.clear();
    for (const id of [...this.questions.keys()])
      this.settle(id, "access_revoked");
  }

  // Questions

  /** Decides at once whether a hook should wait. Never throws. */
  ask(
    registry: SessionRegistry,
    observation: Observation,
    request: InterventionRequest,
  ): LocalResult<"ask"> {
    const no = { interventionId: null, waitMs: 0 };
    const { agent, toolKey } = observation;
    try {
      const { tracking } = registry.get(registry.selectorOf(observation));
      const grant = tracking?.active && this.grants.get(tracking.runId);
      if (!grant || isOffer(request.kind)) return no;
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
      (request.kind === "prompt"
        ? this.book.count("prompt") >= MAX_OPEN_PROMPTS
        : this.book.count("asked") >= MAX_OPEN_INTERVENTIONS)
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
      ...{ registered: false, claimed: false, used: false },
      commands: request.kind === "prompt" && request.commands !== undefined,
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

  private unfollow() {
    for (const { following } of this.grants.values()) following?.abort();
  }
  /**
   * Codex has no hook for its questions. It asks everybody who follows the
   * session, so Matka does that while a turn runs, and not a moment longer.
   */
  private follow(grant: Grant) {
    if (
      grant.agent !== "codex" ||
      // One that is ending belongs to the turn before.
      grant.following?.signal.aborted === false ||
      this.stopping.signal.aborted
    )
      return;
    const following = new AbortController();
    grant.following = following;
    void this.codex
      .questions(
        grant.sessionId,
        (questions, gone) => this.codexAsks(grant, questions, gone),
        following.signal,
      )
      .catch(() => undefined)
      .finally(() => {
        if (grant.following === following) grant.following = undefined;
      });
  }
  private async codexAsks(
    grant: Grant,
    questions: CodexQuestion[],
    gone: AbortSignal,
  ): Promise<string[] | undefined> {
    const request = requestOf(questions);
    if (!request || this.grants.get(grant.tracked) !== grant) return undefined;
    let question: Question | undefined;
    try {
      question = this.open(grant, request, REPLY_MS);
    } catch {
      // It stays in the terminal.
    }
    if (!question) return undefined;
    const { id, answered } = question;
    question.claimed = true;
    const stop = () => {
      // Has no effect once an answer is on its way.
      this.settle(id, "answered_locally");
    };
    gone.addEventListener("abort", stop);
    if (gone.aborted) stop();
    const decision = await answered;
    gone.removeEventListener("abort", stop);
    if (decision?.kind !== "question") return undefined;
    this.finish(id, { outcome: gone.aborted ? "uncertain" : "handed_off" });
    if (gone.aborted) return undefined;
    return decision.answers.map((text, index) => {
      const item = questions[index];
      return item ? restore(item, request.questions[index], text) : text;
    });
  }

  /**
   * Stores the question on the server before anyone relies on it. When no
   * answer comes, the server may have stored it all the same, and a person may
   * be answering it. Asking again with the same ID is harmless.
   */
  private async register(question: Question, request: InterventionRequest) {
    const { id, grant, deadline, kind } = question;
    const limit = kind === "prompt" ? REGISTER_PROMPT_MS : REGISTER_MS;
    const until = Date.now() + limit;
    // An agent waits for a question, but nobody for an offer.
    const patience = Date.now() + (isOffer(kind) ? limit : LOST_MS);
    const signal = AbortSignal.any([
      AbortSignal.timeout(limit),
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
        if (!isOffer(kind)) this.tell(question, { step: "asked" });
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
    if (!question || question.claimed || isOffer(question.kind)) return null;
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

  /**
   * The agent has the answer. What it does with it is a separate matter.
   * Returns the session if a message keeps it from finishing its turn.
   */
  handed(
    id: string,
  ): Pick<Observation, "agent" | "sessionId" | "profile"> | undefined {
    const grant = this.questions.get(id)?.grant;
    this.finish(id, { outcome: "handed_off" });
    if (!this.continuing.delete(id) || !grant) return undefined;
    const { agent, sessionId, profile } = grant;
    return { agent, sessionId, ...(profile ? { profile } : {}) };
  }

  private closed({ id, status }: LinkClosed) {
    this.settle(id, status === "expired" ? "timed_out" : "sharing_ended");
  }

  private receive({ commandId: id, runId, payload }: Command) {
    const question = this.questions.get(id);
    if (!question) {
      void this.refuse(id);
      return;
    }
    const { grant, kind } = question;
    if (runId !== grant.runId || !this.grants.has(grant.tracked)) return;
    const { decision } = payload;
    // A repeated one was handled, and its report is stored already.
    const verdict = this.book.decide(id, grant.tracked, decision);
    if (verdict === "hold" || verdict === "deliver") {
      question.used = true;
      this.tell(question, { step: "received" });
    }
    if (verdict === "hold" && decision.kind === "prompt")
      this.hold(question, decision.text);
    if (verdict === "hold" && decision.kind === "command")
      void this.runCommand(question, decision.command);
    if (verdict !== "deliver") return;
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
  }

  /** Keeps a message until the agent can take it, or its time is over. */
  private hold(question: Question, text: string) {
    const { id, grant } = question;
    question.message = { text, n: ++this.messages };
    try {
      this.journal?.hold(id);
    } catch {
      this.settle(id, "receiver_gone");
      return;
    }
    this.report();
    grant.offeredAt = 0;
    this.offerPrompt(grant);
    grant.wake();
    void this.passToCodex(grant);
  }
  /**
   * Runs one of the agent's own commands now or not at all. Messages that came
   * first go first, and one that the agent refused is never tried again.
   */
  private async runCommand(question: Question, command: NativeCommandId) {
    const { id, grant } = question;
    try {
      this.journal?.hold(id);
    } catch {
      this.settle(id, "receiver_gone");
      return;
    }
    this.report();
    grant.offeredAt = 0;
    this.offerPrompt(grant);
    const until = Date.now() + COMMAND_MS;
    while (this.book.has(id)) {
      if (!grant.passing && !this.held(grant).length) {
        grant.passing = true;
        let begun = false;
        const result = await this.codex
          .command(grant.sessionId, command, () => {
            begun = this.begin(question);
            return begun;
          })
          .catch(() => "uncertain" as const);
        grant.passing = false;
        // Messages that came meanwhile.
        void this.passToCodex(grant);
        if (begun) {
          this.finish(
            id,
            result === "unavailable"
              ? { outcome: "closed", reason: "busy" }
              : { outcome: result === "started" ? "handed_off" : "uncertain" },
          );
          return;
        }
      }
      if (Date.now() > until || this.stopping.signal.aborted) break;
      await delay(RETRY_MS, undefined, { ref: false });
    }
    this.settle(id, "busy");
  }
  private held(
    grant: Grant,
  ): (Question & Required<Pick<Question, "message">>)[] {
    return [...this.questions.values()]
      .flatMap((question) => {
        const { message } = question;
        return question.grant === grant && message
          ? [Object.assign(question, { message })]
          : [];
      })
      .sort((a, b) => a.message.n - b.message.n);
  }
  /** Stored first. After a crash the message counts as possibly given. */
  private begin({ id, grant, deadline }: Question): boolean {
    if (
      this.stopping.signal.aborted ||
      this.grants.get(grant.tracked) !== grant ||
      Date.now() >= deadline ||
      !this.book.begin(id)
    )
      return false;
    try {
      if (this.journal?.startDelivery(id, true)) return true;
    } catch {
      // Then it must not be given.
    }
    this.book.postpone(id);
    this.settle(id, "receiver_gone");
    return false;
  }

  /** The next message for a session whose hook can pass it on right now. */
  next(registry: SessionRegistry, observation: Observation) {
    const { hook } = observation;
    try {
      const { tracking } = registry.get(registry.selectorOf(observation));
      const grant = tracking && this.grants.get(tracking.runId);
      const question = grant && this.held(grant)[0];
      if (!question || !this.begin(question)) return undefined;
      const { id, message } = question;
      clearTimeout(question.timer);
      question.timer = setTimeout(() => {
        this.finish(id, { outcome: "uncertain" });
      }, HANDOFF_MS);
      if (hook === "Stop") this.continuing.add(id);
      return { id, text: message.text };
    } catch {
      // The hook just goes on without it.
      return undefined;
    }
  }

  /** The next message for an idle session that Matka hosts, or none for now. */
  async take(
    registry: SessionRegistry,
    {
      agent,
      sessionId,
      profile,
    }: Pick<Observation, "agent" | "sessionId" | "profile">,
    gone: AbortSignal,
  ) {
    const one = {
      ...{ agent, sessionId, occurredAt: new Date().toISOString() },
      ...(profile ? { profile } : {}),
    };
    const until = Date.now() + TAKE_MS;
    while (
      Date.now() < until &&
      !gone.aborted &&
      !this.stopping.signal.aborted
    ) {
      const message = this.next(registry, one);
      if (message) return message;
      await delay(TAKE_AGAIN_MS, undefined, { ref: false });
    }
    return undefined;
  }

  /** Until something happens in the session, or `ms` passed. */
  private async nextMoment(grant: Grant, ms: number) {
    const woken = new Promise<void>((resolve) => {
      grant.wake = resolve;
    });
    // A turn that just ended is reported shortly before it is idle.
    await delay(RETRY_MS / 2, undefined, { ref: false });
    await Promise.race([woken, delay(ms, undefined, { ref: false })]);
  }

  /**
   * Codex answers as soon as it has a message, but reads it later, for example
   * after a permission was given. Until then it can still get lost.
   */
  private async untilRead({ id, grant, deadline }: Question, turnId: string) {
    let [unknown, dropped] = [0, 0];
    for (
      let pause = RETRY_MS / 2;
      ;
      pause = Math.min(MAX_RETRY_MS, pause * 2)
    ) {
      const fate = await this.codex.fate(grant.sessionId, { id, turnId });
      if (fate === "read" || fate === "interrupted") return fate;
      unknown = fate === "unknown" ? unknown + 1 : 0;
      dropped = fate === "dropped" ? dropped + 1 : 0;
      if (unknown >= MAX_UNKNOWN) return "uncertain";
      // It is sent again after this, so one look is not enough.
      if (dropped >= 2) return fate;
      if (this.stopping.signal.aborted || Date.now() >= deadline)
        return "uncertain";
      await this.nextMoment(grant, pause);
    }
  }

  /** Codex is given messages in order, one at a time. */
  private async passToCodex(grant: Grant) {
    if (grant.agent !== "codex" || grant.passing) return;
    grant.passing = true;
    try {
      let pause = RETRY_MS;
      for (;;) {
        const [question] = this.held(grant);
        if (!question || this.stopping.signal.aborted) return;
        const { id, message, deadline } = question;
        let begun = false;
        const result = await this.codex.prompt(
          grant.sessionId,
          { id, text: message.text },
          () => (begun = this.begin(question)),
        );
        if (begun && result !== "unavailable") {
          const fate =
            result === "uncertain"
              ? result
              : await this.untilRead(question, result.turnId);
          if (fate !== "dropped") {
            this.finish(
              id,
              fate === "interrupted"
                ? { outcome: "closed", reason: "session_moved_on" }
                : { outcome: fate === "read" ? "handed_off" : "uncertain" },
            );
            pause = RETRY_MS;
            continue;
          }
        }
        if (begun) {
          this.book.postpone(id);
          this.journal?.postpone(id);
          if (this.grants.get(grant.tracked) !== grant)
            this.settle(id, "sharing_ended");
          else if (Date.now() >= deadline) this.settle(id, "timed_out");
        }
        await this.nextMoment(grant, pause);
        pause = Math.min(MAX_RETRY_MS, pause * 2);
      }
    } catch {
      // The next event or message starts it again.
    } finally {
      grant.passing = false;
    }
  }

  /**
   * Makes sure that there is a place for the next message. A new one opens
   * long before the old one ends, so there always is one that lasts a while.
   */
  private offerPrompt(grant: Grant) {
    const { tracked, prompts, offeredAt } = grant;
    if (
      !prompts ||
      this.grants.get(tracked) !== grant ||
      this.options.link?.open === false ||
      Date.now() - offeredAt < 1_000
    )
      return;
    void this.passToCodex(grant);
    const commands =
      grant.commands && this.options.link?.takesCommands === true;
    const mine = [...this.questions.values()].filter(
      ({ grant: owner, kind }) => owner === grant && kind === "prompt",
    );
    if (
      mine.filter(({ message }) => message).length >= MAX_HELD ||
      mine.some(
        (one) =>
          !one.used &&
          one.commands === commands &&
          one.deadline - Date.now() > REPLY_MS / 2,
      )
    )
      return;
    grant.offeredAt = Date.now();
    try {
      this.open(
        grant,
        {
          kind: "prompt",
          ...(commands ? { commands: [...remoteCommands[grant.agent]] } : {}),
        },
        REPLY_MS,
      );
    } catch {
      // Tried again soon.
    }
  }

  /** Nobody waits for it here, for example after a restart. */
  private async refuse(id: string) {
    try {
      const account = await this.credentials();
      if (account && this.journal?.refuse(id, accountKey(account)))
        this.report();
    } catch {
      // The server offers it again.
    }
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
  private isIdle(grant: Grant) {
    const { tracked } = grant;
    try {
      const session = this.registry?.get(this.registry.selectorOf(grant));
      return (
        session?.tracking?.runId === tracked &&
        ["idle", "interrupted"].includes(session.status)
      );
    } catch {
      return false;
    }
  }

  private tell({ grant, kind }: Question, step: Omit<RemoteStep, "request">) {
    this.options.watch?.(grant, { request: kind, ...step });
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
    // Neither is it news that nobody used a place for a message, nor that a
    // question never got to the server.
    if (
      question &&
      (question.used || (question.registered && !isOffer(question.kind)))
    )
      this.tell(
        question,
        outcome.outcome === "closed"
          ? { step: "closed", reason: outcome.reason }
          : { step: outcome.outcome === "uncertain" ? "uncertain" : "passed" },
      );
    if (outcome.outcome !== "handed_off") this.continuing.delete(id);
    clearTimeout(question?.timer);
    question?.answer(null);
    try {
      this.journal?.finish(id, outcome);
    } catch {
      // The next start reports it as uncertain or closed.
    }
    // One message fewer waits, so there may be room for the next.
    if (question?.message) this.offerPrompt(question.grant);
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
      // Opening it starts this again.
      if (this.options.link?.open === false) return;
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
    clearInterval(this.tending);
    this.unfollow();
    this.grants.clear();
    for (const id of [...this.questions.keys()])
      this.settle(id, "daemon_stopped");
    this.report();
    await Promise.race([
      this.reporting,
      delay(flushMs, undefined, { ref: false }),
    ]);
    for (const { timer } of this.questions.values()) clearTimeout(timer);
    this.journal?.close();
  }
}
