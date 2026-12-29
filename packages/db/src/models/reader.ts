import { and, eq, isNull, sql, type SQL } from "drizzle-orm";
import {
  devices,
  events,
  mcpAssignments,
  mcpConnections,
  sessions,
} from "../schema/index.ts";

/**
 * Who reads. A person sees all of their own. A connection sees what is
 * assigned to it, and only while it is active, so every query that uses it
 * checks revocation again.
 */
export type Reader = string | { userId: string; connectionId: string };
export const ownerOf = (reader: Reader) =>
  typeof reader === "string" ? reader : reader.userId;

export const activeConnection = and(
  isNull(mcpConnections.revokedAt),
  sql`${mcpConnections.expiresAt} > clock_timestamp()`,
);

const assigned = (reader: Exclude<Reader, string>, target: SQL) => sql`EXISTS (
  SELECT 1 FROM ${mcpConnections}
  WHERE ${mcpConnections.id} = ${reader.connectionId}
    AND ${mcpConnections.userId} = ${devices.userId}
    AND ${activeConnection}
    AND (${mcpConnections.allDevices} OR EXISTS (
      SELECT 1 FROM ${mcpAssignments}
      WHERE ${mcpAssignments.connectionId} = ${mcpConnections.id}
        AND ${mcpAssignments.removedAt} IS NULL
        AND ${mcpAssignments.deviceId} = ${devices.id}
        AND ${target}))
)`;

/** For queries that join sessions with devices. */
export const readableRun = (reader: Reader): SQL | undefined =>
  and(
    eq(devices.userId, ownerOf(reader)),
    typeof reader === "string"
      ? undefined
      : assigned(
          reader,
          // The server's own time of the first event. A machine's clock could
          // make a later run look as if it had been there before.
          sql`(${mcpAssignments.sessionId} = ${sessions.id}
            OR (${mcpAssignments.sessionId} IS NULL AND (${mcpAssignments.futureRuns} OR EXISTS (
              SELECT 1 FROM ${events}
              WHERE ${events.sessionId} = ${sessions.id} AND ${events.seq} = 1
                AND ${events.receivedAt} <= ${mcpAssignments.createdAt}))))`,
        ),
  );

/**
 * Machines whose later runs may be seen as well. Only there can a connection
 * start something, because it would not be allowed to see what it started.
 */
export const startableDevice = (reader: Reader): SQL | undefined =>
  and(
    eq(devices.userId, ownerOf(reader)),
    typeof reader === "string"
      ? undefined
      : assigned(
          reader,
          sql`(${mcpAssignments.sessionId} IS NULL AND ${mcpAssignments.futureRuns})`,
        ),
  );

/** For queries on devices alone. One assigned run shows its machine. */
export const readableDevice = (reader: Reader): SQL | undefined =>
  and(
    eq(devices.userId, ownerOf(reader)),
    typeof reader === "string" ? undefined : assigned(reader, sql`true`),
  );
