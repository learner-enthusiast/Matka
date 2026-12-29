import { AppError } from "@matka/core";
import { subagentsOf } from "@matka/core/tracking";
import {
  models,
  type EventRow,
  type MatkaDatabase,
  type Reader,
  type SessionSummaryRow,
} from "@matka/db";
import {
  activityInputSchema,
  nativeCommandIdSchema,
  runEventBodySchema,
  sessionListInputSchema,
  MAX_SUBAGENT_EVENTS,
  remoteSupport,
  subagentSupport,
  STALE_MS,
  timelineEventSchema,
  type ActivityInput,
  type SessionListInput,
  type SessionProgress,
  type SessionSummary,
  type SubagentList,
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
import { Signals } from "./utils/signals.ts";

/** How ingestion stores an event. See ingestion.service.ts. */
const commandsSchema = z.array(nativeCommandIdSchema).catch([]);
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

function toSummary(row: SessionSummaryRow, online: boolean): SessionSummary {
  const { session, lastEvent } = row;
  const active = !session.trackingEndedAt && !session.endedAt;
  const place = active ? row.place : null;
  return {
    id: session.id,
    agent: session.agent,
    agentSessionId: session.agentSessionId,
    machine: toMachine(row.machine),
    machineConnected: online,
    status: session.status,
    tracking: active ? "active" : "ended",
    stale: active && Date.now() - session.lastEventAt.getTime() > STALE_MS,
    startedAt: session.startedAt.toISOString(),
    lastEventAt: session.lastEventAt.toISOString(),
    endedAt: session.endedAt?.toISOString() ?? null,
    endReason: session.endReason,
    waiting: row.waiting,
    promptInputId: place?.id ?? null,
    commands: commandsSchema.parse(place?.commands ?? []),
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

/** Reads what a person's own machines shared, or the part a connection has. */
export class SessionService {
  private readonly db: MatkaDatabase;
  private readonly signals: Signals;
  constructor(db: MatkaDatabase, signals = new Signals()) {
    this.db = db;
    this.signals = signals;
  }
  private readonly summary = (row: SessionSummaryRow) =>
    toSummary(row, this.signals.online.has(row.machine.id));

  async list(reader: Reader, input: SessionListInput) {
    const { cursor, limit, tracking, ...filter } =
      sessionListInputSchema.parse(input);
    const rows = await models.listOwnedSessions(
      this.db,
      reader,
      { ...filter, trackingOnly: tracking === "active" },
      { after: decodePosition(cursor), limit: limit + 1 },
    );
    return paginate(rows, limit, this.summary, ({ position, session }) =>
      encodePosition({ at: position, id: session.id }),
    );
  }

  /** The same failure for unknown sessions and other people's. */
  async get(reader: Reader, sessionId: string): Promise<SessionSummary> {
    const row = await models.getOwnedSession(this.db, reader, sessionId);
    if (!row) throw new AppError("NOT_FOUND");
    return this.summary(row);
  }

  async events(
    reader: Reader,
    input: { sessionId: string; cursor?: string | undefined; limit: number },
  ) {
    const { sessionId, cursor, limit } = input;
    const before = decodeSequence(cursor);
    if (!(await models.getOwnedSession(this.db, reader, sessionId)))
      throw new AppError("NOT_FOUND");
    const rows = await models.listOwnedEvents(this.db, reader, sessionId, {
      before,
      limit: limit + 1,
    });
    return paginate(rows, limit, toTimeline, ({ seq }) => encodeSequence(seq));
  }

  /** What all agents did, or those of one machine. */
  async activity(userId: string, input: ActivityInput) {
    const { cursor, limit, deviceId } = activityInputSchema.parse(input);
    const rows = await models.listActivity(this.db, userId, {
      ...{ deviceId, after: decodePosition(cursor), limit: limit + 1 },
    });
    return paginate(
      rows,
      limit,
      ({ event, machine, sessionId, agent, agentSessionId }) => ({
        ...toTimeline(event),
        ...{ sessionId, agent, agentSessionId, machine: toMachine(machine) },
      }),
      ({ position, event }) => encodePosition({ at: position, id: event.id }),
    );
  }

  /** What the agent's own hooks said about the agents that it started. */
  async subagents(reader: Reader, sessionId: string): Promise<SubagentList> {
    const session = await this.get(reader, sessionId);
    const rows = await models.listSubagentEvents(
      ...([this.db, reader, sessionId, MAX_SUBAGENT_EVENTS + 1] as const),
    );
    const newest = rows.slice(0, MAX_SUBAGENT_EVENTS).reverse();
    const list = subagentsOf(
      newest.flatMap(({ type, payload, occurredAt }) => {
        const { event } = toBody(type, payload);
        return event ? [{ event, at: occurredAt.toISOString() }] : [];
      }),
      session.tracking === "active" &&
        session.status !== "ended" &&
        !session.stale,
    );
    return {
      ...list,
      coverage: subagentSupport[session.agent],
      more: list.more || rows.length > MAX_SUBAGENT_EVENTS,
    };
  }

  /** Facts that the machine reported, counted. Nothing is interpreted. */
  async progress(reader: Reader, sessionId: string): Promise<SessionProgress> {
    const session = await this.get(reader, sessionId);
    const rows = await models.countOwnedEvents(this.db, reader, sessionId);
    const events: Record<string, number> = {};
    const tools = new Map<string, SessionProgress["tools"][number]>();
    // The others report a failed tool like any other.
    const reportsFailures = ["claude_code", "cursor"].includes(session.agent);
    for (const { type, category, count, failed } of rows) {
      events[type] = (events[type] ?? 0) + count;
      if (!category || !type.startsWith("tool.")) continue;
      const tool = tools.get(category) ?? {
        ...{ category, started: 0, finished: 0 },
        failed: reportsFailures ? 0 : null,
      };
      if (type === "tool.started") tool.started += count;
      if (type === "tool.finished") {
        tool.finished += count;
        if (tool.failed !== null) tool.failed += failed;
      }
      tools.set(category, tool);
    }
    const { permission, question, reply, prompt } =
      remoteSupport[session.agent];
    return {
      ...{ session, events },
      tools: [...tools.values()].sort((a, b) =>
        a.category.localeCompare(b.category),
      ),
      acceptsMessages:
        session.tracking === "active" &&
        (await models.acceptsMessages(this.db, sessionId)),
      capabilities: { permission, question, idleMessage: reply, prompt },
      transcript: "not_available",
    };
  }
}
