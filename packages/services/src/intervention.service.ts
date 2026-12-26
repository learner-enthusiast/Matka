import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { AppError } from "@matka/core";
import {
  models,
  type AuditDetails,
  type DatabaseExecutor,
  type InterventionDetails,
  type InterventionRow,
  type MatkaDatabase,
  type Reader,
} from "@matka/db";
import {
  cancelReasonSchema,
  fits,
  INTERVENTION_VERSION,
  interventionDecisionSchema,
  interventionRequestSchema,
  MAX_OPEN_INTERVENTIONS,
  remoteSupport,
  type AuditEntry,
  type CancelReason,
  type DecideInput,
  type DecideOutput,
  type InterventionState,
  type InterventionView,
  type McpScope,
  type RegisterRequest,
  type RegisterResponse,
  type ReportRequest,
  type ReportResponse,
  type ServerFrame,
} from "@matka/protocol";
import { z } from "zod";
import type { ConnectionPrincipal, DevicePrincipal } from "./principal.ts";
import { toMachine } from "./session.service.ts";
import { decodePosition, encodePosition, paginate } from "./utils/cursor.ts";
import type { Signals } from "./utils/signals.ts";

const metadataSchema = z.looseObject({
  reason: cancelReasonSchema.optional().catch(undefined),
});
const reasonOf = (metadata: unknown): CancelReason | null =>
  metadataSchema.safeParse(metadata).data?.reason ?? null;

/** The stored forms. `context` and `metadata` hold the validated original. */
const toStoredRequest = (request: RegisterRequest["request"]) => ({
  operation:
    request.kind === "permission" ? `use_${request.category}` : request.kind,
  ...(request.kind === "permission" ? { options: request.allowed } : {}),
  context: request,
});
const requestOf = (row: InterventionRow) =>
  interventionRequestSchema.parse(row.request.context);
const decisionOf = (row: Pick<InterventionRow, "answer">) =>
  row.answer
    ? interventionDecisionSchema.parse(row.answer.metadata?.["decision"])
    : null;

function stateOf(row: InterventionDetails): InterventionState {
  const { input, overdue, fate, trackingEndedAt } = row;
  if (input.status === "waiting") return overdue ? "expired" : "waiting";
  if (input.status !== "answered") return input.status;
  if (input.handedOffAt) return "handed_off";
  if (fate?.action === "delivery_uncertain") return "uncertain";
  if (fate?.action === "rejected") return "not_delivered";
  // The machine will never ask for it again.
  if (trackingEndedAt) return input.receivedAt ? "uncertain" : "not_delivered";
  if (input.receivedAt) return "received";
  return input.deliveryAttempts ? "sent" : "submitted";
}

function toView(row: InterventionDetails): InterventionView {
  const { input } = row;
  const state = stateOf(row);
  return {
    id: input.id,
    sessionId: input.sessionId,
    agent: row.agent,
    agentSessionId: row.agentSessionId,
    machine: toMachine(row.machine),
    request: requestOf(input),
    state,
    reason:
      state === "cancelled" || state === "not_delivered"
        ? reasonOf(row.fate?.metadata)
        : null,
    decision: decisionOf(input),
    createdAt: input.createdAt.toISOString(),
    expiresAt: input.expiresAt.toISOString(),
    answeredAt: input.answeredAt?.toISOString() ?? null,
    now: row.now,
  };
}

function toAuditEntry(row: AuditDetails): AuditEntry {
  const { audit } = row;
  const decision = audit.action === "answered" ? decisionOf(row) : null;
  return {
    id: audit.id,
    at: audit.createdAt.toISOString(),
    action: audit.action,
    actor: audit.actorType,
    interventionId: audit.pendingInputId,
    sessionId: row.sessionId,
    kind: row.kind,
    agent: row.agent,
    machine: toMachine(row.machine),
    outcome: decision?.kind === "permission" ? decision.action : null,
    reason: reasonOf(audit.metadata),
  };
}

