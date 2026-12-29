import {
  and,
  desc,
  eq,
  ilike,
  inArray,
  isNull,
  lt,
  or,
  sql,
} from "drizzle-orm";
import { devices, events, pendingInputs, sessions } from "../schema/index.ts";
import { before, position, type Page } from "./cursor.ts";
import { clock, type DatabaseExecutor } from "./executor.ts";
import { readableRun, type Reader } from "./reader.ts";

type EventRow = typeof events.$inferSelect;
export type SessionRow = typeof sessions.$inferSelect;
/** A run is only ever addressed together with its device. */
export type DeviceRun = { deviceId: string; runId: string };

const onDevice = ({ deviceId, runId }: DeviceRun) =>
  and(eq(sessions.id, runId), eq(sessions.deviceId, deviceId));

export async function hasRun(
  db: DatabaseExecutor,
  run: DeviceRun,
): Promise<boolean> {
  const rows = await db
    .select({ id: sessions.id })
    .from(sessions)
    .where(onDevice(run));
  return rows.length > 0;
}

export async function lockRun(
  tx: DatabaseExecutor,
  run: DeviceRun,
): Promise<SessionRow | undefined> {
  const [row] = await tx
    .select()
    .from(sessions)
    .where(onDevice(run))
    .for("update");
  return row;
}

/** Undefined when the ID is taken, whichever device has it. */
export async function insertRun(
  tx: DatabaseExecutor,
  run: Pick<
    typeof sessions.$inferInsert,
    | "id"
    | "deviceId"
    | "agent"
    | "agentSessionId"
    | "status"
    | "startedAt"
    | "lastEventAt"
  >,
): Promise<SessionRow | undefined> {
  const [row] = await tx
    .insert(sessions)
    .values(run)
    .onConflictDoNothing()
    .returning();
  return row;
}

/** Applies what newly stored events say about the session. */
export async function projectRun(
  tx: DatabaseExecutor,
  run: DeviceRun,
  state: {
    status: SessionRow["status"];
    lastEventAt: Date;
    endedAt?: Date | undefined;
    /** The conversation goes on, so an earlier end no longer counts. */
    reopened?: boolean;
  },
): Promise<void> {
  await tx
    .update(sessions)
    .set({
      status: state.status,
      // Events are ordered by sequence, so an older time can come later.
      lastEventAt: sql`greatest(${sessions.lastEventAt}, ${state.lastEventAt.toISOString()}::timestamptz)`,
      ...(state.reopened
        ? { endedAt: null, trackingEndedAt: null, endReason: null }
        : {}),
      ...(state.endedAt ? { endedAt: state.endedAt } : {}),
    })
    .where(onDevice(run));
}

/** Keeps the first end. False when this device has no such run. */
export async function endRunTracking(
  tx: DatabaseExecutor,
  run: DeviceRun,
  end: { endedAt: Date; reason: string },
): Promise<boolean> {
  const rows = await tx
    .update(sessions)
    .set({
      endReason: sql`CASE WHEN ${sessions.trackingEndedAt} IS NULL THEN ${end.reason} ELSE ${sessions.endReason} END`,
      trackingEndedAt: sql`coalesce(${sessions.trackingEndedAt}, ${end.endedAt.toISOString()}::timestamptz)`,
    })
    .where(onDevice(run))
    .returning({ id: sessions.id });
  return rows.length > 0;
}

/**
 * Every run of one conversation on one device, oldest first. The agent's ID
 * alone proves nothing, so the device always belongs to the question.
 */
export async function listConversationRuns(
  tx: DatabaseExecutor,
  conversation: Pick<SessionRow, "deviceId" | "agent" | "agentSessionId">,
  limit: number,
): Promise<SessionRow[]> {
  const { deviceId, agent, agentSessionId } = conversation;
  return tx
    .select()
    .from(sessions)
    .where(
      and(
        eq(sessions.deviceId, deviceId),
        eq(sessions.agent, agent),
        eq(sessions.agentSessionId, agentSessionId),
      ),
    )
    .orderBy(sessions.startedAt, sessions.id)
    .limit(limit)
    .for("update");
}

