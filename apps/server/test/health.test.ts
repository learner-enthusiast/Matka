import { spawnSync } from "node:child_process";
import { expect, test } from "vitest";
import { createApp } from "../src/app.ts";
import { parseConfig } from "../src/config.ts";

const main = import.meta.dirname + "/../dist/main.js";
const host = "127.0.0.1";
const databaseUrl =
  "postgresql://matka:local_development_password@127.0.0.1:5432/matka";

test("health works in process", async () => {
  const response = await createApp().request("/health");
  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toContain("application/json");
  expect(await response.json()).toEqual({ status: "ok" });
});

test.each([
  { PORT: "-1", DATABASE_URL: databaseUrl },
  { PORT: "65536", DATABASE_URL: databaseUrl },
  { HOST: "invalid", DATABASE_URL: databaseUrl },
  { PORT: "1e2", DATABASE_URL: databaseUrl },
  { PORT: "", DATABASE_URL: databaseUrl },
  { DATABASE_URL: "http://not-postgres" },
  { DATABASE_URL: "" },
])("rejects malformed config %j", (env) => {
  expect(parseConfig(env).success).toBe(false);
});

function failedStart(env: Record<string, string>) {
  const result = spawnSync(process.execPath, [main], {
    env: { ...process.env, ...env },
    encoding: "utf8",
    timeout: 20_000,
  });
  expect(result.status).toBe(1);
  expect(result.stderr).toBe("");
  return result.stdout;
}

test("invalid configuration stays private", () => {
  expect(
    failedStart({
      PORT: "private-value",
      HOST: host,
      DATABASE_URL: databaseUrl,
    }),
  ).toBe('{"event":"invalid configuration"}\n');
});

test("exits when the database is unreachable", () => {
  const stdout = failedStart({
    HOST: host,
    PORT: "4000",
    DATABASE_URL:
      "postgresql://matka:local_development_password@127.0.0.1:59999/matka",
    DB_MAX_RETRIES: "1",
    DB_RETRY_DELAY_MS: "0",
  });
  expect(stdout).toContain('{"event":"database startup failed"}\n');
  expect(stdout).not.toContain("local_development_password");
});
