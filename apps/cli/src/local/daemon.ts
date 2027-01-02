import { randomUUID } from "node:crypto";
import { chmodSync, lstatSync, type Stats } from "node:fs";
import { lstat, open, readFile, rm } from "node:fs/promises";
import { connect, createServer, type Server, type Socket } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { adapters } from "@matka/adapters";
import {
  SessionRegistry,
  TrackingError,
  type Change,
} from "@matka/core/tracking";
import {
  answersWhenHosted,
  LOCAL_PROTOCOL_VERSION,
  localRequestSchema,
  MAX_REQUEST_BYTES,
  type LocalErrorCode,
  type LocalRequest,
  type LocalResponse,
  type LocalResult,
  type LocalRequestType,
  type AgentKind,
  type DaemonMode,
  type HookName,
  type Observation,
  type SessionEvent,
  type SessionView,
} from "@matka/protocol";
import { z } from "zod";
import { Store } from "../auth/store.ts";
import { createApi } from "../auth/api.ts";
import { Renewal } from "../auth/renewal.ts";
import { linkApi } from "../link/api.ts";
import { DeviceLink, type LinkTimings } from "../link/connection.ts";
import { Launches, type LaunchOptions } from "../launch/service.ts";
import { removePolicy } from "../launch/policy.ts";
import { RemoteAnswers, type RemoteOptions } from "../remote/answers.ts";
import { TerminalLogs, type LogOptions } from "../logs/service.ts";
import { Runs, type Conversation } from "../runtime/runs.ts";
import { logAccount } from "../logs/store.ts";
import { Sharing, type SharingOptions } from "../sync/sharing.ts";
import { ActivityFeed } from "./activity.ts";
import { ensurePrivateDirectory, errorCode, StorageError } from "./files.ts";
import { Questions } from "./questions.ts";
import { encodeFrame, FrameDecoder, FrameTooLarge } from "./frames.ts";
import { endpoint, type Endpoint } from "./transport.ts";

const MAX_CONNECTIONS = 64;
/** A client has this long to send a request, and to send the next one. */
const IDLE_MS = 2_000;
const OWNERSHIP_CHECK_MS = 2_000;
/** How long a normal stop waits for the server. */
const FLUSH_MS = 2_000;
/** For the answer to whoever asked the daemon to stop. */
const FAREWELL_MS = 20;
/** How long an announced conversation is awaited, unless it is repeated. */
const EXPECT_MS = 10_000;
/** How far apart two hooks can report that an agent ran at the same time. */
const SAME_MOMENT_MS = 5_000;

export type DaemonOptions = {
  home: string;
  keepProjectNames?: boolean;
  mode?: DaemonMode;
  registry?: SessionRegistry;
  idleMs?: number;
  sharing?: Partial<SharingOptions>;
  remote?: RemoteOptions;
  logs?: LogOptions;
  launch?: LaunchOptions;
  /** False when a test stands in for the server, so nothing is connected. */
  link?: LinkTimings | false;
  /** How often to look whether the credential ends soon. */
  renewMs?: number;
};
export type Daemon = {
  socket: string;
  /** Settles when the daemon has stopped, whatever the reason. */
  closed: Promise<Ending>;
  close: () => Promise<void>;
  /** Looks now, not at the next hour, whether the credential ends soon. */
  renew: () => Promise<void>;
};
/** `displaced`: its socket is gone. `replaced`: another daemon takes over. */
export type Ending = "stopped" | "displaced" | "replaced";

/**
 * Keeps the connection open for a slow answer. The signal fires when the
 * client goes away.
 */
type Hold = () => AbortSignal;

type Parts = {
  registry: SessionRegistry;
  sharing: Sharing;
  remote: RemoteAnswers;
  /** Absent when their file cannot be used. Then no run is recognized. */
  runs: Runs | undefined;
  logs: TerminalLogs;
  link: DeviceLink;
  /** Starts agents for the paired account. Needs the runs. */
  launches: () => Launches | undefined;
  home: string;
  feed: ActivityFeed;
  /** The event that the registry stored last, if any. */
  takeEvent: () =>
    { event: SessionEvent; hook: HookName | undefined } | undefined;
  mode: DaemonMode;
  projectNames: boolean;
  stop: (reason: Ending) => void;
};

