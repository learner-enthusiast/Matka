import { isDeepStrictEqual } from "node:util";
import { withoutSubagentDetails } from "@matka/core/tracking";
import {
  models,
  type DatabaseExecutor,
  type EventRow,
  type MatkaDatabase,
  type SessionRow,
} from "@matka/db";
import {
  INGEST_VERSION,
  MAX_KNOWN_RUNS,
  trackingEndReasonSchema,
  type AgentStatus,
  type Change,
  type ContinueRunRequest,
  type ContinueRunResponse,
  type EndRunRequest,
  type EndRunResponse,
  type IngestRequest,
  type IngestResponse,
  type RunEvent,
} from "@matka/protocol";
import { lockAccess } from "./utils/device-access.ts";
import { cancelWaiting } from "./intervention.service.ts";
import type { DevicePrincipal } from "./principal.ts";
import { publish, sessionChange, Signals } from "./utils/signals.ts";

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
  const matches = (row: NewRow) =>
    isDeepStrictEqual(
      { ...stored, receivedAt: undefined },
      { ...row, receivedAt: undefined },
    );
  if (matches(sent)) return true;
  // It was first sent to a version of this server that knew less.
  const { payload } = sent;
  const data = withoutSubagentDetails(payload.data);
  return matches({ ...sent, payload: { ...payload, data } });
};

const runChanges = (
  { userId, deviceId }: DevicePrincipal,
  runId: string,
  closed: Closed,
): Change[] => [
  sessionChange(userId, runId),
  ...closed.map(({ id }): Change => ({
    ...{ to: "device", deviceId, notice: { type: "intervention", id } },
  })),
];

/** Stores what paired machines share. See docs/event-ingestion.md. */
export class IngestionService {
  private readonly db: MatkaDatabase;
  private readonly signals: Signals;
  constructor(db: MatkaDatabase, signals = new Signals()) {
    this.db = db;
    this.signals = signals;
  }

  /** `committed` is returned only after PostgreSQL has committed. */
  async ingest(
    principal: DevicePrincipal,
    request: IngestRequest,
  ): Promise<IngestResponse> {
    try {
      return await publish(this.db, this.signals, async (tx, tell) => {
        await lockAccess(tx, principal);
        const { answer, fresh } = await this.store(
          ...([tx, principal.deviceId, request] as const),
        );
        // Nobody can answer a session that has ended, and a process that
        // went on with it knows nothing of what the one before had asked. An
        // end that is only repeated must not touch what came after it.
        const moved = fresh.some(
          ({ type }) => type === "session.ended" || type === "tracking.resumed",
        );
        const closed = moved
          ? await cancelWaiting(
              tx,
              { runId: request.run.id },
              "session_ended",
              "device",
            )
          : [];
        if (moved) await models.cancelMessages(tx, { runId: request.run.id });
        // Whoever allowed messages allowed them until that end, no longer.
        if (fresh.some(({ type }) => type === "tracking.resumed"))
          await models.setMessageConsent(
            tx,
            { userId: principal.userId, sessionId: request.run.id },
            false,
          );
        if (fresh.length)
          tell(...runChanges(principal, request.run.id, closed));
        return answer;
      });
    } catch (error) {
      if (error instanceof Refused) return error.answer;
      throw error;
    }
  }

  /** Adds no event, so a machine may discard what it did not send. */
  endRun(
    principal: DevicePrincipal,
    { runId, endedAt, reason }: EndRunRequest,
  ): Promise<EndRunResponse> {
    return publish(this.db, this.signals, async (tx, tell) => {
      await lockAccess(tx, principal);
      const run = { deviceId: principal.deviceId, runId };
      const end = { endedAt: new Date(endedAt), reason };
      // From before the run went on, so it only took very long to get here.
      const resumedAt = await models.lastResumption(tx, runId);
      if (
        resumedAt &&
        resumedAt > end.endedAt &&
        (await models.hasRun(tx, run))
      )
        return { status: "ended" };
      const found = await models.endRunTracking(tx, run, end);
      if (!found) return { status: "unknown" };
      const why = reason === "session_ended" ? reason : "sharing_ended";
      const closed = await cancelWaiting(tx, { runId }, why, "device");
      await models.cancelMessages(tx, { runId });
      tell(...runChanges(principal, runId, closed));
      return { status: "ended" };
    });
  }

  /**
   * The one run of a conversation, for its machine to go on with. It is closed
   * first, so nothing that is still under way for it can be stored any more.
   */
  continueRun(
    principal: DevicePrincipal,
    { agent, agentSessionId, runId }: ContinueRunRequest,
  ): Promise<ContinueRunResponse> {
    return publish(this.db, this.signals, async (tx, tell) => {
      await lockAccess(tx, principal);
      const { deviceId } = principal;
      const all = await models.listConversationRuns(
        tx,
        { deviceId, agent, agentSessionId },
        MAX_KNOWN_RUNS,
      );
      const [row, ...others] = runId
        ? all.filter(({ id }) => id === runId)
        : all;
      if (!row) return { status: "none" };
      if (others.length)
        return {
          status: "several",
          runs: [row, ...others].map(({ id, startedAt, lastEventAt }) => ({
            runId: id,
            startedAt: startedAt.toISOString(),
            lastEventAt: lastEventAt.toISOString(),
          })),
        };
      const reason = row.status === "ended" ? "session_ended" : "resumed";
      const run = { deviceId, runId: row.id };
      if (!row.trackingEndedAt) {
        const end = { endedAt: row.lastEventAt, reason };
        await models.endRunTracking(tx, run, end);
        const closed = await cancelWaiting(
          ...([tx, { runId: row.id }, "session_ended", "device"] as const),
        );
        await models.cancelMessages(tx, { runId: row.id });
        tell(...runChanges(principal, row.id, closed));
      }
      return {
        status: "found",
        runId: row.id,
        startedAt: row.startedAt.toISOString(),
        lastSeq: String(await models.lastEventSeq(tx, row.id)),
        lastEventAt: row.lastEventAt.toISOString(),
        endReason:
          trackingEndReasonSchema.safeParse(row.endReason).data ?? reason,
      };
    });
  }

  private async store(
    tx: DatabaseExecutor,
    deviceId: string,
    request: IngestRequest,
  ): Promise<{ answer: IngestResponse; fresh: readonly NewRow[] }> {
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
      fresh,
      answer: {
        status: "committed",
        committedSeq: String(rows.at(-1)?.seq),
        accepted: fresh.length,
        duplicates: repeated.length,
      },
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
    // Only the same conversation going on may follow the end, whether that
    // was stored earlier or comes here.
    let closed =
      stored !== undefined &&
      (stored.trackingEndedAt !== null || stored.status === "ended");
    for (const { status, event } of added) {
      if (closed && event.type !== "tracking.resumed")
        throw conflict("run_closed");
      closed = status === "ended";
    }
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
        reopened: added.some(({ event }) => event.type === "tracking.resumed"),
        endedAt: status === "ended" ? fresh.at(-1)?.occurredAt : undefined,
      },
    );
  }
}
