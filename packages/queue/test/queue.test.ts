import { randomUUID } from "node:crypto";
import { Redis } from "ioredis";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  BatchProducer,
  BatchWorkers,
  jobId,
  queueFor,
  queueNames,
  redisUrlSchema,
  type BatchJob,
  type Processed,
  type WorkerOptions,
} from "../src/index.ts";
import { rejectionOf, rejectionText } from "../src/jobs.ts";

const url = process.env["MATKA_TEST_REDIS_URL"];
const soon = { timeout: 10_000, interval: 10 };
const device = {
  ...{ deviceId: randomUUID(), credentialId: randomUUID() },
  userId: randomUUID(),
};
const job = (change: Partial<BatchJob> = {}): BatchJob => ({
  ...{ v: 1, device, id: randomUUID(), digest: "a".repeat(64) },
  ...{ kind: "terminal", runId: randomUUID(), body: "x".repeat(100) },
  ...change,
});

describe("queue rules", () => {
  it("sends what people wait for ahead", () => {
    const events = (type: string) =>
      queueFor({ kind: "events", body: JSON.stringify({ event: { type } }) });
    expect(events("permission.requested")).toBe("critical");
    expect(events("session.ended")).toBe("critical");
    expect(events("prompt.submitted")).toBe("events");
    const body = '"type":"permission.requested"';
    expect(queueFor({ kind: "terminal", body })).toBe("terminal");
  });
  it("refuses a Redis without a password", () => {
    const allowed = (value: string) => redisUrlSchema.safeParse(value).success;
    expect(allowed("redis://:secret@127.0.0.1:6379")).toBe(true);
    expect(allowed("rediss://user:secret@redis.example:6380")).toBe(true);
    expect(allowed("redis://127.0.0.1:6379")).toBe(false);
    expect(allowed("https://:secret@127.0.0.1")).toBe(false);
  });
  it("only a known refusal is final", () => {
    expect(rejectionOf(rejectionText("conflict"))).toBe("conflict");
    expect(rejectionOf("rejected:whatever")).toBeUndefined();
    expect(rejectionOf("storage failed")).toBeUndefined();
    expect(rejectionOf(undefined)).toBeUndefined();
  });
  it("keeps the batch out when nothing listens", async () => {
    const producer = new BatchProducer({ url: "redis://:x@127.0.0.1:1" });
    expect(await producer.enqueue(job())).toBe("unavailable");
    expect(await producer.state(device.deviceId, job())).toBe("unavailable");
    await producer.close();
  });
});