function handler(parts: Parts) {
  const { registry, sharing, remote, runs, logs, link, feed } = parts;
  const { mode, projectNames } = parts;
  const startedAt = new Date().toISOString();
  const withRun = (session: SessionView): SessionView => {
    const run = runs?.of(session);
    if (!run) return session;
    const { id: runId, generation } = run;
    return { ...session, managed: { runId, generation } };
  };
  const decorate = (session: SessionView) =>
    withRun(remote.decorate(sharing.decorate(session)));
  const follow = (change: Change) => {
    if (change.changed) {
      feed.tracking(change.session, change.session.tracking !== null);
      // Shared until it was last closed, so its history goes on there too.
      sharing.goOn(change.session);
    }
    return change;
  };
  /** Conversations that somebody is about to resume in a terminal. */
  const expected = new Map<
    string,
    { claim: string; until: number; tracked: boolean }
  >();
  const expectedKey = (one: {
    agent: AgentKind;
    sessionId: string;
    profile?: string | undefined;
  }) => JSON.stringify([one.agent, one.profile, one.sessionId]);
  const expect = (request: Extract<LocalRequest, { type: "expect" }>) => {
    const now = Date.now();
    for (const [key, { until }] of expected)
      if (until < now) expected.delete(key);
    const key = expectedKey(request);
    const { claim, step } = request;
    const known = expected.get(key);
    if (known && known.claim !== claim) throw new TrackingError("in_use");
    const tracked = known?.tracked ?? false;
    if (step === "over") expected.delete(key);
    else if (step === "wait")
      expected.set(key, { claim, tracked, until: now + EXPECT_MS });
    return { tracked };
  };
  /**
   * Whether this is the very conversation that was announced. Where one server
   * runs the hooks of all terminals, they cannot know the claim.
   */
  const isExpected = ({ event, managedRun, ...one }: Observation) => {
    const found = expected.get(expectedKey(one));
    if (
      !found ||
      found.until < Date.now() ||
      event?.type !== "session.started" ||
      event.source !== "resume" ||
      (adapters[one.agent].launch.hooksInherit && managedRun !== found.claim)
    )
      return false;
    found.tracked = true;
    return true;
  };
  /** For a session that is known to be over without having said so. */
  const close = (session: Conversation) => {
    const isOpen = registry
      .list()
      .some(
        ({ agent, sessionId, profile, status }) =>
          agent === session.agent &&
          sessionId === session.sessionId &&
          profile === session.profile &&
          status !== "ended",
      );
    if (!isOpen) return;
    const occurredAt = new Date().toISOString();
    const event = { type: "session.ended" } as const;
    // Its run has to know too, or the same session could not begin there again.
    const managedRun = runs?.of(session)?.id;
    observe(randomUUID(), {
      ...{ ...session, occurredAt, event },
      ...(managedRun ? { managedRun } : {}),
    });
  };
  /**
   * Some agents report the start of a session together with its first prompt.
   * These are two processes, so on a busy computer the prompt can be here
   * first. Others never say that they resume a conversation.
   */
  const isNamedLate = (agent: AgentKind) => {
    const { hooksInherit, named } = adapters[agent].launch;
    return hooksInherit && named === "first_prompt";
  };
  /** What such a prompt proves about a run, or a resumption that Matka began. */
  const startOf = ({ event, managedRun, ...one }: Observation) => {
    if (event?.type !== "prompt.submitted" || !managedRun) return undefined;
    const isLate = isNamedLate(one.agent);
    if (!isLate && !adapters[one.agent].launch.resumesSilently)
      return undefined;
    const found = expected.get(expectedKey(one));
    if (found?.claim === managedRun && !found.tracked)
      return found.until >= Date.now() ? "resume" : undefined;
    const run = runs?.get(managedRun);
    if (run?.state !== "running" || run.agent !== one.agent) return undefined;
    // Only the agent of the run itself can say something before all others.
    if (!run.session) return isLate ? "startup" : undefined;
    const isSame = run.session === one.sessionId && run.profile === one.profile;
    return run.expected && isSame ? "resume" : undefined;
  };
  /** When each session of such an agent, still open, had its last prompt. */
  const prompted = new Map<string, number>();
  const notePrompt = (observation: Observation) => {
    if (!isNamedLate(observation.agent)) return;
    const at = Date.parse(observation.occurredAt);
    for (const [old, time] of prompted)
      if (at - time > SAME_MOMENT_MS) prompted.delete(old);
    prompted.set(expectedKey(observation), at);
  };
  /** Whether the start of the same moment comes only now. It says no more. */
  const isLateStart = (observation: Observation) => {
    const { agent, event, occurredAt } = observation;
    if (!isNamedLate(agent)) return false;
    const key = expectedKey(observation);
    const at = Date.parse(occurredAt);
    if (event?.type === "session.ended") prompted.delete(key);
    if (event?.type !== "session.started") return false;
    const before = prompted.get(key);
    prompted.delete(key);
    return before !== undefined && Math.abs(at - before) <= SAME_MOMENT_MS;
  };
  /** Whether this comes from a subagent that looks like a session. */
  const isUnopened = (one: Observation) =>
    adapters[one.agent].launch.unmarkedSubagents === true &&
    !["session.started", "prompt.submitted"].includes(one.event?.type ?? "") &&
    !registry.selectorOf(one).instanceId;
  /** Everything that follows from one report of a hook. */
  const observe = (id: string, observation: Observation) => {
    if (isUnopened(observation) || isLateStart(observation)) return;
    const source = startOf(observation);
    if (source) {
      // An earlier prompt has nothing to do with this start.
      prompted.delete(expectedKey(observation));
      observe(randomUUID(), {
        ...observation,
        hook: "SessionStart",
        event: { type: "session.started", source },
      });
    }
    if (observation.event?.type === "prompt.submitted") notePrompt(observation);
    registry.observe(id, observation);
    const { agent, profile } = observation;
    const selector = registry.selectorOf(observation);
    const stored = parts.takeEvent();
    let view: SessionView;
    try {
      view = registry.get(selector);
    } catch (error) {
      // There was no room for another session.
      if (error instanceof TrackingError) return;
      throw error;
    }
    feed.seen(view);
    if (stored) feed.event(view, stored.event, stored.hook);
    // Whoever starts an agent with Matka has chosen this very session.
    const { managedRun } = observation;
    const before = managedRun ? runs?.get(managedRun) : undefined;
    const announced = isExpected(observation);
    const bound = !announced && runs?.bind(observation);
    if (announced || bound === "bound" || bound === "resumed") {
      if (bound === "bound" && before?.sessionOpen && before.session)
        close({
          ...{ agent, sessionId: before.session },
          ...(profile ? { profile } : {}),
        });
      try {
        follow(registry.track(selector));
      } catch (error) {
        if (!(error instanceof TrackingError)) throw error;
      }
    }
    parts.launches()?.seen(observation);
  };
  const conversationOf = (observation: Observation): Conversation => {
    const { agent, sessionId, profile } = observation;
    return { agent, sessionId, ...(profile ? { profile } : {}) };
  };
  /** The programs of sessions that will not say when they end. */
  const processes = new Map<string, { pid: number; one: Conversation }>();
  const remember = (observation: Observation, pid: number | undefined) => {
    if (pid === undefined || !adapters[observation.agent].launch.endsSilently)
      return;
    const one = conversationOf(observation);
    processes.set(expectedKey(one), { pid, one });
  };
  const questions = new Questions({
    status: (one) => {
      const selector = registry.selectorOf(one);
      if (!selector.instanceId) return undefined;
      const { status } = registry.get(selector);
      return status === "ended" ? undefined : status;
    },
    report: (one, event) => {
      const occurredAt = new Date().toISOString();
      observe(randomUUID(), { ...one, occurredAt, event });
    },
  });
  /** Before the hook is answered, because then a command could start. */
  const watchCommand = async (
    observation: Observation,
    pid: number | undefined,
  ) => {
    const { agent, event, toolCallId } = observation;
    const { asksSilently } = adapters[agent].launch;
    if (
      pid !== undefined &&
      toolCallId &&
      event?.type === "tool.started" &&
      event.tool === asksSilently?.tool &&
      !isUnopened(observation)
    )
      await questions.announced(conversationOf(observation), toolCallId, pid);
  };
  const decorated = (change: Change) => ({
    ...change,
    session: decorate(change.session),
  });
  /** One that never says it ends when its program does. */
  const closeGone = () => {
    for (const [key, { pid, one }] of processes) {
      if (isAlive(pid)) continue;
      processes.delete(key);
      close(one);
    }
  };
  /** An agent that was killed says nothing, but its launcher saw it end. */
  const closeAbandoned = () => {
    for (const session of runs?.takeAbandoned() ?? []) close(session);
    closeGone();
    parts.launches()?.settle();
  };
  /** Sessions whose agents ask Matka itself. Their hosts repeat it. */
  const hosted = new Set<string>();
  const handle = async (
    request: LocalRequest,
    hold: Hold,
  ): Promise<LocalResult<LocalRequestType>> => {
    switch (request.type) {
      case "observe":
        remember(request.observation, request.process);
        if (request.observation.state) {
          const { state, occurredAt } = request.observation;
          const one = conversationOf(request.observation);
          questions.state(one, state, Date.parse(occurredAt));
          return {};
        }
        questions.seen(request.observation);
        if (request.hosted) hosted.add(expectedKey(request.observation));
        observe(request.id, request.observation);
        await watchCommand(request.observation, request.process);
        return request.accepts
          ? { prompt: remote.next(registry, request.observation) }
          : {};
      case "next":
        hosted.add(expectedKey(request));
        return { prompt: await remote.take(registry, request, hold()) };
      case "control":
        remember(request.observation, request.process);
        notePrompt(request.observation);
        return decorated(
          follow(
            registry.control(request.id, request.action, request.observation),
          ),
        );
      case "sessions":
        closeGone();
        return {
          sessions: registry.list().map(decorate),
        };
      case "track":
        return decorated(follow(registry.track(request.selector)));
      case "untrack": {
        const change = follow(registry.untrack(request.selector));
        sharing.forget(change.session);
        return change;
      }
      case "share":
        return sharing.share(
          ...([registry, request.selector, request.destination] as const),
          request.run,
        );
      case "unshare": {
        const { tracking } = registry.get(request.selector);
        if (tracking) remote.revoke(tracking.runId, "sharing_ended");
        const shared = tracking && sharing.sharedRun(tracking.runId);
        if (shared) logs.withdraw(shared);
        return sharing.unshare(registry, request.selector);
      }
      case "remote": {
        const session = registry.get(request.selector);
        const { agent } = session;
        const { permission, question } = adapters[agent].capabilities.remote;
        // Nothing could ever be answered, so nobody shall wait for it.
        if (!permission && !question) throw new TrackingError("unavailable");
        if (answersWhenHosted(agent) && !hosted.has(expectedKey(session)))
          throw new TrackingError("not_hosted");
        return remote.enable(
          ...([registry, request.selector, request.destination] as const),
          { prompts: request.prompts, commands: request.commands },
        );
      }
      case "unremote":
        return remote.disable(registry, request.selector);
      case "ask":
        if (!request.again) observe(request.id, request.observation);
        return remote.ask(registry, request.observation, request.request);
      case "await":
        return { decision: await remote.wait(request.interventionId, hold()) };
      case "handed": {
        const working = remote.handed(request.interventionId);
        // Its hook reported the end of the turn, which now goes on instead.
        if (working)
          observe(randomUUID(), {
            ...working,
            occurredAt: new Date().toISOString(),
            event: { type: "prompt.submitted" },
          });
        return {};
      }
      case "withdraw":
        // Before anything else, so that nothing more is started.
        await removePolicy(parts.home);
        await parts.launches()?.refresh();
        remote.withdraw();
        logs.withdrawAll();
        return sharing.withdraw();
      case "paired":
        await link.refresh();
        return {};
      case "launching":
        return (
          (await parts.launches()?.refresh()) ?? {
            state: "storage",
            running: 0,
          }
        );
      case "expect":
        return expect(request);
      case "status":
        return {
          ...{ startedAt, mode, ...registry.counts() },
          ...{ sync: sharing.status(), remote: remote.status() },
          logs: logs.status(),
          link: link.status(),
        };
      case "logged":
        logs.wake();
        return {};
      case "upload": {
        if (!logs.canSend) throw new TrackingError("unavailable");
        const run = runs?.get(request.run);
        // Its terminal could show a session that nobody shared.
        if (run && !adapters[run.agent].launch.oneAtATime)
          throw new TrackingError("unavailable");
        if (!run?.session || !run.sessionOpen)
          throw new TrackingError("not_found");
        const selector = registry.selectorOf({
          ...{ agent: run.agent, sessionId: run.session },
          ...(run.profile ? { profile: run.profile } : {}),
        });
        const { tracking } = registry.get(selector);
        const shared = tracking && sharing.sharedRun(tracking.runId);
        if (!shared) throw new TrackingError("not_shared");
        const { generation } = run;
        const account = logAccount(request.destination);
        const consent = { run: run.id, generation, shared, account };
        const outcome = logs.agree(consent);
        if (outcome !== "agreed") throw new TrackingError(outcome);
        return { changed: true };
      }
      case "unupload":
        return { changed: logs.withdrawRun(request.run) };
      case "activity":
        return { entries: feed.after(request.after) };
      case "stop": {
        const { handover, force } = request;
        // Tracking and open questions live in this process only.
        const busy =
          registry.counts().tracked > 0 || remote.status().waiting > 0;
        if (busy && !force) throw new TrackingError("in_use");
        setTimeout(() => {
          parts.stop(handover ? "replaced" : "stopped");
        }, FAREWELL_MS);
        return { mode, projectNames };
      }
      case "events":
        return registry.events(request.selector, request.limit);
    }
  };
  const isAnnounced = (one: Pick<Conversation, keyof Conversation>) => {
    const found = expected.get(expectedKey(one));
    return found !== undefined && found.until >= Date.now();
  };
  return { handle, closeAbandoned, questions, isAnnounced };
}
type Handle = ReturnType<typeof handler>["handle"];

