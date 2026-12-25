import { sql, type AnyColumn, type SQL } from "drizzle-orm";

/** Where the previous page ended. `at` keeps PostgreSQL's microseconds. */
export type Position = { at: string; id: string };
export type Page = { after?: Position | undefined; limit: number };

/** Exact text of a time. A JavaScript date would round it. */
export const position = (column: AnyColumn) =>
  sql<string>`to_char(${column} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;

/** Rows that follow a position in descending order of time, then ID. */
export const before = (
  time: AnyColumn,
  id: AnyColumn,
  { after }: Page,
): SQL | undefined =>
  after &&
  sql`(${time}, ${id}) < (${after.at}::timestamptz, ${after.id}::uuid)`;
