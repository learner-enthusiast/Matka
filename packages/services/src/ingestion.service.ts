import { isDeepStrictEqual } from "node:util";
import { AppError } from "@matka/core";
import {
  models,
  type DatabaseExecutor,
  type EventRow,
  type MatkaDatabase,
  type SessionRow,
} from "@matka/db";
import {
  INGEST_VERSION,
  type AgentStatus,
  type EndRunRequest,
  type EndRunResponse,
  type IngestRequest,
  type IngestResponse,
  type RunEvent,
} from "@matka/protocol";
import { cancelWaiting } from "./intervention.service.ts";
import type { DevicePrincipal } from "./principal.ts";
import type { Signals } from "./utils/signals.ts";

/** The database knows fewer states. The event keeps the original one. */
const projected: Record<AgentStatus, SessionRow["status"]> = {
  unknown: "idle",
  idle: "idle",
  working: "working",
  waiting_for_input: "waiting_for_input",
  interrupted: "idle",
  failed: "idle",
  ended: "ended",
};

type Closed = readonly { id: string }[];
type Refusal = Exclude<IngestResponse, { status: "committed" }>;
/** Rolls the transaction back and becomes the answer. Never leaves here. */
class Refused extends Error {
  readonly answer: Refusal;
  constructor(answer: Refusal) {
    super(answer.status);
    this.answer = answer;
  }
}
const conflict = (reason: Extract<Refusal, { status: "conflict" }>["reason"]) =>
  new Refused({ status: "conflict", reason });

/** `source` names the hook in a stored event, so a start's own needs a new key. */
const storedDetails = (event: RunEvent["event"]) => {
  if (event.type !== "session.started") return event;
  const { source, ...rest } = event;
  return { ...rest, startSource: source };
};
const toRow = (runId: string, item: RunEvent) => {
  const { type, ...details } = storedDetails(item.event);
  const { status, hook } = item;
  return {
    id: item.id,
    sessionId: runId,
    seq: BigInt(item.seq),
    type,
    schemaVersion: INGEST_VERSION,
    payload: {
      kind: type,
      data: { ...details, status, source: hook ?? "matka" },
    },
    occurredAt: new Date(item.occurredAt),
  };
};
type NewRow = ReturnType<typeof toRow>;

/** The same event, whatever the order of keys in the stored JSON. */
const isSame = (stored: EventRow | undefined, sent: NewRow) => {
  if (!stored) return false;
  // Everything the machine decided. Only the server knows `receivedAt`.
  return isDeepStrictEqual(
    { ...stored, receivedAt: undefined },
    { ...sent, receivedAt: undefined },
  );
};

/** Stores what paired machines share. See docs/event-ingestion.md. */
export class IngestionService {
  private readonly db: MatkaDatabase;
  private readonly signals: Signals | undefined;
  constructor(db: MatkaDatabase, signals?: Signals) {
    this.db = db;
    this.signals = signals;
  }
  private notify(principal: DevicePrincipal, runId: string, closed: Closed) {
    const { userId, deviceId } = principal;
    this.signals?.users.emit(userId, { type: "session", sessionId: runId });
    for (const { id } of closed)
      this.signals?.devices.emit(deviceId, { type: "intervention", id });
  }

  /** `committed` is returned only after PostgreSQL has committed. */
  async ingest(
    principal: DevicePrincipal,
    request: IngestRequest,
  ): Promise<IngestResponse> {
    try {
      const { answer, closed } = await this.db.transaction(async (tx) => {
        await this.lockAccess(tx, principal);
        const answer = await this.store(tx, principal.deviceId, request);
        // Nobody can answer a session that has ended.
        const ended = request.events.at(-1)?.status === "ended";
        const closed = ended
          ? await cancelWaiting(
              tx,
              { runId: request.run.id },
              "session_ended",
              "device",
            )
          : [];
        if (ended) await models.cancelMessages(tx, { runId: request.run.id });
        return { answer, closed };
      });
      if (answer.status === "committed" && answer.accepted > 0)
        this.notify(principal, request.run.id, closed);
      return answer;
    } catch (error) {
      if (error instanceof Refused) return error.answer;
      throw error;
    }
  }

