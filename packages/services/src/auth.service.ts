import { models, type MatkaDatabase } from "@matka/db";
import type { HumanVerifier, Principal } from "./principal.ts";

/** So many people are remembered. Beyond that, the oldest is forgotten. */
const MAX_KNOWN = 10_000;

/** Turns a verified external identity into an internal principal. */
export class AuthService {
  private readonly db: MatkaDatabase;
  private readonly verifier: HumanVerifier;
  /** Who a Clerk ID belongs to never changes, and the database can be far. */
  private readonly known = new Map<string, string>();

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
    const known = this.known.get(clerkUserId);
    if (known) return known;
    const userId =
      (await models.findUserIdByClerkId(this.db, clerkUserId)) ??
      (await models.insertUserIfAbsent(this.db, clerkUserId)) ??
      // A concurrent request committed the row that caused the conflict.
      (await models.findUserIdByClerkId(this.db, clerkUserId));
    if (!userId) throw new Error("User could not be resolved");
    const [oldest] = this.known.keys();
    if (oldest && this.known.size >= MAX_KNOWN) this.known.delete(oldest);
    this.known.set(clerkUserId, userId);
    return userId;
  }
}