const head = z.looseObject({ v: z.unknown(), id: z.unknown() });

/** Answers one frame. Never throws, and never repeats the input. */
async function answer(
  frame: string,
  handle: Handle,
  hold: Hold,
): Promise<LocalResponse> {
  const v = LOCAL_PROTOCOL_VERSION;
  let id: string | null = null;
  const fail = (code: LocalErrorCode): LocalResponse => ({
    ...{ v, id, ok: false },
    error: { code },
  });
  try {
    let json: unknown;
    try {
      json = JSON.parse(frame);
    } catch {
      return fail("invalid_request");
    }
    const start = head.safeParse(json);
    if (!start.success) return fail("invalid_request");
    id = z.uuid().safeParse(start.data.id).data ?? null;
    if (start.data.v !== v) return fail("unsupported_version");
    const request = localRequestSchema.safeParse(json);
    if (!request.success) return fail("invalid_request");
    const result = await handle(request.data, hold);
    return { v, id: request.data.id, ok: true, result };
  } catch (error) {
    return fail(error instanceof TrackingError ? error.code : "internal");
  }
}

function serve(socket: Socket, handle: Handle, idleMs: number) {
  const decoder = new FrameDecoder(MAX_REQUEST_BYTES);
  let frames = 0;
  // An absolute deadline, so a slow trickle cannot hold a connection open.
  // After a standstill, such as a disk that did not finish a write, it is
  // over before a request that arrived in time was read. So that comes first.
  const expire = () => {
    const before = frames;
    setImmediate(() => {
      if (frames === before) socket.destroy();
    });
  };
  let deadline = setTimeout(expire, idleMs);
  const respond = (response: LocalResponse) =>
    socket.write(encodeFrame(response));
  socket.on("error", () => undefined);
  const closed = new AbortController();
  socket.on("close", () => {
    clearTimeout(deadline);
    closed.abort();
  });
  let held = false;
  const hold: Hold = () => {
    clearTimeout(deadline);
    held = true;
    // Only a socket that reads notices that the other side went away.
    socket.resume();
    return closed.signal;
  };
  async function receive(chunk: Buffer) {
    try {
      for (const frame of decoder.push(chunk)) {
        frames++;
        // It limits how long the other side is silent, not how long this one
        // works. The other side stops waiting when it wants to.
        clearTimeout(deadline);
        const response = await answer(frame, handle, hold);
        if (!held && !socket.destroyed) deadline = setTimeout(expire, idleMs);
        const accepted = respond(response);
        if (held) {
          socket.end();
          return;
        }
        // A client that does not read its answers is cut off.
        if (!accepted && socket.writableLength > 2 ** 21) socket.destroy();
      }
    } catch (error) {
      const code = error instanceof FrameTooLarge ? "too_large" : "internal";
      respond({
        ...{ v: LOCAL_PROTOCOL_VERSION, id: null, ok: false },
        error: { code },
      });
      socket.end();
    }
  }
  socket.on("data", (chunk: Buffer) => {
    if (socket.writableEnded) return;
    // Nothing may follow a request that is still being answered.
    if (held) {
      socket.destroy();
      return;
    }
    // Paused meanwhile, so answers keep their order and requests cannot pile
    // up in memory.
    socket.pause();
    void receive(chunk).finally(() => socket.resume());
  });
}