/** The permission a connection needs for this very answer. */
export const scopeOf = (decision: DecideInput["decision"]): McpScope =>
  decision.kind !== "permission"
    ? "matka:inputs:reply"
    : decision.action === "approve"
      ? "matka:inputs:approve"
      : "matka:inputs:deny";

/**
 * Something in the text was hidden, so an agent would approve what it did not
 * see. A person can look at the machine.
 */
const needsPerson = (
  request: RegisterRequest["request"],
  decision: DecideInput["decision"],
) =>
  request.kind === "permission" &&
  request.hidden === true &&
  decision.kind === "permission" &&
  decision.action === "approve";

type Target = { userId: string; deviceId: string; runId: string; id: string };

/**
 * Questions that agents ask and people answer from the dashboard. An answer is
 * committed before any machine hears of it, and only the first one counts.
 * Locks are taken in the order device, session, question.
 */
export class InterventionService {
  private readonly db: MatkaDatabase;
  private readonly signals: Signals;
  constructor(db: MatkaDatabase, signals: Signals) {
    this.db = db;
    this.signals = signals;
  }

  private notify({ userId, deviceId, runId, id }: Target) {
    this.signals.users.emit(userId, {
      type: "intervention",
      sessionId: runId,
      id,
    });
    this.signals.devices.emit(deviceId, { type: "intervention", id });
  }

  /** Locks the device and checks again that its credential still works. */
  private async lockAccess(tx: DatabaseExecutor, principal: DevicePrincipal) {
    await models.lockDeviceForIngestion(tx, principal);
    if (!(await models.isCredentialActive(tx, principal)))
      throw new AppError("UNAUTHENTICATED");
    await models.markDeviceSeen(tx, principal);
  }

  // For machines

  /** Turning it off also cancels every question that still waits. */
  async setRemote(principal: DevicePrincipal, enabled: boolean): Promise<void> {
    const { deviceId, userId } = principal;
    const cancelled = await this.db.transaction(async (tx) => {
      await this.lockAccess(tx, principal);
      await models.setRemoteAnswers(tx, deviceId, enabled);
      return enabled
        ? []
        : cancelWaiting(tx, { deviceId }, "remote_off", "device");
    });
    for (const { id, sessionId: runId } of cancelled)
      this.notify({ userId, deviceId, runId, id });
  }

  async register(
    principal: DevicePrincipal,
    input: RegisterRequest,
  ): Promise<RegisterResponse> {
    const { deviceId, userId } = principal;
    const { id, runId, request, ttlSeconds } = input;
    const refuse = (
      reason: Extract<RegisterResponse, { status: "refused" }>["reason"],
    ) => ({ status: "refused", reason }) as const;
    const result = await this.db.transaction(async (tx) => {
      await this.lockAccess(tx, principal);
      if (!(await models.acceptsRemoteAnswers(tx, deviceId)))
        return refuse("disabled");
      const run = await models.lockRun(tx, { deviceId, runId });
      if (!run) return refuse("unknown_run");
      if (run.trackingEndedAt || run.status === "ended")
        return refuse("run_closed");
      if (!remoteSupport[run.agent][request.kind]) return refuse("conflict");
      const known = await models.lockIntervention(tx, { id, runId });
      if (known)
        return isDeepStrictEqual(requestOf(known), request)
          ? {
              status: "registered" as const,
              expiresAt: known.expiresAt.toISOString(),
            }
          : refuse("conflict");
      const open = await models.countOpenInterventions(tx, deviceId);
      if (open >= MAX_OPEN_INTERVENTIONS) return refuse("limit");
      const row = await models.insertIntervention(tx, {
        ...{ id, sessionId: runId, type: request.kind, ttlSeconds },
        request: toStoredRequest(request),
      });
      // Another run or another machine has this ID.
      if (!row) return refuse("conflict");
      await models.insertAudit(tx, [
        { pendingInputId: id, actorType: "device", action: "requested" },
      ]);
      return {
        status: "registered" as const,
        expiresAt: row.expiresAt.toISOString(),
      };
    });
    if (result.status === "registered")
      this.notify({ userId, deviceId, runId, id });
    return result;
  }

