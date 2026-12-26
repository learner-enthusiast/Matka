import { createHash, randomBytes } from "node:crypto";

const TTL_MS = 30_000;
const MAX_WAITING = 10_000;
const digest = (ticket: string) =>
  createHash("sha256").update(ticket).digest("hex");

/**
 * Lets a signed-in page open its connection. Each ticket works once, soon and
 * in this process, which keeps only a digest of it.
 */
export class LiveTickets {
  private readonly waiting = new Map<
    string,
    { userId: string; until: number }
  >();
  private readonly now: () => number;
  constructor(now: () => number = Date.now) {
    this.now = now;
  }

  issue(userId: string): string {
    const now = this.now();
    // In the order in which they end.
    for (const [key, { until }] of this.waiting) {
      if (until > now && this.waiting.size < MAX_WAITING) break;
      this.waiting.delete(key);
    }
    const ticket = randomBytes(32).toString("base64url");
    this.waiting.set(digest(ticket), { userId, until: now + TTL_MS });
    return ticket;
  }

  /** The person it was made for, the first time only. */
  redeem(ticket: string): string | undefined {
    const key = digest(ticket);
    const found = this.waiting.get(key);
    this.waiting.delete(key);
    return found && found.until > this.now() ? found.userId : undefined;
  }
}
