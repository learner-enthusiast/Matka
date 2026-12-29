import { createHash, randomUUID } from "node:crypto";
import { AppError } from "@matka/core";
import {
  announce,
  models,
  type DatabaseExecutor,
  type LaunchDetails,
  type LaunchRow,
  type MatkaDatabase,
  type Reader,
} from "@matka/db";
import {
  COMMAND_OUTBOX_CHANNEL,
  LAUNCH_TTL_SECONDS,
  launchCommandSchema,
  launchPromptStateSchema,
  launchReasonSchema,
  launchStateSchema,
  MAX_OPEN_LAUNCHES,
  type CommandNotice,
  type LaunchCommand,
  type LaunchControls,
  type LaunchInput,
  type LaunchOffer,
  type LaunchOutput,
  type LaunchReport,
  type LaunchReportResponse,
  type LaunchState,
  type LaunchTarget,
  type LaunchView,
  type LinkClosed,
} from "@matka/protocol";
import type { ConnectionPrincipal, DevicePrincipal } from "./principal.ts";
import { toMachine } from "./session.service.ts";
import { decodePosition, encodePosition, paginate } from "./utils/cursor.ts";
import { RateLimiter } from "./utils/rate-limiter.ts";
import { launchChange, publish, type Signals } from "./utils/signals.ts";

const REQUESTS_PER_MINUTE = 10;
/** A machine that took a request and then says nothing for this long. */
const SILENCE = { startingSeconds: 15 * 60, unconfirmedSeconds: 24 * 3_600 };

export type LaunchDelivery =
  | { type: "launch"; command: LaunchCommand }
  | Pick<LinkClosed, "type" | "id" | "status">;

type Wanted = Pick<
  Parameters<typeof models.insertLaunch>[1],
  "kind" | "agent" | "project" | "targetId" | "sessionId" | "promptState"
> & { request: LaunchCommand["request"] };

const refuse = (publicMessage: string) =>
  new AppError("CONFLICT", { publicMessage });

/** How far a request got. A report never leads back. */
const rank: Record<LaunchState, number> = {
  ...{ requested: 0, received: 1, starting: 2, unconfirmed: 3 },
  // Better evidence can still arrive for this one.
  uncertain: 4,
  ...{ running: 5, stopped: 5, refused: 5, failed: 5 },
  ...{ expired: 6, cancelled: 6 },
};
const isFinal = (state: LaunchState) => rank[state] >= rank.uncertain;
const stateOf = ({ state }: Pick<LaunchRow, "state">) =>
  launchStateSchema.parse(state);

/**
 * Requests to start, resume or stop an agent on a machine whose owner allowed
 * it there. A request is committed before the machine hears of it, and the
 * machine acts only after it claimed the request here, once. Locks are taken
 * in the order device, session, request.
 *
 * What a machine offers is kept by the process that it is connected to, like
 * the connection itself.
 */
export class LaunchService {
  private readonly db: MatkaDatabase;
  private readonly signals: Signals;
  private readonly offers = new Map<string, LaunchOffer>();
  private readonly attempts = new RateLimiter(REQUESTS_PER_MINUTE, 60_000);
  constructor(db: MatkaDatabase, signals: Signals) {
    this.db = db;
    this.signals = signals;
  }

  private async lockAccess(tx: DatabaseExecutor, principal: DevicePrincipal) {
    await models.lockDeviceForIngestion(tx, principal);
    if (!(await models.isCredentialActive(tx, principal)))
      throw new AppError("UNAUTHENTICATED");
  }

  // For machines

  /** Null when nothing may be started there, or when it disconnected. */
  offer({ deviceId, userId }: DevicePrincipal, offer: LaunchOffer | null) {
    if (offer) this.offers.set(deviceId, offer);
    else if (!this.offers.delete(deviceId)) return;
    this.signals.users.emit(userId, { type: "devices" });
  }

  /** What to tell the machine about one request now, if anything. */
  deliver(
    principal: DevicePrincipal,
    id: string,
  ): Promise<LaunchDelivery | undefined> {
    const { deviceId } = principal;
    return this.db.transaction(async (tx) => {
      await this.lockAccess(tx, principal);
      const closed = (status: LinkClosed["status"]) =>
        ({ type: "closed", id, status }) as const;
      const row = await models.lockLaunch(tx, { deviceId, id });
      if (!row) return closed("unknown");
      const state = stateOf(row);
      if (state === "expired" || state === "cancelled") return closed(state);
      if (state !== "requested") return undefined;
      if (row.overdue || row.validForMs <= 0) return closed("expired");
      await models.recordLaunchAttempt(tx, id);
      return {
        type: "launch",
        command: launchCommandSchema.parse({
          ...{ commandId: id, deliveryId: randomUUID(), deviceId },
          ...{ validForMs: row.validForMs, request: row.request },
        }),
      };
    });
  }

