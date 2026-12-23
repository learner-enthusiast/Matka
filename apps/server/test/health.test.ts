import { spawn, spawnSync } from "node:child_process";
import { createInterface } from "node:readline";
import { once } from "node:events";
import { expect, test } from "vitest";
import { createClient } from "@matka/trpc/client";
import { createApp } from "../src/app.ts";
import { parseConfig } from "../src/config.ts";

const main = import.meta.dirname + "/../dist/main.js";
const host = "127.0.0.1";
test("health works in process", async () => {
  const response = await createApp().request("/health");
  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toContain("application/json");
  expect(await response.json()).toEqual({ status: "ok" });
});
test.each([
  { PORT: "-1" },
  { PORT: "65536" },
  { HOST: "invalid" },
  { PORT: "1e2" },
  { PORT: "" },
])("rejects malformed config %j", (env) => {
  expect(parseConfig(env).success).toBe(false);
});
function failedStart(port: string) {
  const result = spawnSync(process.execPath, [main], {
    env: { PORT: port, HOST: host },
    encoding: "utf8",
    timeout: 3000,
  });
  expect(result.status).toBe(1);
  expect(result.stderr).toBe("");
  return result.stdout;
}
test("invalid configuration stays private", () => {
  expect(failedStart("private-value")).toBe(
    '{"event":"invalid configuration"}\n',
  );
});
test.each(["SIGTERM", "SIGINT"] as const)(
  "serves both endpoints and releases its port on %s",
  async (signal) => {
    const child = spawn(process.execPath, [main], {
      env: { PORT: "0", HOST: host },
    });
    const exited = once(child, "exit");
    const timeout = setTimeout(() => child.kill("SIGKILL"), 8000);
    const lines = createInterface({ input: child.stdout });
    try {
      const first = await lines[Symbol.asyncIterator]().next();
      if (first.done) throw Error("Server stopped before listening");
      const port = /^\{"event":"listening","port":(\d+)\}$/.exec(
        first.value,
      )?.[1];
      if (!port) throw Error("Missing listening port");
      const base = "http://" + host + ":" + port;
      const response = await fetch(base + "/health");
      expect(response.status).toBe(200);
      const typed = await createClient(base + "/trpc").health.query();
      expect(typed).toEqual({ status: "ok" });
      expect(await response.json()).toEqual(typed);
      expect(failedStart(port)).toBe('{"event":"listener failed"}\n');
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
  10000,
);