  /** Repeating a report changes nothing. */
  async report(
    principal: DevicePrincipal,
    report: ReportRequest,
  ): Promise<ReportResponse> {
    const { deviceId, userId } = principal;
    const { id, outcome } = report;
    const runId = await this.db.transaction(async (tx) => {
      await this.lockAccess(tx, principal);
      const found = await models.findOwnedIntervention(tx, { id, deviceId });
      if (!found) return undefined;
      await models.lockRun(tx, found);
      const row = await models.lockIntervention(tx, {
        id,
        runId: found.runId,
      });
      if (!row) return undefined;
      const audit = (
        action: "received" | "handed_off" | "rejected" | "delivery_uncertain",
      ) =>
        models.insertAudit(tx, [
          {
            ...{ pendingInputId: id, actorType: "device", action },
            metadata: outcome === "closed" ? { reason: report.reason } : {},
          },
        ]);
      if (outcome === "closed") {
        if (row.status === "waiting")
          await cancelWaiting(tx, { id }, report.reason, "device");
        else if (row.status === "answered" && !row.handedOffAt)
          if (!(await models.hasFate(tx, id))) await audit("rejected");
        return found.runId;
      }
      // Nothing can be delivered that nobody answered.
      if (row.status !== "answered") return found.runId;
      if (outcome === "uncertain") {
        if (!row.handedOffAt && !(await models.hasFate(tx, id)))
          await audit("delivery_uncertain");
        return found.runId;
      }
      const isNew =
        outcome === "handed_off" ? !row.handedOffAt : !row.receivedAt;
      if (isNew) {
        await models.recordProgress(tx, id, outcome);
        await audit(outcome);
      }
      return found.runId;
    });
    if (!runId) return { status: "unknown" };
    // The machine itself needs no notice of what it reported.
    this.signals.users.emit(userId, {
      type: "intervention",
      sessionId: runId,
      id,
    });
    return { status: "recorded" };
  }

  /**
   * What to tell the machine about one question now, if anything. Counts as a
   * delivery attempt when it is an answer. Checks access again each time.
   */
  async deliver(
    principal: DevicePrincipal,
    id: string,
  ): Promise<ServerFrame | undefined> {
    const { deviceId, userId } = principal;
    const v = INTERVENTION_VERSION;
    const { frame, runId } = await this.db.transaction(
      async (tx): Promise<{ frame?: ServerFrame; runId?: string }> => {
        await this.lockAccess(tx, principal);
        const closed = (status: "expired" | "cancelled" | "unknown") => ({
          frame: { v, type: "closed", id, status } as const,
        });
        const row = await models.lockDelivery(tx, { deviceId, id });
        if (!row) return closed("unknown");
        const { input, tracking, overdue } = row;
        if (input.status === "waiting") return overdue ? closed("expired") : {};
        if (input.status !== "answered") return closed(input.status);
        const decision = decisionOf(input);
        const accepts = await models.acceptsRemoteAnswers(tx, deviceId);
        if (!decision || !tracking || !accepts) return closed("cancelled");
        // Its fate is known, so it must not be given to the agent again.
        if (input.handedOffAt || (await models.hasFate(tx, id))) return {};
        const deliveryId = randomUUID();
        await models.recordAttempt(tx, id);
        await models.insertAudit(tx, [
          {
            ...{ pendingInputId: id, actorType: "system" },
            action: "delivery_attempted",
            metadata: { deliveryId },
          },
        ]);
        return {
          runId: input.sessionId,
          frame: {
            ...{ v, type: "decision", id, deliveryId, decision },
            runId: input.sessionId,
          },
        };
      },
    );
    if (runId)
      this.signals.users.emit(userId, {
        type: "intervention",
        sessionId: runId,
        id,
      });
    return frame;
  }

  // For people

