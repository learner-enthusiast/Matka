import { EventEmitter } from "node:events";
import { describe, expect, it, vi } from "vitest";
import { connectDatabase, type DatabaseLogger } from "../src/connection.ts";

type MockPool = ReturnType<typeof createMockPool>;

function useMockPool(pool: MockPool) {
  return () => pool as never;
}

class MockClient {
  release = vi.fn();
  query = vi.fn().mockResolvedValue({ rows: [{ "?column?": 1 }] });
}

function createMockPool() {
  const emitter = new EventEmitter();
  const client = new MockClient();
  const pool = Object.assign(emitter, {
    connect: vi.fn().mockResolvedValue(client),
    end: vi.fn().mockResolvedValue(undefined),
    on: emitter.on.bind(emitter),
    emit: emitter.emit.bind(emitter),
    _client: client,
  });
  return pool;
}

function loggerSpy(): DatabaseLogger & {
  calls: {
    event: string;
    metadata?: { attempt?: number; maxRetries?: number };
  }[];
} {
  const calls: {
    event: string;
    metadata?: { attempt?: number; maxRetries?: number };
  }[] = [];
  return {
    calls,
    log(event, metadata) {
      calls.push(metadata ? { event, metadata } : { event });
    },
  };
}

describe("connectDatabase", () => {
  it("connects on the first attempt", async () => {
    const pool = createMockPool();
    const logger = loggerSpy();
    const handle = await connectDatabase({
      connectionString: "postgresql://user:secret@127.0.0.1:5432/matka",
      logger,
      createPool: useMockPool(pool),
    });
    expect(handle.db).toBeDefined();
    expect(pool.connect).toHaveBeenCalledOnce();
    await handle.close();
    expect(pool.end).toHaveBeenCalledOnce();
  });

  it("retries before succeeding", async () => {
    const pool = createMockPool();
    pool.connect
      .mockRejectedValueOnce(new Error("refused"))
      .mockResolvedValueOnce(pool._client);
    const logger = loggerSpy();
    const handle = await connectDatabase({
      connectionString: "postgresql://user:secret@127.0.0.1:5432/matka",
      maxRetries: 3,
      retryDelayMs: 0,
      logger,
      sleep: () => Promise.resolve(),
      createPool: useMockPool(pool),
    });
    expect(pool.connect).toHaveBeenCalledTimes(2);
    await handle.close();
  });

  it("closes the pool after exhausting retries", async () => {
    const pool = createMockPool();
    pool.connect.mockRejectedValue(new Error("refused"));
    const logger = loggerSpy();
    await expect(
      connectDatabase({
        connectionString: "postgresql://user:secret@127.0.0.1:5432/matka",
        maxRetries: 2,
        retryDelayMs: 0,
        logger,
        sleep: () => Promise.resolve(),
        createPool: useMockPool(pool),
      }),
    ).rejects.toThrow(/failed after 2 attempts/);
    expect(pool.end).toHaveBeenCalled();
  });

  it("allows repeated close calls", async () => {
    const pool = createMockPool();
    const handle = await connectDatabase({
      connectionString: "postgresql://user:secret@127.0.0.1:5432/matka",
      createPool: useMockPool(pool),
    });
    await handle.close();
    await handle.close();
    expect(pool.end).toHaveBeenCalledOnce();
  });

  it("rejects invalid retry configuration", async () => {
    await expect(
      connectDatabase({
        connectionString: "postgresql://127.0.0.1/matka",
        maxRetries: 0,
      }),
    ).rejects.toThrow(/maxRetries/);
  });

  it("does not log connection strings", async () => {
    const secret = "postgresql://user:topsecret@127.0.0.1:5432/matka";
    const pool = createMockPool();
    const lines: string[] = [];
    const logger: DatabaseLogger = {
      log(event, metadata) {
        lines.push(JSON.stringify({ event, metadata }));
      },
    };
    const handle = await connectDatabase({
      connectionString: secret,
      logger,
      createPool: useMockPool(pool),
    });
    await handle.close();
    const joined = lines.join("\n");
    expect(joined).not.toContain("topsecret");
    expect(joined).not.toContain(secret);
  });
});
