import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { once } from "node:events";
import { describe, expect, it } from "vitest";
import { connectDatabase } from "@matka/db";
import { createClient } from "@matka/trpc/client";
import { parseLog } from "./helpers/logs.ts";

const main = import.meta.dirname + "/../dist/main.js";
const host = "127.0.0.1";
const url = process.env["DATABASE_URL"];

let databaseReady = false;
if (typeof url === "string" && url.length > 0) {
  try {
    const probe = await connectDatabase({
      connectionString: url,
      maxRetries: 1,
      retryDelayMs: 0,
    });
    await probe.close();
    databaseReady = true;
  } catch {
    databaseReady = false;
  }
}

describe.runIf(databaseReady)("PostgreSQL integration", () => {
  it("connects with SELECT 1", async () => {
    const handle = await connectDatabase({
      connectionString: url ?? "",
      maxRetries: 5,
      retryDelayMs: 500,
    });
    const result = await handle.pool.query("SELECT 1 AS ok");
    expect(result.rows[0]).toEqual({ ok: 1 });
    await handle.close();
  });

  it.each(["SIGTERM", "SIGINT"] as const)(
    "starts the compiled server and releases its port on %s",
    async (signal) => {
      const child = spawn(process.execPath, [main], {
        env: {
          ...process.env,
          PORT: "0",
          HOST: host,
          DATABASE_URL: url,
          DB_MAX_RETRIES: "5",
          DB_RETRY_DELAY_MS: "500",
        },
      });
      const exited = once(child, "exit");
      const timeout = setTimeout(() => child.kill("SIGKILL"), 30_000);
      const lines = createInterface({ input: child.stdout });
      try {
        let listeningPort: string | undefined;
        for await (const line of lines) {
          const [record] = parseLog(line);
          if (record?.["event"] === "listening") {
            expect(record).toEqual({
              level: "info",
              event: "listening",
              port: expect.any(Number) as number,
            });
            listeningPort = String(record["port"]);
            break;
          }
          if (line.includes("database startup failed")) {
            throw new Error("Database unavailable for spawn test");
          }
        }
        if (!listeningPort) throw new Error("Server stopped before listening");
        const base = "http://" + host + ":" + listeningPort;
        const response = await fetch(base + "/health");
        expect(response.status).toBe(200);
        const typed = await createClient(base + "/trpc").health.query();
        expect(typed).toEqual({ status: "ok" });
        expect(await response.json()).toEqual(typed);
        child.kill(signal);
        expect(await exited).toEqual([0, null]);
        await expect(fetch(base + "/health")).rejects.toThrow();
      } finally {
        clearTimeout(timeout);
        lines.close();
        if (child.exitCode === null && child.signalCode === null)
          child.kill("SIGKILL");
        await exited;
      }
    },
    35_000,
  );
});
