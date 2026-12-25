import { models, type MatkaDatabase } from "@matka/db";
import type { HumanVerifier, Principal } from "./principal.ts";

/** Turns a verified external identity into an internal principal. */
export class AuthService {
  private readonly db: MatkaDatabase;
  private readonly verifier: HumanVerifier;

  constructor(db: MatkaDatabase, verifier: HumanVerifier) {
    this.db = db;
    this.verifier = verifier;
  }

  async authenticateHuman(token: string | undefined): Promise<Principal> {
    // A device credential must never be offered to the identity provider.
    if (!token || token.startsWith("matka_")) return { kind: "anonymous" };
    const clerkUserId = await this.verifier.verify(token);
    if (!clerkUserId) return { kind: "anonymous" };
    return { kind: "human", userId: await this.resolveUser(clerkUserId) };
  }

  /** One internal user per Clerk ID, including concurrent first requests. */
  private async resolveUser(clerkUserId: string): Promise<string> {
    const userId =
      (await models.findUserIdByClerkId(this.db, clerkUserId)) ??
      (await models.insertUserIfAbsent(this.db, clerkUserId)) ??
      // A concurrent request committed the row that caused the conflict.
      (await models.findUserIdByClerkId(this.db, clerkUserId));
    if (!userId) throw new Error("User could not be resolved");
    return userId;
  }
}
