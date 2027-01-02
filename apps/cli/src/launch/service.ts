import { existsSync, realpathSync } from "node:fs";
import { adapters, settingArguments } from "@matka/adapters";
import type { SessionRegistry } from "@matka/core/tracking";
import {
  answersWhenHosted,
  LAUNCH_VERSION,
  MAX_KEPT,
  type AgentKind,
  type KeptConversation,
  type LaunchAgent,
  type LaunchCommand,
  type Launching,
  type LaunchReason,
  type LinkClosed,
  type Observation,
} from "@matka/protocol";
import type { Credentials } from "../auth/store.ts";
import type { DeviceLink } from "../link/connection.ts";
import { StorageError } from "../local/files.ts";
import type { RemoteAnswers } from "../remote/answers.ts";
import {
  findHistory,
  listHistory,
  mayBeOpen,
  openIn,
  profileOf,
} from "../runtime/history.ts";
import { liveRuns, startRun, stopRun } from "../runtime/manager.ts";
import type { Conversation, Run, Runs } from "../runtime/runs.ts";
import { systemEnvironment, type SetupEnvironment } from "../setup/agents.ts";
import { accountKey } from "../sync/account.ts";
import type { Sharing } from "../sync/sharing.ts";
import { LaunchJournal, type Launched } from "./journal.ts";
import { modelsOf, type KnownModels } from "./models.ts";
import { offerAll, offerOf } from "./offer.ts";
import {
  isUnchanged,
  isWithin,
  policyFor,
  projectsOf,
  type LaunchPolicy,
} from "./policy.ts";

export type LaunchOptions = {
  /** Injected by tests. Otherwise that of the daemon. */
  environment?: SetupEnvironment;
  /** After this long without a session, somebody should look at the machine. */
  unconfirmedMs?: number;
};
const UNCONFIRMED_MS = 15_000;
/** An agent may be updated or removed while the connection stays open. */
const LOOK_AGAIN_MS = 10 * 60_000;
/** The same for the conversations that the agents keep, if they are listed. */
const LIST_AGAIN_MS = 60_000;
/** A plan or what it includes changes rarely, and each question starts a program. */
const MODELS_AGAIN_MS = 6 * 60 * 60_000;
const RETRY_MS = 1_000;
/** The first events of a session should have arrived long before. */
const UNKNOWN_RUN_MS = 5 * 60_000;

/** How long the end of an agent that was just stopped may take to show. */
const CLOSING_MS = 10_000;

/**
 * Why nothing was started. Nothing has happened yet when it is thrown, except
 * that the agent to replace may have been stopped, which is a failure then.
 */
class Refusal extends Error {
  readonly reason: LaunchReason;
  readonly outcome: "refused" | "failed";
  constructor(reason: LaunchReason, outcome: Refusal["outcome"] = "refused") {
    super(reason);
    this.reason = reason;
    this.outcome = outcome;
  }
}
type Choices = Exclude<LaunchCommand["request"], { type: "stop" }>;
type Pending = { command: LaunchCommand; until: number };

type Deps = {
  credentials: () => Promise<Credentials | undefined>;
  link: DeviceLink;
  runs: Runs;
  registry: SessionRegistry;
  sharing: Pick<Sharing, "share">;
  answers: Pick<RemoteAnswers, "enable">;
  /** Somebody is about to resume it in a terminal. */
  isExpected: (one: {
    agent: AgentKind;
    sessionId: string;
    profile?: string | undefined;
  }) => boolean;
  options?: LaunchOptions | undefined;
};

/**
 * Starts, resumes and stops agents for the paired account, as far as the owner
 * of this machine allowed it here. Requests come one at a time over the
 * daemon's connection, and each is written down before anything is done.
 */
export class Launches {
  private readonly home: string;
  private readonly deps: Deps;
  private readonly environment: SetupEnvironment;
  private readonly journal: LaunchJournal | undefined;
  /** Taken from the server, but not claimed there yet. */
  private readonly pending = new Map<string, Pending>();
  private readonly settling = new Set<string>();
  /** Shared, but the server does not know yet that they can be answered. */
  private readonly unanswerable = new Set<string>();
  private readonly unknown = new Map<string, number>();
  private work: Promise<void> = Promise.resolve();
  private reporting: Promise<void> | undefined;
  private reportAgain = false;
  private agents: { at: number; list: LaunchAgent[] } | undefined;
  private kept: { at: number; list: KeptConversation[] } | undefined;
  /** By agent, as long as that is the same program with the same settings. */
  private readonly models = new Map<
    AgentKind,
    { at: number; runtime: string; list: KnownModels }
  >();
  private asking = false;
  private policy: LaunchPolicy | undefined;
  private offered: string | undefined;
  /** What was running when it was offered last. */
  private told = "";
  /** Started by the daemon before this one, which lost what it tracked. */
  private readonly recovered = new Set<string>();
  private offering: Promise<void> = Promise.resolve();
  private stopped = false;