/** When the run last went on, and what had ended it before. */
export async function lastResumption(
  tx: DatabaseExecutor,
  runId: string,
  after?: readonly string[],
): Promise<Date | undefined> {
  const [row] = await tx
    .select({ occurredAt: events.occurredAt })
    .from(events)
    .where(
      and(
        eq(events.sessionId, runId),
        eq(events.type, "tracking.resumed"),
        after
          ? inArray(sql`${events.payload} #>> '{data,after}'`, [...after])
          : undefined,
      ),
    )
    .orderBy(desc(events.seq))
    .limit(1);
  return row?.occurredAt;
}

/** For a machine that loses its access and so cannot end its runs itself. */
export async function endDeviceTracking(
  tx: DatabaseExecutor,
  deviceId: string,
  reason: string,
): Promise<void> {
  await tx
    .update(sessions)
    .set({ trackingEndedAt: clock, endReason: reason })
    .where(
      and(eq(sessions.deviceId, deviceId), isNull(sessions.trackingEndedAt)),
    );
}

const lastEvent = sql<{
  type: string;
  payload: unknown;
} | null>`(
  SELECT jsonb_build_object('type', e.type, 'payload', e.payload)
  FROM ${events} e WHERE e.session_id = ${sessions.id}
  ORDER BY e.seq DESC LIMIT 1
)`;
const waiting = sql<number>`(
  SELECT count(*)::int FROM ${pendingInputs} p
  WHERE p.session_id = ${sessions.id} AND p.status = 'waiting'
    AND p.type <> 'reply'
    AND p.expires_at > clock_timestamp()
)`;
/** Where the next message goes, if the machine takes one. */
const place = sql<{ id: string; commands: unknown } | null>`(
  SELECT jsonb_build_object('id', p.id, 'commands', p.request->'context'->'commands')
  FROM ${pendingInputs} p
  WHERE p.session_id = ${sessions.id} AND p.status = 'waiting'
    AND p.request->'context'->>'kind' = 'prompt'
    AND p.expires_at > clock_timestamp()
  ORDER BY p.created_at DESC LIMIT 1
)`;
const selectSummaries = (db: DatabaseExecutor) =>
  db
    .select({
      session: sessions,
      machine: {
        id: devices.id,
        name: devices.name,
        revokedAt: devices.revokedAt,
      },
      lastEvent,
      waiting,
      place,
      position: position(sessions.lastEventAt),
    })
    .from(sessions)
    .innerJoin(devices, eq(sessions.deviceId, devices.id));
export type SessionSummaryRow = Awaited<
  ReturnType<typeof selectSummaries>
>[number];

export type SessionFilter = {
  status?: SessionRow["status"][] | undefined;
  agent?: SessionRow["agent"] | undefined;
  deviceId?: string | undefined;
  trackingOnly?: boolean | undefined;
  search?: string | undefined;
};
const contains = (text: string) =>
  `%${text.replaceAll(/[\\%_]/gu, String.raw`\$&`)}%`;

export function listOwnedSessions(
  db: DatabaseExecutor,
  reader: Reader,
  filter: SessionFilter,
  page: Page,
): Promise<SessionSummaryRow[]> {
  const { status, agent, deviceId, trackingOnly, search } = filter;
  return selectSummaries(db)
    .where(
      and(
        readableRun(reader),
        status?.length ? inArray(sessions.status, status) : undefined,
        agent ? eq(sessions.agent, agent) : undefined,
        deviceId ? eq(sessions.deviceId, deviceId) : undefined,
        trackingOnly
          ? and(isNull(sessions.trackingEndedAt), isNull(sessions.endedAt))
          : undefined,
        search
          ? or(
              ilike(devices.name, contains(search)),
              ilike(sessions.agentSessionId, contains(search)),
            )
          : undefined,
        before(sessions.lastEventAt, sessions.id, page),
      ),
    )
    .orderBy(desc(sessions.lastEventAt), desc(sessions.id))
    .limit(page.limit);
}

export async function getOwnedSession(
  db: DatabaseExecutor,
  reader: Reader,
  sessionId: string,
): Promise<SessionSummaryRow | undefined> {
  const [row] = await selectSummaries(db).where(
    and(readableRun(reader), eq(sessions.id, sessionId)),
  );
  return row;
}

/** Sessions that one page of activity is taken from. */
const RECENT_SESSIONS = 200;
/**
 * What happened in a person's most recently active sessions, by the server's
 * time. Reads at most one page of each, along the index of its sequence.
 */
