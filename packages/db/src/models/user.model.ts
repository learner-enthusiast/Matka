import { eq } from "drizzle-orm";
import { users } from "../schema/index.ts";
import type { DatabaseExecutor } from "./executor.ts";

export async function findUserIdByClerkId(
  db: DatabaseExecutor,
  clerkUserId: string,
): Promise<string | undefined> {
  const [row] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.clerkUserId, clerkUserId));
  return row?.id;
}

/** Undefined when a row for this Clerk user already exists. */
export async function insertUserIfAbsent(
  db: DatabaseExecutor,
  clerkUserId: string,
): Promise<string | undefined> {
  const [row] = await db
    .insert(users)
    .values({ clerkUserId })
    .onConflictDoNothing({ target: users.clerkUserId })
    .returning({ id: users.id });
  return row?.id;
}
