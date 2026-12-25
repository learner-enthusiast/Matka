import type { NodePgQueryResultHKT } from "drizzle-orm/node-postgres";
import type { PgDatabase } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import type * as schema from "../schema/index.ts";

/** The database or a service's open transaction. Models accept either. */
export type DatabaseExecutor = PgDatabase<NodePgQueryResultHKT, typeof schema>;

// Wall-clock time, not now(): now() is fixed when a transaction starts, which
// may be before the lock it waited on was released.
export const clock = sql`clock_timestamp()`;
export const seconds = (count: number) =>
  sql`make_interval(secs => ${count}::double precision)`;