  /** What waits for a machine that just connected. */
  async undelivered({ deviceId }: DevicePrincipal): Promise<string[]> {
    const rows = await models.listUndeliveredLaunches(
      this.db,
      { deviceId },
      MAX_OPEN_LAUNCHES * 2,
    );
    return rows.map(({ id }) => id);
  }

  /** Repeating a report changes nothing. */
  report(
    principal: DevicePrincipal,
    report: LaunchReport,
  ): Promise<LaunchReportResponse> {
    const { deviceId, userId } = principal;
    const { id, outcome } = report;
    return publish(this.db, this.signals, async (tx, tell) => {
      await this.lockAccess(tx, principal);
      const run =
        outcome === "running"
          ? await models.lockRun(tx, { deviceId, runId: report.runId })
          : undefined;
      const row = await models.lockLaunch(tx, { deviceId, id });
      if (!row) return { status: "unknown" as const };
      const state = stateOf(row);
      if (state === "expired" || state === "cancelled")
        return { status: "closed" as const };
      if (state === "requested" && outcome === "received" && row.overdue) {
        await models.advanceLaunch(tx, id, { state: "expired", final: true });
        tell(launchChange(userId, id));
        return { status: "closed" as const };
      }
      if (outcome === "running") {
        if (!run) return { status: "unknown_run" as const };
        // A session of another agent proves nothing about this request.
        if (run.agent !== row.agent || row.kind === "stop")
          return { status: "unknown" as const };
        if (row.sessionId && row.sessionId !== run.id)
          return { status: "unknown" as const };
      }
      const changes =
        rank[outcome] > rank[state] ||
        (outcome === "running" &&
          state === "running" &&
          report.prompt !== row.promptState);
      if (changes) {
        await models.advanceLaunch(tx, id, {
          ...{ state: outcome, final: isFinal(outcome) },
          reason: "reason" in report ? report.reason : null,
          ...(outcome === "running"
            ? { sessionId: report.runId, promptState: report.prompt }
            : {}),
        });
        tell(launchChange(userId, id));
      }
      return { status: "recorded" as const };
    });
  }

  // For people

  async targets(reader: Reader): Promise<{ items: LaunchTarget[] }> {
    const devices = await models.listStartableDevices(this.db, reader);
    return {
      items: devices.flatMap((device) => {
        const offer = this.offerOf(device.id);
        return offer ? [{ machine: toMachine(device), offer }] : [];
      }),
    };
  }
  private offerOf(deviceId: string) {
    return this.signals.online.has(deviceId)
      ? this.offers.get(deviceId)
      : undefined;
  }

  /** What can be done with one session now. The machine decides in the end. */
  async controls(reader: Reader, sessionId: string): Promise<LaunchControls> {
    const row = await models.getOwnedSession(this.db, reader, sessionId);
    if (!row) throw new AppError("NOT_FOUND");
    const offer = this.offerOf(row.machine.id);
    if (!offer) return { stop: null, resume: null, change: null };
    const { session } = row;
    const isOpen = !session.trackingEndedAt && !session.endedAt;
    const agent = offer.agents.find(({ agent }) => agent === session.agent);
    const stop = await models.findLaunchOfSession(
      ...([this.db, reader, sessionId, offer.running] as const),
    );
    const again =
      agent?.state === "ready" ? { ...agent, policy: offer.policy } : null;
    const using = offer.using.find(({ launchId }) => launchId === stop);
    return {
      stop: stop ?? null,
      resume: isOpen ? null : again,
      change:
        isOpen && stop && again
          ? {
              ...again,
              using: {
                model: using?.model ?? null,
                effort: using?.effort ?? null,
              },
            }
          : null,
    };
  }

  async get(reader: Reader, id: string): Promise<LaunchView> {
    const row = await models.getLaunch(this.db, reader, id);
    if (!row) throw new AppError("NOT_FOUND");
    return this.toView(row);
  }
  async list(
    reader: Reader,
    input: {
      cursor?: string | undefined;
      limit: number;
      deviceId?: string | undefined;
    },
  ) {
    const { cursor, limit, deviceId } = input;
    const rows = await models.listLaunches(
      this.db,
      reader,
      { deviceId },
      { after: decodePosition(cursor), limit: limit + 1 },
    );
    return paginate(
      rows,
      limit,
      (row) => this.toView(row),
      (row) => encodePosition({ at: row.position, id: row.launch.id }),
    );
  }

