import type { Redis } from "ioredis";
import { queueNames, type QueueKind } from "./jobs.ts";

const RESERVE = `
if redis.call("HEXISTS", KEYS[1], ARGV[1]) == 1 then return 2 end
local total = tonumber(redis.call("GET", KEYS[2]) or "0")
if total + tonumber(ARGV[2]) > tonumber(ARGV[3]) then return 0 end
redis.call("HSET", KEYS[1], ARGV[1], ARGV[2])
redis.call("INCRBY", KEYS[2], ARGV[2])
return 1`;
const RELEASE = `
local size = redis.call("HGET", KEYS[1], ARGV[1])
if not size then return 0 end
redis.call("HDEL", KEYS[1], ARGV[1])
redis.call("DECRBY", KEYS[2], size)
return 1`;

/** Counts the bytes that a queue holds, so that Redis cannot fill up. */
export class PendingBytes {
  private readonly keys: [string, string];
  private readonly redis: Redis;
  constructor(redis: Redis, prefix: string, kind: QueueKind) {
    this.redis = redis;
    const base = `${prefix}:pending:${queueNames[kind]}`;
    this.keys = [base, base + ":total"];
  }
  /** `known` when the space of this ID is reserved already. */
  async reserve(
    id: string,
    size: number,
    limit: number,
  ): Promise<"reserved" | "known" | "full"> {
    const result = await this.redis.eval(
      ...([RESERVE, 2, ...this.keys, id, size, limit] as const),
    );
    return result === 2 ? "known" : result === 1 ? "reserved" : "full";
  }
  async release(id: string): Promise<void> {
    await this.redis.eval(RELEASE, 2, ...this.keys, id);
  }
  async total(): Promise<number> {
    return Number((await this.redis.get(this.keys[1])) ?? 0);
  }
  /** Every ID that still counts. */
  async ids(): Promise<string[]> {
    const ids: string[] = [];
    let cursor = "0";
    do {
      const [next, entries] = await this.redis.hscan(this.keys[0], cursor);
      ids.push(...entries.filter((_, index) => index % 2 === 0));
      cursor = next;
    } while (cursor !== "0");
    return ids;
  }
}
