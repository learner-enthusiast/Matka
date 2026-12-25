import { AppError } from "@matka/core";
import {
  models,
  type EventRow,
  type MatkaDatabase,
  type SessionSummaryRow,
} from "@matka/db";
import {
  runEventBodySchema,
  sessionListInputSchema,
  STALE_MS,
  timelineEventSchema,
  type SessionListInput,
  type SessionSummary,
  type TimelineEvent,
} from "@matka/protocol";
import { z } from "zod";
import {
  decodePosition,
  decodeSequence,
  encodePosition,
  encodeSequence,
  paginate,
} from "./utils/cursor.ts";

/** How ingestion stores an event. See ingestion.service.ts. */
const payloadSchema = z.object({
  data: z.looseObject({
    ...{ status: z.unknown(), source: z.unknown() },
    startSource: z.unknown().optional(),
  }),
});
function toBody(type: string, payload: unknown) {
  const { data } = payloadSchema.parse(payload);
  const { status, source, startSource, ...details } = data;
  const event = {
    ...{ type, ...details },
    ...(startSource === undefined ? {} : { source: startSource }),
  };
  // One event that cannot be read must not hide all the others.
  return {
    ...{ status, source },
    event: runEventBodySchema.safeParse(event).data ?? null,
  };
}

export const toMachine = (row: {
  id: string;
  name: string;
  revokedAt: Date | null;
}) => ({ id: row.id, name: row.name, revoked: row.revokedAt !== null });

function toSummary(row: SessionSummaryRow): SessionSummary {
  const { session, lastEvent } = row;
  const active = !session.trackingEndedAt && !session.endedAt;
  return {
    id: session.id,
    agent: session.agent,
    agentSessionId: session.agentSessionId,
    machine: toMachine(row.machine),
    status: session.status,
    tracking: active ? "active" : "ended",
    stale: active && Date.now() - session.lastEventAt.getTime() > STALE_MS,
    startedAt: session.startedAt.toISOString(),
    lastEventAt: session.lastEventAt.toISOString(),
    endedAt: session.endedAt?.toISOString() ?? null,
    endReason: session.endReason,
    waiting: row.waiting,
    lastEvent: lastEvent
      ? toBody(lastEvent.type, lastEvent.payload).event
      : null,
  };
}

const toTimeline = (row: EventRow): TimelineEvent =>
  timelineEventSchema.parse({
    ...toBody(row.type, row.payload),
    id: row.id,
    seq: String(row.seq),
    occurredAt: row.occurredAt.toISOString(),
    receivedAt: row.receivedAt.toISOString(),
  });

/** Reads what a person's own machines shared. */
export class SessionService {
  private readonly db: MatkaDatabase;
  constructor(db: MatkaDatabase) {
    this.db = db;
  }

  async list(userId: string, input: SessionListInput) {
    const { cursor, limit, tracking, ...filter } =
      sessionListInputSchema.parse(input);
    const rows = await models.listOwnedSessions(
      this.db,
      userId,
      { ...filter, trackingOnly: tracking === "active" },
      { after: decodePosition(cursor), limit: limit + 1 },
    );
    return paginate(rows, limit, toSummary, ({ position, session }) =>
      encodePosition({ at: position, id: session.id }),
    );
  }

  /** The same failure for unknown sessions and other people's. */
  async get(userId: string, sessionId: string): Promise<SessionSummary> {
    const row = await models.getOwnedSession(this.db, userId, sessionId);
    if (!row) throw new AppError("NOT_FOUND");
    return toSummary(row);
  }

  async events(
    userId: string,
    input: { sessionId: string; cursor?: string | undefined; limit: number },
  ) {
    const { sessionId, cursor, limit } = input;
    const before = decodeSequence(cursor);
    if (!(await models.getOwnedSession(this.db, userId, sessionId)))
      throw new AppError("NOT_FOUND");
    const rows = await models.listOwnedEvents(this.db, userId, sessionId, {
      before,
      limit: limit + 1,
    });
    return paginate(rows, limit, toTimeline, ({ seq }) => encodeSequence(seq));
  }
}