  constructor(home: string, deps: Deps) {
    this.home = home;
    this.deps = deps;
    this.environment = deps.options?.environment ?? {
      ...systemEnvironment(),
      matkaHome: home,
    };
    try {
      this.journal = new LaunchJournal(home);
    } catch (error) {
      // Everything else works without it. The offer says that this does not.
      if (!(error instanceof StorageError)) throw error;
    }
    deps.link.listen({
      change: () => {
        if (!deps.link.takesOffers) this.offered = undefined;
        else {
          void this.offer();
          this.report();
        }
      },
      launch: (command) => {
        // Without a record of it nothing is done, and the server lets it end.
        this.receive(command).catch(() => undefined);
      },
      closed: (frame) => {
        this.closed(frame);
      },
    });
    this.work = this.recover().catch(() => undefined);
  }

  // What is offered

  private async allowed() {
    const account = await this.deps.credentials();
    if (!account || !this.journal) return undefined;
    // An unreadable policy allows nothing.
    const policy = await policyFor(this.home, account).catch(() => undefined);
    return policy && { policy, account: accountKey(account) };
  }
  /** Tells the server, if it is something new. */
  private offer(): Promise<void> {
    this.offering = this.offering
      .then(async () => {
        const { link } = this.deps;
        const policy = (await this.allowed())?.policy;
        // Perhaps they allowed it again because a model is missing.
        if (policy?.id !== this.policy?.id) this.models.clear();
        this.policy = policy;
        if (this.stopped || !link.takesOffers) return;
        if (policy && Date.now() - (this.agents?.at ?? 0) > LOOK_AGAIN_MS)
          this.agents = {
            list: await offerAll(this.environment),
            at: Date.now(),
          };
        if (!policy?.sessions) this.kept = undefined;
        else if (Date.now() - (this.kept?.at ?? 0) > LIST_AGAIN_MS)
          this.kept = {
            list: await this.conversations(policy),
            at: Date.now(),
          };
        const offer = policy
          ? {
              ...{ policy: policy.id, agents: this.withModels() },
              ...{ projects: projectsOf(policy), answers: policy.answers },
              conversations: this.kept?.list ?? null,
              ...{ limit: policy.limit, running: this.live() },
              using: this.using(),
            }
          : null;
        const text = JSON.stringify(offer);
        this.told = this.live().join();
        if (text === this.offered) return;
        await link.call("offer", { v: LAUNCH_VERSION, offer });
        this.offered = text;
        if (policy) void this.askForModels();
      })
      // The next change or connection tries again.
      .catch(() => undefined);
    return this.offering;
  }
  private withModels(): LaunchAgent[] {
    return (this.agents?.list ?? []).map((one) => {
      const known = this.models.get(one.agent);
      return known?.runtime === one.runtime
        ? { ...one, models: known.list.offered }
        : one;
    });
  }
  private async ask(agent: AgentKind, runtime: string) {
    const list = await modelsOf(agent, this.environment);
    if (!this.stopped)
      this.models.set(agent, { at: Date.now(), runtime, list });
    return list;
  }
  /** One after another, after the offer, which does not wait for it. */
  private async askForModels() {
    if (this.asking) return;
    this.asking = true;
    try {
      for (const { agent, runtime, state } of this.agents?.list ?? []) {
        const known = this.models.get(agent);
        const isNew =
          known?.runtime !== runtime || Date.now() - known.at > MODELS_AGAIN_MS;
        if (state !== "ready" || !isNew) continue;
        await this.ask(agent, runtime);
        if (this.stopped) return;
      }
    } finally {
      this.asking = false;
    }
    void this.offer();
  }
  /** Of the agents that could go on with them, in the allowed folders. */
  private async conversations({ folders }: LaunchPolicy) {
    const allowed = folders
      .filter(isUnchanged)
      // The innermost one names it.
      .sort((a, b) => b.path.length - a.path.length);
    const ready = (this.agents?.list ?? []).filter(
      ({ state }) => state === "ready",
    );
    const found = await Promise.all(
      ready.map(({ agent }) =>
        listHistory(agent, this.environment, {
          limit: MAX_KEPT,
          projectOf: (cwd) =>
            allowed.find(({ path }) => isWithin(cwd, path))?.id,
        }).catch(() => []),
      ),
    );
    return found.flat().sort((a, b) => b.at.localeCompare(a.at));
  }
  /** The owner may have changed what is allowed, or asks how it is. */
  async refresh(): Promise<Launching> {
    this.agents = undefined;
    this.kept = undefined;
    await this.offer();
    return this.status();
  }
  status(): Launching {
    return {
      state: !this.journal
        ? "storage"
        : !this.policy
          ? "off"
          : this.offered
            ? "offered"
            : "waiting",
      running: this.live().length,
    };
  }

