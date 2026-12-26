/** Fixed-window, in-memory limiter for one process with bounded memory. */
export class RateLimiter {
  private readonly windows = new Map<string, { count: number; ends: number }>();
  private readonly limit: number;
  private readonly windowMs: number;
  private readonly maxKeys: number;
  private readonly now: () => number;

  constructor(
    limit: number,
    windowMs: number,
    { maxKeys = 10_000, now = Date.now } = {},
  ) {
    this.limit = limit;
    this.windowMs = windowMs;
    this.maxKeys = maxKeys;
    this.now = now;
  }

  /** The same answer as `attempt`, without recording anything. */
  check(key: string): number {
    const now = this.now();
    const window = this.windows.get(key);
    return window && window.ends > now && window.count >= this.limit
      ? Math.ceil((window.ends - now) / 1000)
      : 0;
  }

  /** Records an attempt. Returns 0 when allowed, or seconds until retry. */
  attempt(key: string): number {
    const now = this.now();
    const window = this.windows.get(key);
    if (window && window.ends > now) {
      if (window.count >= this.limit)
        return Math.ceil((window.ends - now) / 1000);
      window.count++;
      return 0;
    }
    // Reinsert so iteration order is always oldest window first.
    this.windows.delete(key);
    for (const [oldest, { ends }] of this.windows) {
      if (ends > now && this.windows.size < this.maxKeys) break;
      this.windows.delete(oldest);
    }
    this.windows.set(key, { count: 1, ends: now + this.windowMs });
    return 0;
  }
}
