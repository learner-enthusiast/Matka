import { afterEach, describe, expect, it, vi } from "vitest";
import { startServer } from "../src/bootstrap.ts";

const baseEnv = {
  HOST: "127.0.0.1",
  PORT: "0",
  DATABASE_URL:
    "postgresql://matka:local_development_password@127.0.0.1:5432/matka",
  DB_MAX_RETRIES: "1",
  DB_RETRY_DELAY_MS: "0",
};

afterEach(() => {
  process.exitCode = undefined;
});

describe("startServer", () => {
  it("sets a failure exit code when the database cannot connect", async () => {
    const connectDatabase = vi.fn().mockRejectedValue(new Error("refused"));
    await startServer(baseEnv, { connectDatabase });
    expect(process.exitCode).toBe(1);
  });

  it("listens after the database connects and closes the pool on SIGTERM", async () => {
    const close = vi.fn(() => Promise.resolve());
    const connectDatabase = vi.fn().mockResolvedValue({
      db: {},
      pool: { on: vi.fn() },
      close,
    });
    await startServer(baseEnv, { connectDatabase });
    expect(connectDatabase).toHaveBeenCalledOnce();
    process.emit("SIGTERM");
    await vi.waitFor(() => close.mock.calls.length === 1, { timeout: 6_000 });
  });
});