describe.runIf(url)("queue with Redis", () => {
  const open: { close: () => Promise<void> }[] = [];
  afterEach(async () => {
    for (const one of open.splice(0).reverse()) await one.close();
  });
  async function queue(terminal = 1_000) {
    const prefix = `test-${randomUUID().slice(0, 8)}`;
    const producer = new BatchProducer({
      ...{ url: url ?? "", prefix, attempts: 3 },
      pendingBytes: { terminal },
    });
    open.push(producer);
    await vi.waitFor(() => producer.counts(), soon);
    const work = (options: Partial<WorkerOptions>) => {
      const workers = new BatchWorkers({
        ...{ url: url ?? "", prefix },
        concurrency: { critical: 1, events: 1, terminal: 2 },
        process: () => Promise.resolve({ status: "persisted" }),
        ...options,
      });
      open.push({ close: () => workers.close(true) });
      return workers;
    };
    return { producer, prefix, work };
  }

  it("never holds more bytes than allowed, however many arrive at once", async () => {
    const { producer } = await queue();
    const results = await Promise.all(
      Array.from({ length: 30 }, () => producer.enqueue(job())),
    );
    expect(results.filter((one) => one === "accepted")).toHaveLength(10);
    expect(results.filter((one) => one === "full")).toHaveLength(20);
    expect((await producer.counts())["terminal"]).toMatchObject({
      ...{ bytes: 1_000, waiting: 10 },
    });
  });

  it("runs as many as configured, and tries again after a failure", async () => {
    const { producer, work } = await queue();
    const jobs = Array.from({ length: 6 }, () => job());
    for (const one of jobs) await producer.enqueue(one);
    let [running, most] = [0, 0];
    const attempts = new Map<string, number>();
    const outcomes: Processed[] = [];
    work({
      async process({ id }) {
        running += 1;
        most = Math.max(most, running);
        await new Promise((resolve) => setTimeout(resolve, 20));
        running -= 1;
        const attempt = (attempts.get(id) ?? 0) + 1;
        attempts.set(id, attempt);
        if (attempt === 1) throw new Error("database gone, SECRET");
        return { status: "persisted" };
      },
      finished: (_, outcome) => {
        outcomes.push(outcome);
        return Promise.reject(new Error("nobody listens"));
      },
    });
    await vi.waitFor(() => {
      expect(outcomes).toHaveLength(6);
    }, soon);
    expect(most).toBe(2);
    expect([...attempts.values()]).toEqual([2, 2, 2, 2, 2, 2]);
  });

  it("keeps no reason and no content of what failed for good", async () => {
    const { producer, prefix, work } = await queue();
    const [refused, broken] = [job({ body: "SECRET-1" }), job()];
    await producer.enqueue(refused);
    await producer.enqueue(broken);
    work({
      process: ({ id }) =>
        id === refused.id
          ? Promise.resolve({ status: "rejected", reason: "not_allowed" })
          : Promise.reject(new Error("SECRET-2")),
    });
    await vi.waitFor(async () => {
      expect((await producer.counts())["terminal"]).toMatchObject({
        failed: 2,
      });
    }, soon);
    expect(await producer.enqueue(refused)).toEqual({
      rejected: "not_allowed",
    });
    const forged = { ...refused, digest: "b".repeat(64) };
    expect(await producer.enqueue(forged)).toBe("conflict");
    // Its content waits for another try, and still counts.
    expect((await producer.counts())["terminal"]).toMatchObject({ bytes: 100 });
    const redis = new Redis(url ?? "");
    const key = (one: BatchJob) =>
      `${prefix}:${queueNames.terminal}:${jobId(device.deviceId, one.id)}`;
    const stored = JSON.stringify([
      await redis.hgetall(key(refused)),
      await redis.hgetall(key(broken)),
    ]);
    redis.disconnect();
    expect(stored).toContain(refused.id);
    expect(stored).not.toContain("SECRET");
  });

  it("refuses a job that names another device than its ID", async () => {
    const { producer, prefix, work } = await queue();
    const process = vi.fn<WorkerOptions["process"]>();
    const { Queue } = await import("bullmq");
    const connection = new Redis(url ?? "", { maxRetriesPerRequest: null });
    const raw = new Queue(queueNames.terminal, { connection, prefix });
    await raw.add("terminal", job(), { jobId: jobId(randomUUID(), "x") });
    await raw.add("terminal", { v: 9 }, { jobId: "poison" });
    work({ process });
    await vi.waitFor(async () => {
      expect((await producer.counts())["terminal"]).toMatchObject({
        failed: 2,
      });
    }, soon);
    expect(process).not.toHaveBeenCalled();
    await raw.close();
    connection.disconnect();
  });

  it("gives back space that a crash left reserved", async () => {
    const { producer, prefix, work } = await queue();
    const redis = new Redis(url ?? "");
    const base = `${prefix}:pending:${queueNames.terminal}`;
    await redis.hset(base, "lost", 950);
    await redis.set(`${base}:total`, 950);
    redis.disconnect();
    expect(await producer.enqueue(job())).toBe("full");
    work({ sweepMs: 20 });
    await vi.waitFor(async () => {
      expect(await producer.enqueue(job())).toBe("accepted");
    }, soon);
  });
});