const running = () => new StorageError("The Matka daemon is already running.");

/** True if something accepts connections, false if nothing does. */
function isListening(path: string) {
  return new Promise<boolean>((resolve, reject) => {
    const probe = connect(path);
    const timer = setTimeout(() => {
      probe.destroy();
      resolve(true);
    }, 1_000);
    probe.on("connect", () => {
      clearTimeout(timer);
      probe.destroy();
      resolve(true);
    });
    probe.on("error", (error) => {
      clearTimeout(timer);
      const code = errorCode(error);
      if (code === "ECONNREFUSED" || code === "ENOENT") resolve(false);
      else if (code === "EAGAIN") resolve(true);
      else reject(new StorageError(`${path} could not be checked.`));
    });
  });
}

/** Removes a socket that a crashed daemon left behind, and nothing else. */
async function clearStaleSocket(path: string) {
  let stats: Stats;
  try {
    stats = await lstat(path);
  } catch (error) {
    if (errorCode(error) === "ENOENT") return;
    throw error;
  }
  if (!stats.isSocket() || stats.uid !== process.getuid?.())
    throw new StorageError(
      `${path} is not a Matka socket. Move it away and try again.`,
    );
  if (await isListening(path)) throw running();
  await rm(path, { force: true });
}

const isAlive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return errorCode(error) === "EPERM";
  }
};