  /** Withdraws a request that the machine has not claimed yet. */
  async cancel(userId: string, id: string): Promise<LaunchView> {
    const { machine } = await this.get(userId, id);
    await publish(this.db, this.signals, async (tx, tell) => {
      const target = { deviceId: machine.id, id };
      await models.lockDeviceForIngestion(tx, { userId, ...target });
      const row = await models.lockLaunch(tx, target);
      if (row?.state === "cancelled") return;
      if (row?.state !== "requested")
        throw refuse("The machine has this request already");
      await models.advanceLaunch(tx, id, { state: "cancelled", final: true });
      tell(launchChange(userId, id), {
        ...{ to: "device", deviceId: machine.id },
        notice: { type: "launch", id },
      });
    });
    return this.get(userId, id);
  }

  /**
   * For a person, or for an agent that they connected. That one gets the same
   * checks, and before them its own: the scope, and what is assigned to it.
   */
  async request(
    by: string | ConnectionPrincipal,
    input: LaunchInput,
  ): Promise<LaunchOutput> {
    const [connection, userId] =
      typeof by === "string" ? [undefined, by] : [by, by.userId];
    const connectionId = connection?.connectionId ?? null;
    const { deviceId, idempotencyKey, request } = input;
    const requestDigest = createHash("sha256")
      .update(
        JSON.stringify([
          ...[deviceId, sorted(request)],
          // Nobody gets the receipt of somebody else by guessing a key.
          ...(connectionId ? [connectionId] : []),
        ]),
      )
      .digest("hex");
    const { id, status } = await publish(
      ...([this.db, this.signals] as const),
      async (tx, tell) => {
        if (connection) await this.checkGrant(tx, connection, input);
        const device = await models.getOwnedDevice(tx, userId, deviceId);
        if (!device || device.revokedAt) throw new AppError("NOT_FOUND");
        // One at a time for each machine, so its limit cannot be passed.
        await models.lockDeviceForIngestion(tx, { userId, deviceId });
        const known = await models.findLaunchByKey(tx, {
          ...{ userId, deviceId, idempotencyKey },
        });
        if (known) {
          if (known.requestDigest !== requestDigest)
            throw refuse("This key was used for another request");
          return { id: known.id, status: "repeated" as const };
        }
        if (this.attempts.attempt(connectionId ?? userId))
          throw new AppError("RATE_LIMITED");
        const wanted = await this.check(tx, by, input);
        if ((await models.countOpenLaunches(tx, deviceId)) >= MAX_OPEN_LAUNCHES)
          throw refuse("This machine is still busy with other requests");
        const row = await models.insertLaunch(tx, {
          ...{ ...wanted, userId, deviceId, idempotencyKey, requestDigest },
          connectionId,
          ttlSeconds: LAUNCH_TTL_SECONDS,
        });
        if (!row) throw refuse("This key was used for another request");
        await announce(
          tx,
          COMMAND_OUTBOX_CHANNEL,
          JSON.stringify({
            ...{ deviceId, commandId: row.id, kind: "launch" },
          } satisfies CommandNotice),
        );
        tell(launchChange(userId, row.id), {
          ...{ to: "device", deviceId },
          notice: { type: "launch", id: row.id },
        });
        return { id: row.id, status: "recorded" as const };
      },
    );
    return { status, launch: await this.get(by, id) };
  }

  /** Locks the connection first, so that a revocation cannot slip in between. */
  private async checkGrant(
    tx: DatabaseExecutor,
    connection: ConnectionPrincipal,
    { deviceId, request }: LaunchInput,
  ) {
    const grant = await models.lockActiveConnection(tx, connection);
    if (!grant) throw new AppError("UNAUTHENTICATED");
    const scope =
      request.type === "stop" ? "matka:agents:stop" : "matka:agents:start";
    if (!grant.scopes.includes(scope)) throw new AppError("FORBIDDEN");
    if (request.type === "resume_native") throw new AppError("FORBIDDEN");
    // It would also stop an agent, which is another scope.
    if (request.type === "resume" && request.replaces)
      throw new AppError("FORBIDDEN");
    if (request.type !== "start") return;
    const devices = await models.listStartableDevices(tx, connection);
    if (!devices.some(({ id }) => id === deviceId))
      throw new AppError("NOT_FOUND");
  }