export async function listActivity(
  db: DatabaseExecutor,
  userId: string,
  { deviceId, ...page }: Page & { deviceId?: string | undefined },
) {
  const recent = db
    .select({
      ...{ id: sessions.id, agent: sessions.agent },
      agentSessionId: sessions.agentSessionId,
      machineId: sql<string>`${devices.id}`.as("machine_id"),
      ...{ name: devices.name, revokedAt: devices.revokedAt },
    })
    .from(sessions)
    .innerJoin(devices, eq(sessions.deviceId, devices.id))
    .where(
      and(
        eq(devices.userId, userId),
        deviceId ? eq(devices.id, deviceId) : undefined,
      ),
    )
    .orderBy(desc(sessions.lastEventAt))
    .limit(RECENT_SESSIONS)
    .as("recent");
  const latest = db
    .select()
    .from(events)
    .where(
      and(
        eq(events.sessionId, recent.id),
        before(events.receivedAt, events.id, page),
      ),
    )
    .orderBy(desc(events.seq))
    .limit(page.limit)
    .as("latest");
  const rows = await db
    .select({
      ...{ sessionId: recent.id, agent: recent.agent },
      agentSessionId: recent.agentSessionId,
      machine: {
        ...{ id: recent.machineId, name: recent.name },
        revokedAt: recent.revokedAt,
      },
      event: {
        ...{ id: latest.id, sessionId: latest.sessionId, seq: latest.seq },
        ...{ type: latest.type, schemaVersion: latest.schemaVersion },
        ...{ payload: latest.payload, occurredAt: latest.occurredAt },
        receivedAt: latest.receivedAt,
      },
      position: position(latest.receivedAt),
    })
    .from(recent)
    .innerJoinLateral(latest, sql`true`)
    .orderBy(desc(latest.receivedAt), desc(latest.id))
    .limit(page.limit);
  return rows;
}

/** Newest first. Empty for a session that this person does not own. */
export async function listOwnedEvents(
  db: DatabaseExecutor,
  reader: Reader,
  sessionId: string,
  page: { before?: bigint | undefined; limit: number },
) {
  const rows = await db
    .select({ event: events })
    .from(events)
    .innerJoin(sessions, eq(events.sessionId, sessions.id))
    .innerJoin(devices, eq(sessions.deviceId, devices.id))
    .where(
      and(
        readableRun(reader),
        eq(events.sessionId, sessionId),
        page.before === undefined ? undefined : lt(events.seq, page.before),
      ),
    )
    .orderBy(desc(events.seq))
    .limit(page.limit);
  return rows.map(({ event }) => event);
}

/** How often each kind of event, and each group of tools, was reported. */
/**
 * What says something about subagents, newest first: their own events, tools
 * that one of them used or that started one, and where the session began anew.
 */
export function listSubagentEvents(
  db: DatabaseExecutor,
  reader: Reader,
  sessionId: string,
  limit: number,
): Promise<Pick<EventRow, "type" | "payload" | "occurredAt">[]> {
  const data = sql`(${events.payload}->'data')`;
  return db
    .select({
      type: events.type,
      payload: events.payload,
      occurredAt: events.occurredAt,
    })
    .from(events)
    .innerJoin(sessions, eq(events.sessionId, sessions.id))
    .innerJoin(devices, eq(sessions.deviceId, devices.id))
    .where(
      and(
        eq(events.sessionId, sessionId),
        readableRun(reader),
        or(
          inArray(events.type, [
            ...["subagent.started", "subagent.finished"],
            ...["session.started", "tracking.resumed"],
          ]),
          sql`(${data} ? 'by' OR ${data} ? 'started')`,
        ),
      ),
    )
    .orderBy(desc(events.seq))
    .limit(limit);
}

export function countOwnedEvents(
  db: DatabaseExecutor,
  reader: Reader,
  sessionId: string,
) {
  const category = sql<
    string | null
  >`${events.payload} -> 'data' ->> 'category'`;
  return db
    .select({
      ...{ type: events.type, category },
      count: sql<number>`count(*)::int`,
      failed: sql<number>`(count(*) FILTER (WHERE ${events.payload} -> 'data' ->> 'failed' = 'true'))::int`,
    })
    .from(events)
    .innerJoin(sessions, eq(events.sessionId, sessions.id))
    .innerJoin(devices, eq(sessions.deviceId, devices.id))
    .where(and(readableRun(reader), eq(events.sessionId, sessionId)))
    .groupBy(events.type, category);
}