  /** Adds no event, so a machine may discard what it did not send. */
  async endRun(
    principal: DevicePrincipal,
    { runId, endedAt, reason }: EndRunRequest,
  ): Promise<EndRunResponse> {
    const { status, closed } = await this.db.transaction(async (tx) => {
      await this.lockAccess(tx, principal);
      const run = { deviceId: principal.deviceId, runId };
      const end = { endedAt: new Date(endedAt), reason };
      const found = await models.endRunTracking(tx, run, end);
      if (!found) return { status: "unknown" as const, closed: [] };
      const why = reason === "session_ended" ? reason : "sharing_ended";
      const closed = await cancelWaiting(tx, { runId }, why, "device");
      await models.cancelMessages(tx, { runId });
      return { status: "ended" as const, closed };
    });
    if (status === "ended") this.notify(principal, runId, closed);
    return { status };
  }

  /**
   * Locks the device, then checks the credential again. A revocation either
   * finished first and is seen here, or waits until this commit.
   */
  private async lockAccess(tx: DatabaseExecutor, principal: DevicePrincipal) {
    await models.lockDeviceForIngestion(tx, principal);
    if (!(await models.isCredentialActive(tx, principal)))
      throw new AppError("UNAUTHENTICATED");
    await models.markDeviceSeen(tx, principal);
  }

  private async store(
    tx: DatabaseExecutor,
    deviceId: string,
    request: IngestRequest,
  ): Promise<IngestResponse> {
    const { run, events } = request;
    const rows = events.map((event) => toRow(run.id, event));
    const target = { deviceId, runId: run.id };
    const stored = await models.lockRun(tx, target);
    if (
      stored &&
      (stored.agent !== run.agent ||
        stored.agentSessionId !== run.agentSessionId ||
        stored.startedAt.getTime() !== Date.parse(run.startedAt))
    )
      throw conflict("run_mismatch");

    const last = stored ? await models.lastEventSeq(tx, run.id) : 0n;
    const repeated = rows.filter(({ seq }) => seq <= last);
    const fresh = rows.filter(({ seq }) => seq > last);
    const [from, to] = [repeated.at(0)?.seq, repeated.at(-1)?.seq];
    if (from !== undefined && to !== undefined) {
      const known = await models.listEventRange(tx, run.id, { from, to });
      if (!repeated.every((row, index) => isSame(known[index], row)))
        throw conflict("event_mismatch");
    }
    const [first] = fresh;
    if (first) {
      if (first.seq !== last + 1n)
        throw new Refused({ status: "gap", expectedSeq: String(last + 1n) });
      await this.append(tx, deviceId, request, fresh, stored);
    }
    return {
      status: "committed",
      committedSeq: String(rows.at(-1)?.seq),
      accepted: fresh.length,
      duplicates: repeated.length,
    };
  }

  /** Stores new events and the session state that follows from them. */
  private async append(
    tx: DatabaseExecutor,
    deviceId: string,
    { run, events }: IngestRequest,
    fresh: readonly NewRow[],
    stored: SessionRow | undefined,
  ) {
    const added = events.slice(-fresh.length);
    const ending = added.findIndex(({ status }) => status === "ended");
    // Nothing may follow the end, whether it was stored earlier or comes here.
    if (
      stored?.trackingEndedAt ||
      stored?.status === "ended" ||
      (ending !== -1 && ending < added.length - 1)
    )
      throw conflict("run_closed");
    const status = projected[added.at(-1)?.status ?? "unknown"];
    const lastEventAt = new Date(
      Math.max(...fresh.map(({ occurredAt }) => occurredAt.getTime())),
    );
    if (
      !stored &&
      !(await models.insertRun(tx, {
        ...{ id: run.id, deviceId, status, lastEventAt },
        agent: run.agent,
        agentSessionId: run.agentSessionId,
        startedAt: new Date(run.startedAt),
      }))
    )
      throw conflict("run_mismatch");
    if (!(await models.insertEvents(tx, fresh)))
      throw conflict("event_mismatch");
    await models.projectRun(
      tx,
      { deviceId, runId: run.id },
      {
        ...{ status, lastEventAt },
        endedAt: status === "ended" ? fresh.at(-1)?.occurredAt : undefined,
      },
    );
  }
}