  async list(
    reader: Reader,
    input: {
      cursor?: string | undefined;
      limit: number;
      scope: "open" | "all";
      sessionId?: string | undefined;
    },
  ) {
    const { cursor, limit, scope, sessionId } = input;
    const rows = await models.listInterventions(
      this.db,
      reader,
      { open: scope === "open", sessionId },
      { after: decodePosition(cursor), limit: limit + 1 },
    );
    const page = paginate(rows, limit, toView, (row) =>
      encodePosition({ at: row.position, id: row.input.id }),
    );
    return { ...page, items: await this.markEscalated(reader, page.items) };
  }

  /** The same failure for unknown questions and other people's. */
  async get(reader: Reader, id: string): Promise<InterventionView> {
    const row = await models.getIntervention(this.db, reader, id);
    if (!row) throw new AppError("NOT_FOUND");
    const [view] = await this.markEscalated(reader, [toView(row)]);
    return view ?? toView(row);
  }

  private async markEscalated(reader: Reader, views: InterventionView[]) {
    const userId = typeof reader === "string" ? reader : reader.userId;
    const waiting = views.filter(({ state }) => state === "waiting");
    const escalated = new Set(
      await models.escalatedAmong(
        this.db,
        userId,
        waiting.map(({ id }) => id),
      ),
    );
    return views.map((view) =>
      escalated.has(view.id) ? { ...view, escalated: true as const } : view,
    );
  }

  async audit(
    userId: string,
    { cursor, limit }: { cursor?: string | undefined; limit: number },
  ) {
    const rows = await models.listAudit(this.db, userId, {
      after: decodePosition(cursor),
      limit: limit + 1,
    });
    return paginate(rows, limit, toAuditEntry, (row) =>
      encodePosition({ at: row.position, id: row.audit.id }),
    );
  }

  /** From a person, or from an agent that the person allowed to answer. */
  async decide(
    by: string | ConnectionPrincipal,
    input: DecideInput,
  ): Promise<DecideOutput> {
    const { id, sessionId, decision } = input;
    const { status, target } = await this.db.transaction((tx) =>
      this.store(tx, by, { id, sessionId, decision }),
    );
    if (status !== "repeated" && status !== "already_answered")
      this.notify(target);
    return { status, intervention: await this.get(by, id) };
  }

  /**
   * Asks the person to decide. Repeating it changes nothing, and the request
   * stays open for whoever answers first.
   */
  async escalate(
    by: ConnectionPrincipal,
    { id, sessionId }: { id: string; sessionId: string },
  ): Promise<{ status: "recorded" | "repeated"; view: InterventionView }> {
    const { target, isNew } = await this.db.transaction(async (tx) => {
      if (!(await models.lockActiveConnection(tx, by)))
        throw new AppError("UNAUTHENTICATED");
      const found = await models.findOwnedIntervention(tx, { id, reader: by });
      if (found?.runId !== sessionId) throw new AppError("NOT_FOUND");
      // The record refers to the run, and answers lock the run first too.
      if (!(await models.lockRun(tx, found))) throw new AppError("NOT_FOUND");
      const row = await models.lockIntervention(tx, {
        id,
        runId: found.runId,
      });
      if (row?.status !== "waiting" || row.overdue)
        throw new AppError("CONFLICT", {
          publicMessage: "This request is no longer open",
        });
      const isNew = await models.insertMcpAudit(tx, {
        ...{ connectionId: by.connectionId, userId: by.userId },
        ...{ action: "escalate", outcome: "recorded" },
        ...{ sessionId, pendingInputId: id, requestId: by.requestId },
      });
      return { target: { ...found, userId: by.userId, id }, isNew };
    });
    if (isNew)
      // Nothing changed for the machine.
      this.signals.users.emit(target.userId, {
        type: "intervention",
        sessionId,
        id,
      });
    return {
      status: isNew ? "recorded" : "repeated",
      view: await this.get(by, id),
    };
  }