  /** Against what the machine offers right now. It checks all of it again. */
  private async check(
    tx: DatabaseExecutor,
    reader: Reader,
    { deviceId, request }: LaunchInput,
  ): Promise<Wanted> {
    if (!this.signals.online.has(deviceId))
      throw refuse("This machine is not connected");
    const offer = this.offers.get(deviceId);
    if (!offer) throw refuse("This machine does not allow starting agents");
    if (request.type === "stop") {
      const target = await models.getLaunch(tx, reader, request.launchId);
      if (target?.launch.deviceId !== deviceId) throw new AppError("NOT_FOUND");
      const { launch } = target;
      // It may also wait for something on the machine, without a session.
      if (!offer.running.includes(launch.id))
        throw refuse("This agent does not run any more, or not because of you");
      return {
        ...{ kind: "stop", agent: launch.agent, project: launch.project },
        ...{ targetId: launch.id, sessionId: launch.sessionId },
        ...{ promptState: "none" },
        request: { type: "stop", launchId: launch.id },
      };
    }
    let resumed: { agent: LaunchRow["agent"]; agentSessionId: string } | null =
      null;
    if (request.type === "resume") {
      const row = await models.getOwnedSession(tx, reader, request.sessionId);
      if (row?.machine.id !== deviceId) throw new AppError("NOT_FOUND");
      resumed = row.session;
      if (request.replaces) {
        const open = await models.findLaunchOfSession(
          ...([tx, reader, request.sessionId, [request.replaces]] as const),
        );
        if (!open || !offer.running.includes(open))
          throw refuse(
            "This agent does not run any more, or not because of you",
          );
      }
    } else if (request.type === "resume_native") resumed = request;
    const agent = request.type === "resume" ? resumed?.agent : request.agent;
    const offered = offer.agents.find((one) => one.agent === agent);
    if (!agent || !offered) throw refuse("This machine does not have it");
    if (request.policy !== offer.policy)
      throw refuse("What this machine allows has changed. Look again");
    if (offered.state !== "ready" || offered.runtime !== request.runtime)
      throw refuse("This agent has changed on the machine. Look again");
    if (request.mode && !offered.modes.includes(request.mode))
      throw refuse("This agent does not have that mode");
    if (
      !request.prompt &&
      (resumed ? offered.needsPrompt.resume : offered.needsPrompt.start)
    )
      throw refuse("This agent needs a first message");
    const isReplaced = request.type === "resume" && request.replaces;
    if (!isReplaced && offer.running.length >= offer.limit)
      throw refuse("As many agents run there as the machine allows");
    const { policy, runtime, mode, model, effort, prompt } = request;
    const choices = {
      ...{ policy, agent, runtime },
      ...(mode ? { mode } : {}),
      ...(model ? { model } : {}),
      ...(effort ? { effort } : {}),
      ...(prompt ? { prompt } : {}),
    };
    const promptState = prompt ? "waiting" : "none";
    if (resumed)
      return {
        ...{ kind: "resume", agent, promptState },
        ...(request.type === "resume" ? { sessionId: request.sessionId } : {}),
        request: {
          ...{ type: "resume", agentSessionId: resumed.agentSessionId },
          ...(request.type === "resume" ? { runId: request.sessionId } : {}),
          ...(isReplaced ? { replaces: isReplaced } : {}),
          ...choices,
        },
      };
    if (request.type !== "start") throw new AppError("VALIDATION_ERROR");
    const { projectId } = request;
    const project = offer.projects.find(({ id }) => id === projectId);
    if (!project) throw refuse("This folder is not allowed any more");
    return {
      ...{ kind: "start", agent, promptState, project: project.name },
      request: { type: "start", projectId, ...choices },
    };
  }

  private toView({ launch, overdue, machine }: LaunchDetails): LaunchView {
    const state = stateOf(launch);
    return {
      ...{ id: launch.id, kind: launch.kind, agent: launch.agent },
      state: state === "requested" && overdue ? "expired" : state,
      reason: launchReasonSchema.nullable().catch(null).parse(launch.reason),
      byConnection: launch.connectionId !== null,
      machine: toMachine(machine),
      machineConnected: this.signals.online.has(machine.id),
      ...{ project: launch.project, sessionId: launch.sessionId },
      prompt: launchPromptStateSchema.parse(launch.promptState),
      createdAt: launch.createdAt.toISOString(),
      expiresAt: launch.expiresAt.toISOString(),
      finishedAt: launch.finishedAt?.toISOString() ?? null,
    };
  }

  /** Runs regularly. Expiry already counts before this records it. */
  expireDue(limit = 200): Promise<number> {
    return publish(this.db, this.signals, async (tx, tell) => {
      const rows = [
        ...(await models.expireLaunches(tx, limit)),
        ...(await models.abandonLaunches(tx, SILENCE, limit)),
      ];
      tell(...rows.map(({ userId, id }) => launchChange(userId, id)));
      return rows.length;
    });
  }
}

/** The same request has the same text, in whatever order it was written. */
const sorted = (request: LaunchInput["request"]) =>
  Object.entries(request)
    .filter(([, value]) => value !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : 1));