/** Lets one process at a time inspect, clear and bind the socket. */
async function withStartLock<T>(path: string, action: () => Promise<T>) {
  const deadline = Date.now() + 3_000;
  for (;;) {
    try {
      const file = await open(path, "wx", 0o600);
      try {
        await file.writeFile(String(process.pid));
      } finally {
        await file.close();
      }
      break;
    } catch (error) {
      if (errorCode(error) !== "EEXIST") throw error;
      if (Date.now() > deadline)
        throw new StorageError(
          `Another Matka daemon is starting. If not, delete ${path}`,
        );
      const holder = Number(await readFile(path, "utf8").catch(() => ""));
      // Zero means that the holder has not written its ID yet.
      if (holder > 0 && !isAlive(holder)) await rm(path, { force: true });
      else await delay(50);
    }
  }
  try {
    return await action();
  } finally {
    await rm(path, { force: true });
  }
}

function bind(server: Server, path: string) {
  return new Promise<void>((resolve, reject) => {
    server.once("error", (error) => {
      reject(
        errorCode(error) === "EADDRINUSE"
          ? running()
          : new StorageError(`${path} could not be opened.`),
      );
    });
    // The socket must never exist with wider permissions, not even briefly.
    const previous = process.umask(0o177);
    try {
      server.listen({ path }, resolve);
    } finally {
      process.umask(previous);
    }
  });
}