  private async store(
    tx: DatabaseExecutor,
    by: string | ConnectionPrincipal,
    { id, sessionId, decision }: DecideInput,
  ): Promise<{ status: DecideOutput["status"]; target: Target }> {
    const [connection, userId] =
      typeof by === "string" ? [undefined, by] : [by, by.userId];
    // Before everything else, so that a revocation cannot slip in between.
    const grant =
      connection && (await models.lockActiveConnection(tx, connection));
    if (connection && !grant) throw new AppError("UNAUTHENTICATED");
    if (grant && !grant.scopes.includes(scopeOf(decision)))
      throw new AppError("FORBIDDEN");
    const found = await models.findOwnedIntervention(tx, { id, reader: by });
    if (found?.runId !== sessionId) throw new AppError("NOT_FOUND");
    const { deviceId, runId } = found;
    const target = { userId, deviceId, runId, id };
    await models.lockDeviceForIngestion(tx, { userId, deviceId });
    const run = await models.lockRun(tx, found);
    const row = await models.lockIntervention(tx, { id, runId });
    if (!run || !row) throw new AppError("NOT_FOUND");
    if (row.status === "answered")
      return {
        status: isDeepStrictEqual(decisionOf(row), decision)
          ? "repeated"
          : "already_answered",
        target,
      };
    if (row.status !== "waiting") return { status: row.status, target };
    const request = requestOf(row);
    if (!fits(request, decision)) throw new AppError("VALIDATION_ERROR");
    if (connection && needsPerson(request, decision))
      throw new AppError("FORBIDDEN", {
        publicMessage: "A person must decide this. Escalate it instead",
      });
    if (
      run.trackingEndedAt ||
      run.status === "ended" ||
      !(await models.acceptsRemoteAnswers(tx, deviceId))
    )
      return { status: "unavailable", target };
    const answer = {
      decision: decision.kind === "permission" ? decision.action : "answered",
      metadata: {
        decision,
        ...(connection ? { connectionId: connection.connectionId } : {}),
      },
    };
    const responder = connection
      ? ({ userId, responderType: "supervisor", via: "supervisor" } as const)
      : ({ userId, responderType: "human", via: "web" } as const);
    if (
      row.overdue ||
      !(await models.recordAnswer(tx, id, answer, responder))
    ) {
      await models.markExpired(tx, id);
      await models.insertAudit(tx, [
        { pendingInputId: id, actorType: "system", action: "expired" },
      ]);
      return { status: "expired", target };
    }
    await models.insertAudit(tx, [
      {
        ...{ pendingInputId: id, actorUserId: userId },
        actorType: responder.responderType,
        action: "answered",
        metadata: connection
          ? { via: "mcp", connectionId: connection.connectionId }
          : { via: "web" },
      },
    ]);
    return { status: "recorded", target };
  }

  /** Runs regularly. Expiry already counts before this records it. */
  async expireDue(limit = 200): Promise<number> {
    const targets = await this.db.transaction(async (tx) => {
      const rows = await models.expireOverdue(tx, limit);
      if (!rows.length) return [];
      await models.insertAudit(
        tx,
        rows.map(({ id }) => ({
          pendingInputId: id,
          actorType: "system" as const,
          action: "expired" as const,
        })),
      );
      const owners = new Map(
        (
          await models.ownersOfRuns(
            tx,
            rows.map(({ sessionId }) => sessionId),
          )
        ).map((owner) => [owner.runId, owner]),
      );
      return rows.flatMap(({ id, sessionId }) => {
        const owner = owners.get(sessionId);
        return owner ? [{ ...owner, id }] : [];
      });
    });
    for (const target of targets) this.notify(target);
    return targets.length;
  }
}

/** Cancels open questions and records why, in the caller's transaction. */
export async function cancelWaiting(
  tx: DatabaseExecutor,
  target: Parameters<typeof models.cancelWaiting>[1],
  reason: CancelReason,
  actorType: "device" | "system",
) {
  const rows = await models.cancelWaiting(tx, target);
  await models.insertAudit(
    tx,
    rows.map(({ id }) => ({
      pendingInputId: id,
      actorType,
      action: "cancelled" as const,
      metadata: { reason },
    })),
  );
  return rows;
}