  /** The process that a request started, unless it was started again since. */
  private runOf({ run, runStarted }: Launched): Run | undefined {
    const found = run ? this.deps.runs.get(run) : undefined;
    return found?.startedAt === runStarted ? found : undefined;
  }
  /** Requests whose agents run right now. */
  private live(): string[] {
    return (this.journal?.open() ?? [])
      .filter(
        (one) =>
          one.kind !== "stop" &&
          (one.state === "started" || one.state === "running") &&
          this.runOf(one)?.state !== "ended",
      )
      .map(({ id }) => id);
  }
  private using() {
    return this.live().flatMap((launchId) => {
      const { model = null, effort = null } = this.journal?.get(launchId) ?? {};
      return (model ?? effort) ? [{ launchId, model, effort }] : [];
    });
  }

  // Requests

  private async receive(command: LaunchCommand) {
    const { commandId: id, deviceId, validForMs, request } = command;
    const until = Date.now() + validForMs;
    const account = await this.deps.credentials().catch(() => undefined);
    if (!this.journal || this.stopped || account?.deviceId !== deviceId) return;
    if (this.journal.receive(id, accountKey(account), request.type))
      this.pending.set(id, { command, until });
    // Otherwise it is here already, and its reports are on their way.
    this.report();
  }
  /** It was withdrawn or expired before this machine claimed it. */
  private closed({ id }: Pick<LinkClosed, "id">) {
    if (this.pending.delete(id)) this.journal?.finish(id);
  }

  /** One after another, so the limits hold and nothing starts twice. */
  private perform(id: string) {
    const pending = this.pending.get(id);
    if (!pending) return;
    this.pending.delete(id);
    this.work = this.work
      .then(async () => {
        try {
          // Claiming it may have taken long. Nobody expects it now.
          if (Date.now() > pending.until) throw new Refusal("expired");
          if (this.stopped) return;
          const { request } = pending.command;
          await (request.type === "stop"
            ? this.end(id, request.launchId)
            : this.begin(id, request));
        } catch (error) {
          // Before anything was started, or it was undone.
          this.journal?.finish(
            id,
            error instanceof Refusal
              ? { outcome: error.outcome, reason: error.reason }
              : { outcome: "failed", reason: "start_failed" },
          );
        }
        this.settle();
      })
      .catch(() => undefined);
  }

