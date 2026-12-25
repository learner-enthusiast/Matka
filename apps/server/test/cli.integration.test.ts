import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createAdaptorServer } from "@hono/node-server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  buildHarness,
  disposableDatabase,
  postgresReady,
} from "./helpers/harness.ts";

const main = import.meta.dirname + "/../../cli/dist/main.js";
const ready = await postgresReady();

// Identity is faked at the verifier. Everything else is real: the compiled
// CLI, HTTP over a socket, PostgreSQL and files in a temporary directory.
describe.runIf(ready)("compiled CLI against a live server", () => {
  let api: ReturnType<typeof buildHarness>;
  let server: ReturnType<typeof createAdaptorServer>;
  let cleanup: () => Promise<void>;
  let home: string;
  let origin: string;
  const children: ChildProcess[] = [];

  beforeAll(async () => {
    const disposable = await disposableDatabase();
    ({ cleanup } = disposable);
    api = buildHarness(disposable.database, { pollIntervalSeconds: 1 });
    server = createAdaptorServer({ fetch: api.app.fetch });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    origin = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
    home = await mkdtemp(join(tmpdir(), "matka-e2e-"));
  });
  afterAll(async () => {
    for (const child of children) child.kill("SIGKILL");
    server.close();
    await rm(home, { recursive: true, force: true });
    await cleanup();
  });

  function cli(...args: string[]) {
    const child = spawn(process.execPath, [main, ...args], {
      env: { ...process.env, MATKA_HOME: join(home, "state") },
      stdio: ["ignore", "pipe", "pipe"],
    });
    children.push(child);
    const output = { stdout: "", stderr: "" };
    child.stdout.on("data", (chunk) => (output.stdout += String(chunk)));
    child.stderr.on("data", (chunk) => (output.stderr += String(chunk)));
    const done = once(child, "close").then(([code]) => ({
      code: code as number | null,
      ...output,
    }));
    return { child, output, done };
  }
  async function shownCode(output: { stderr: string }) {
    return vi.waitFor(
      () => {
        const code = /[B-Z2-9]{4}-[B-Z2-9]{4}/u.exec(output.stderr)?.[0];
        if (!code) throw new Error("no code yet");
        return code;
      },
      { timeout: 10_000 },
    );
  }

  it("logs in, reports status, loses access on revocation and logs out", async () => {
    expect(await cli("status").done).toMatchObject({ code: 0, stderr: "" });

    const login = cli("login", "--server", origin);
    const userCode = await shownCode(login.output);
    const owner = api.human("owner");
    await owner.deviceAuth.approve.mutate(await api.review("owner", userCode));
    const paired = await login.done;
    expect(paired.code).toBe(0);
    expect(paired.stdout).toContain("Access verified");
    expect(paired.stdout + paired.stderr).not.toContain("\x1b");

    const status = await cli("status").done;
    expect(status).toMatchObject({ code: 0, stderr: "" });
    expect(status.stdout).toContain("Verified now");

    const [device] = await owner.devices.list.query();
    expect(device?.lastSeenAt).not.toBeNull();
    await owner.devices.revoke.mutate({ deviceId: device?.id ?? "" });
    const rejected = await cli("status").done;
    expect(rejected).toMatchObject({ code: 1, stdout: "" });
    expect(rejected.stderr).toContain("revoked");

    const credentials = await readFile(
      join(home, "state", "credentials.json"),
      "utf8",
    );
    const { token } = JSON.parse(credentials) as { token: string };
    expect((await cli("logout").done).code).toBe(0);
    for (const { stdout, stderr } of [paired, status, rejected])
      expect(stdout + stderr).not.toContain(token);
    expect((await cli("status").done).stdout).toContain("Not paired");
  }, 40_000);

  it("stops on denial and on Ctrl+C without storing anything", async () => {
    const denied = cli("login", "--server", origin);
    const userCode = await shownCode(denied.output);
    await api
      .human("owner")
      .deviceAuth.deny.mutate(await api.review("owner", userCode));
    expect(await denied.done).toMatchObject({ code: 1, stdout: "" });
    expect(denied.output.stderr).toContain("denied");

    const interrupted = cli("login", "--server", origin);
    await shownCode(interrupted.output);
    interrupted.child.kill("SIGINT");
    expect((await interrupted.done).code).toBe(130);
    expect((await cli("status").done).stdout).toContain("Not paired");
  }, 40_000);
});