const inode = (path: string) => {
  try {
    return lstatSync(path).ino;
  } catch {
    return undefined;
  }
};

export async function startDaemon(options: DaemonOptions): Promise<Daemon> {
  const place: Endpoint = endpoint(options.home);
  await ensurePrivateDirectory(options.home);
  await ensurePrivateDirectory(place.directory);
  let parts: ReturnType<typeof handler>;
  let sharing: Sharing | undefined;
  let remote: RemoteAnswers | undefined;
  let runs: Runs | undefined;
  let logs: TerminalLogs | undefined;
  let link: DeviceLink | undefined;
  let renewal: Renewal | undefined;
  let launches: Launches | undefined;
  const sockets = new Set<Socket>();
  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
    serve(socket, parts.handle, options.idleMs ?? IDLE_MS);
  });
  server.maxConnections = MAX_CONNECTIONS;
  await withStartLock(place.lock, async () => {
    await clearStaleSocket(place.socket);
    await bind(server, place.socket);
    chmodSync(place.socket, 0o600);
    // Only the daemon that owns the socket may touch the outbox. This runs
    // before the first connection is accepted.
    const store = new Store(options.home);
    const credentials =
      options.sharing?.credentials ?? (() => store.readCredentials());
    link = new DeviceLink({
      credentials,
      ...(options.link ? { timings: options.link } : {}),
    });
    const open = link;
    renewal = new Renewal({
      store,
      api: createApi,
      renewed: () => void open.renewed(),
      checkMs: options.renewMs,
    });
    const connection = options.link === false ? {} : { link };
    const api = linkApi(link);
    const share = new Sharing(options.home, {
      ...{ credentials, api, ...connection, ...options.sharing },
    });
    sharing = share;
    link.listen({
      change: () => {
        share.linkChanged();
      },
    });
    const feed = new ActivityFeed();
    const answers = new RemoteAnswers(options.home, share, {
      watch: (session, step) => {
        try {
          feed.remote(registry.get(registry.selectorOf(session)), step);
        } catch (error) {
          // The session is gone, and so is its place in the list.
          if (!(error instanceof TrackingError)) throw error;
        }
      },
      ...{ credentials, api, ...connection, ...options.remote },
    });
    remote = answers;
    try {
      runs = new Runs(options.home);
    } catch (error) {
      if (!(error instanceof StorageError)) throw error;
    }
    const terminal = new TerminalLogs(options.home, runs, {
      ...(options.link === false ? {} : { link: link.batches }),
      ...options.logs,
    });
    logs = terminal;
    let latest: ReturnType<Parts["takeEvent"]>;
    const registry =
      options.registry ??
      new SessionRegistry({
        newId: randomUUID,
        keepProjectNames: options.keepProjectNames ?? false,
        listener: {
          event: (...args) => {
            latest = { event: args[0], hook: args[2] };
            share.listener.event(...args);
            answers.listener.event(...args);
          },
          ended: (...args) => {
            // No answer may arrive for a run that just ended.
            answers.listener.ended(...args);
            const [runId, reason] = args;
            const shared = share.sharedRun(runId);
            if (shared && reason === "untracked") terminal.withdraw(shared);
            else if (shared) terminal.complete(shared);
            share.listener.ended(...args);
          },
        },
      });
    answers.connect(registry);
    parts = handler({
      ...{ registry, sharing: share, remote: answers, runs },
      ...{ logs: terminal, link, home: options.home },
      launches: () => launches,
      feed,
      takeEvent: () => {
        const event = latest;
        latest = undefined;
        return event;
      },
      mode: options.mode ?? "foreground",
      projectNames: options.keepProjectNames ?? false,
      stop,
    });
    if (runs)
      launches = new Launches(options.home, {
        ...{ credentials, link, runs, registry },
        ...{ sharing: share, answers, isExpected: parts.isAnnounced },
        options: options.launch,
      });
  });
  server.on("error", () => undefined);
  // Whatever sessions there are. It stays until this daemon stops.
  if (options.link !== false) {
    link?.start();
    renewal?.start();
    void renewal?.check();
  }

  const own = inode(place.socket);
  let finish: (reason: Ending) => void = () => undefined;
  const closed = new Promise<Ending>((resolve) => {
    finish = resolve;
  });
  // If the socket file is gone or replaced, no client can reach this process.
  const watch = setInterval(() => {
    if (inode(place.socket) !== own) stop("displaced");
    else {
      parts.closeAbandoned();
      logs?.check();
    }
  }, OWNERSHIP_CHECK_MS);
  let stopping = false;
  function stop(reason: Ending) {
    if (stopping) return;
    stopping = true;
    clearInterval(watch);
    const ours = inode(place.socket) === own;
    if (ours) {
      // Also removes the socket file.
      server.close(() => {
        finish(reason);
      });
    } else {
      // Closing would delete the file that replaced ours.
      server.unref();
      finish("displaced");
    }
    for (const socket of sockets) socket.destroy();
  }
  const finished = closed.then(async (reason) => {
    // A daemon that was replaced leaves delivery to its successor.
    const flushMs = reason === "displaced" ? 0 : FLUSH_MS;
    await Promise.all([remote?.stop(flushMs), sharing?.stop(flushMs)]);
    parts.questions.stop();
    await launches?.stop();
    logs?.stop();
    renewal?.stop();
    link?.stop();
    runs?.close();
    return reason;
  });
  return {
    socket: place.socket,
    closed: finished,
    renew: () => renewal?.check() ?? Promise.resolve(),
    async close() {
      stop("stopped");
      await finished;
    },
  };
}