  private async begin(id: string, request: Choices) {
    const allowed = await this.allowed();
    if (!allowed) throw new Refusal("not_allowed");
    const { policy } = allowed;
    if (request.policy !== policy.id) throw new Refusal("policy_changed");
    const { agent, prompt, mode, model, effort } = request;
    const { launch } = adapters[agent];
    const found = await offerOf(agent, this.environment);
    if (found.state !== "ready") throw new Refusal("agent_unavailable");
    if (found.runtime !== request.runtime) throw new Refusal("agent_changed");
    const modeArguments = mode ? launch.modes[mode] : [];
    const isStart = request.type === "start";
    const { needsPrompt } = found;
    if (
      !modeArguments ||
      (!prompt && (isStart ? needsPrompt.start : needsPrompt.resume))
    )
      throw new Refusal("not_supported");
    // Only the agent's own list tells how it calls a level of a model.
    const known = this.models.get(agent);
    let items = known?.runtime === found.runtime ? known.list.items : undefined;
    if (!items && (model ?? effort) !== undefined) {
      ({ items } = await this.ask(agent, found.runtime));
      if (this.stopped) return;
      // That can take long, and the owner may have changed their mind.
      const now = await this.allowed();
      if (!now) throw new Refusal("not_allowed");
      if (now.policy.id !== policy.id) throw new Refusal("policy_changed");
    }
    const settings = settingArguments(launch, { model, effort }, items ?? []);
    if (!settings) throw new Refusal("not_supported");
    await liveRuns(this.environment);
    const replaces = isStart ? undefined : request.replaces;
    if (this.live().filter((one) => one !== replaces).length >= policy.limit)
      throw new Refusal("too_many");
    const resumed = isStart
      ? undefined
      : await this.resumable(agent, request.agentSessionId, policy, replaces);
    const cwd = isStart
      ? this.folder(request.projectId, policy)
      : (resumed?.cwd ?? "");
    const isHosted =
      launch.host !== undefined &&
      (resumed?.hostedOnly ??
        (policy.answers && (isStart || launch.host.resumes === "all")));
    const answers = policy.answers && (isHosted || !answersWhenHosted(agent));
    const args = isHosted
      ? [...modeArguments, ...settings]
      : [
          ...(isStart
            ? (launch.alone ?? [])
            : launch.resume(request.agentSessionId)),
          ...modeArguments,
          ...settings,
          ...(prompt ? launch.prompt(prompt) : []),
        ];
    let planned: Run | undefined;
    try {
      const { isLive } = await startRun(agent, args, this.environment, {
        cwd,
        ...(resumed ? { resume: resumed.conversation } : {}),
        ...(isHosted
          ? {
              hosted: {
                ...(prompt ? { prompt } : {}),
                ...(isStart ? {} : { resume: request.agentSessionId }),
              },
            }
          : {}),
        planned: (run) => {
          // Links can change in the time that all the checks took.
          if (!existsSync(cwd) || realpathSync(cwd) !== cwd)
            throw new Refusal(
              "folder_changed",
              replaces ? "failed" : "refused",
            );
          this.journal?.plan(id, {
            ...{ agent, run: run.id, runStarted: run.startedAt },
            chosen: isStart ? undefined : request.runId,
            project: policy.folders.find(({ path }) => path === cwd)?.id,
            answers,
            prompt: prompt ? "waiting" : "none",
            ...{ model, effort },
          });
          planned = run;
          this.report();
        },
      });
      if (isLive)
        throw new Refusal("already_open", replaces ? "failed" : "refused");
      this.journal?.started(id);
    } catch (error) {
      if (!planned) throw error;
      // tmux may have started it all the same, and only answered too late.
      const isOver = await stopRun(planned, this.environment).catch(
        () => false,
      );
      this.journal?.finish(
        id,
        isOver
          ? { outcome: "failed", reason: "start_failed" }
          : { outcome: "uncertain" },
      );
    }
  }
  private folder(projectId: string, { folders }: LaunchPolicy) {
    const folder = folders.find(({ id }) => id === projectId);
    if (!folder) throw new Refusal("not_allowed");
    if (!isUnchanged(folder)) throw new Refusal("folder_changed");
    return folder.path;
  }
  /**
   * Antigravity notes the folder only of prompts that were typed into it. If
   * such a request started the conversation, the folder is known all the same.
   */
  private startedIn(
    conversation: Conversation,
    folders: LaunchPolicy["folders"],
  ) {
    const run = this.deps.runs.last(conversation);
    const project = run && this.journal?.projectOf(run.id);
    return folders.find(({ id }) => id === project)?.path;
  }
  /** The same checks as `matka-cli resume`, and the folder has to be allowed. */
  private async resumable(
    agent: AgentKind,
    sessionId: string,
    { folders }: LaunchPolicy,
    replaces?: string,
  ) {
    const { environment, deps } = this;
    const history = await findHistory(agent, sessionId, environment);
    if (history.state === "missing") throw new Refusal("not_found");
    const profile = profileOf(agent, environment);
    const conversation = { sessionId, profile };
    const recorded =
      history.cwd ?? this.startedIn({ agent, ...conversation }, folders);
    if (!recorded) throw new Refusal("other_folder");
    let cwd;
    try {
      cwd = realpathSync(recorded);
    } catch {
      throw new Refusal("folder_changed");
    }
    if (!folders.some((one) => isUnchanged(one) && isWithin(cwd, one.path)))
      throw new Refusal("other_folder");
    const isOpen = async () => {
      const known = deps.registry
        .list()
        .find(
          (one) =>
            one.agent === agent &&
            one.sessionId === sessionId &&
            one.profile === profile,
        );
      return (
        (await liveRuns(environment)).some(
          (run) =>
            run.agent === agent &&
            run.session === sessionId &&
            run.profile === profile &&
            (run.sessionOpen || run.expected),
        ) ||
        deps.isExpected({ agent, ...conversation }) ||
        (await openIn(agent, sessionId, environment)) !== undefined ||
        mayBeOpen(agent, known)
      );
    };
    // Only now, when everything else is known to be in order.
    if (replaces) await this.replace(replaces, agent, sessionId);
    const until = Date.now() + (replaces ? CLOSING_MS : 0);
    while (await isOpen()) {
      if (Date.now() >= until)
        throw new Refusal("already_open", replaces ? "failed" : "refused");
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    return { cwd, conversation, hostedOnly: history.hostedOnly };
  }
  /** Stops the agent that has the conversation open, if it is that very one. */
  private async replace(launchId: string, agent: AgentKind, sessionId: string) {
    const target = this.journal?.get(launchId);
    const run = target && target.kind !== "stop" && this.runOf(target);
    if (!run || run.agent !== agent || run.session !== sessionId)
      throw new Refusal("stale");
    if (run.state === "ended") return;
    if (!(await stopRun(run, this.environment).catch(() => false)))
      throw new Refusal("stop_failed", "failed");
  }

  private async end(id: string, launchId: string) {
    const target = this.journal?.get(launchId);
    if (!target?.agent || target.kind === "stop") throw new Refusal("stale");
    if (!(await this.allowed())) throw new Refusal("not_allowed");
    const run = this.runOf(target);
    // Somebody resumed it since, which is not what was to be stopped.
    if (!run) throw new Refusal("stale");
    this.journal?.plan(id, {
      ...{ agent: target.agent, run: run.id, runStarted: run.startedAt },
    });
    this.report();
    const isOver =
      run.state === "ended" ||
      (await stopRun(run, this.environment).catch(() => false));
    this.journal?.finish(
      id,
      isOver
        ? { outcome: "stopped" }
        : { outcome: "failed", reason: "stop_failed" },
    );
  }

  /** What the daemon before this one did not finish. Nothing is repeated. */
  private async recover() {
    const { journal } = this;
    const open = journal?.open() ?? [];
    if (!journal || !open.length) return;
    // Notices runs whose terminal is gone.
    await liveRuns(this.environment);
    for (const one of open) {
      this.recovered.add(one.id);
      if (one.state === "received")
        journal.finish(one.id, { outcome: "failed", reason: "daemon_stopped" });
      if (one.state !== "planned") continue;
      const run = this.runOf(one);
      if (one.kind === "stop")
        journal.finish(
          one.id,
          run?.state === "ended"
            ? { outcome: "stopped" }
            : { outcome: "uncertain" },
        );
      else if (run) journal.started(one.id);
      else journal.finish(one.id, { outcome: "uncertain" });
    }
    this.settle();
  }

  // What became of them

  /** A hook reported something, which may be the first of a new agent. */
  seen({ agent, sessionId, profile, event }: Observation) {
    if (!this.journal) return;
    const run = this.deps.runs.of({ agent, sessionId, profile });
    if (!run) return;
    const open = this.journal.open();
    const one = open.find((launch) => this.runOf(launch)?.id === run.id);
    if (!one || one.kind === "stop") return;
    const { silentPrompt } = adapters[agent].launch;
    if (
      event?.type === "prompt.submitted" ||
      (silentPrompt && event?.type === "turn.completed")
    ) {
      this.journal.prompt(one.id, "applied");
      this.report();
    }
    if (one.state === "started") this.settle();
  }

  /** Also runs regularly, since an agent that was killed says nothing. */
  settle() {
    const { journal } = this;
    if (!journal || this.stopped) return;
    for (const one of journal.open()) {
      if (one.kind === "stop") continue;
      if (one.state !== "started" && one.state !== "running") continue;
      const run = this.runOf(one);
      if (!run || run.state === "ended") {
        journal.prompt(one.id, "unknown");
        journal.finish(
          one.id,
          one.state === "running"
            ? undefined
            : { outcome: "failed", reason: "ended_early" },
        );
      } else if (one.state === "running") {
        if (this.unanswerable.has(one.id)) void this.confirm(one, run);
      } else {
        if (run.session && run.sessionOpen) void this.confirm(one, run);
        else if (
          Date.now() - run.startedAt >
          (this.deps.options?.unconfirmedMs ?? UNCONFIRMED_MS)
        )
          journal.unconfirmed(one.id);
      }
    }
    if (journal.hasReports()) this.report();
    const isOld = Date.now() - (this.agents?.at ?? Infinity) > LOOK_AGAIN_MS;
    const isStale =
      this.kept !== undefined && Date.now() - this.kept.at > LIST_AGAIN_MS;
    if (isOld || isStale || this.live().join() !== this.told) void this.offer();
  }

  /**
   * The agent's own hook named the session, so it is tracked. The owner agreed
   * to share it by allowing such requests. Tried again until that worked.
   */
  private async confirm(one: Launched, run: Run) {
    const { id, agent, answers, chosen } = one;
    const { registry, sharing, answers: remote } = this.deps;
    if (this.settling.has(id) || !agent || !run.session) return;
    this.settling.add(id);
    try {
      const allowed = await this.allowed();
      // The agent goes on, but nothing more of it is sent.
      if (!allowed) {
        this.unanswerable.delete(id);
        return;
      }
      const account = await this.deps.credentials();
      if (!account) return;
      const { server, deviceId } = account;
      const destination = { server, deviceId };
      const selector = registry.selectorOf({
        ...{ agent, sessionId: run.session },
        ...(run.profile ? { profile: run.profile } : {}),
      });
      const { tracking } = registry.get(selector);
      if (!tracking?.active && this.recovered.delete(id))
        registry.track(selector);
      let result = await sharing.share(
        ...([registry, selector, destination, chosen ?? undefined] as const),
      );
      const [newest] = [...(result.choose ?? [])].sort((a, b) =>
        b.lastEventAt.localeCompare(a.lastEventAt),
      );
      // All of them are this very conversation on this very machine.
      if (newest)
        result = await sharing.share(
          ...([registry, selector, destination, newest.runId] as const),
        );
      const shared = result.session.sharing;
      if (shared?.state !== "active") return;
      if (!this.unanswerable.has(id)) {
        this.journal?.running(id, shared.runId);
        this.report();
      }
      const { permission, question } = adapters[agent].capabilities.remote;
      if (answers && (permission || question)) {
        this.unanswerable.add(id);
        await remote.enable(registry, selector, destination, {
          // One that runs outside of its shared server cannot get any.
          ...(one.kind === "start" && adapters[agent].launch.alone
            ? {}
            : { prompts: true }),
        });
        // Once is enough. Its owner may turn it off again.
        this.unanswerable.delete(id);
      }
    } catch {
      // The server is away or the session is over. Looked at again soon.
    } finally {
      this.settling.delete(id);
    }
  }

  /** Tells the server what happened, in order, and claims new requests. */
  private report() {
    this.reportAgain = true;
    this.reporting ??= this.send()
      .catch(() => undefined)
      .finally(() => {
        this.reporting = undefined;
      });
  }
  private async send() {
    const { journal, deps } = this;
    const { link } = deps;
    while (this.reportAgain && journal && !this.stopped) {
      this.reportAgain = false;
      const account = await deps.credentials();
      if (!account || !link.takesOffers) return;
      const blocked = new Set<string>();
      for (const { n, body } of journal.reports(accountKey(account))) {
        const { id, outcome } = body;
        if (blocked.has(id)) continue;
        const { status } = await link.call("launched", body);
        if (status === "unknown_run" && this.isPatient(id)) {
          blocked.add(id);
          continue;
        }
        journal.reported(n);
        if (outcome !== "received") continue;
        if (status === "recorded") this.perform(id);
        else if (this.pending.delete(id)) journal.finish(id);
      }
      if (blocked.size) {
        await new Promise((resolve) => setTimeout(resolve, RETRY_MS).unref());
        this.reportAgain = true;
      }
    }
  }
  private isPatient(id: string) {
    const since = this.unknown.get(id) ?? Date.now();
    this.unknown.set(id, since);
    return Date.now() - since < UNKNOWN_RUN_MS;
  }

  /** Agents that were started go on. They belong to nobody's daemon. */
  async stop() {
    this.stopped = true;
    await this.work;
    this.journal?.close();
  }
}
