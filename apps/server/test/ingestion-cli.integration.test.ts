import { spawn, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import type { IncomingMessage, Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createAdaptorServer } from "@hono/node-server";
import type { DatabaseHandle } from "@matka/db";
import { eq, schema } from "@matka/db/testing";
import { paths } from "@matka/protocol";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  buildHarness,
  disposableDatabase,
  postgresReady,
} from "./helpers/harness.ts";

const root = import.meta.dirname + "/../../..";
const main = root + "/apps/cli/dist/main.js";
const ready = await postgresReady();
type Agent = "claude_code" | "codex";
const captured = (agent: string) =>
  (
    JSON.parse(
      readFileSync(
        `${root}/scripts/agent-probe/fixtures/${agent}/events.json`,
        "utf8",
      ),
    ) as { events: Record<string, object> }
  ).events;
const fixtures = { claude_code: captured("claude"), codex: captured("codex") };

/**
 * Hook process → daemon → SQLite → HTTP → PostgreSQL, with the compiled CLI.
 * Payloads were captured from real agents and are replayed here. Clerk is
 * replaced by a test identity.
 */
describe.runIf(ready)("shared sessions from hook to database", () => {
  let database: DatabaseHandle;
  let cleanup: () => Promise<void>;
  let api: ReturnType<typeof buildHarness>;
  let server: Server;
  let port = 0;
  let home: string;
  let children: ChildProcess[] = [];
  /** Commits this many event requests without answering them. */
  let loseAnswers = 0;
  let received: { path: string; body: string }[] = [];

  async function listen() {
    api = buildHarness(database, { pollIntervalSeconds: 1 });
    server = createAdaptorServer({
      fetch: async (request, env) => {
        const path = new URL(request.url).pathname;
        const body = await request.clone().text();
        if (path === paths.events || path === paths.endRun)
          received.push({ path, body });
        const response = await api.app.fetch(request, env);
        if (path === paths.events && loseAnswers > 0) {
          loseAnswers--;
          (env as { incoming: IncomingMessage }).incoming.socket.destroy();
        }
        return response;
      },
    }) as Server;
    server.listen(port, "127.0.0.1");
    await once(server, "listening");
    ({ port } = server.address() as AddressInfo);
  }
  const unlisten = async () => {
    server.closeAllConnections();
    server.close();
    await once(server, "close");
  };

  beforeAll(async () => {
    ({ database, cleanup } = await disposableDatabase());
    await listen();
  });
  afterAll(async () => {
    await unlisten();
    await cleanup();
  });
  beforeEach(async () => {
    home = await mkdtemp(join(tmpdir(), "matka-"));
    received = [];
    loseAnswers = 0;
  });
  afterEach(async () => {
    for (const child of children) child.kill("SIGKILL");
    children = [];
    // A test that failed during its outage must not affect the next one.
    if (!server.listening) await listen();
    await rm(home, { recursive: true, force: true });
  });

  function start(args: string[], input?: object) {
    const child = spawn(process.execPath, [main, ...args], {
      env: { HOME: home, PATH: "/usr/bin:/bin" },
      cwd: home,
    });
    children.push(child);
    const output = { stdout: "", stderr: "" };
    child.stdout.on("data", (chunk) => (output.stdout += String(chunk)));
    child.stderr.on("data", (chunk) => (output.stderr += String(chunk)));
    child.stdin.on("error", () => undefined);
    child.stdin.end(input && JSON.stringify(input));
    const done = once(child, "close").then(([code]) => ({
      code: code as number | null,
      ...output,
    }));
    return { child, output, done };
  }
  const cli = async (...args: string[]) => {
    const { code, stdout, stderr } = await start(args).done;
    return { code, text: stdout + stderr };
  };
  const printed = (output: { stderr: string }, pattern: RegExp) =>
    vi.waitFor(
      () => {
        const found = pattern.exec(output.stderr)?.[0];
        if (!found) throw new Error("not yet: " + output.stderr);
        return found;
      },
      { timeout: 15_000 },
    );
  async function pair(owner: string) {
    const login = start([
      "login",
      "--server",
      `http://127.0.0.1:${String(port)}`,
    ]);
    const code = await printed(login.output, /[B-Z2-9]{4}-[B-Z2-9]{4}/u);
    await api
      .human(owner)
      .deviceAuth.approve.mutate(await api.review(owner, code));
    expect((await login.done).code).toBe(0);
  }
  async function daemon() {
    const running = start(["daemon"]);
    await printed(running.output, /Listening/u);
    return running;
  }
  async function hook(
    agent: Agent,
    name: string,
    session: string,
    changes = {},
  ) {
    const payload = {
      ...{ ...fixtures[agent][name], session_id: session },
      ...{ tool_use_id: randomUUID(), ...changes },
    };
    const result = await start(["hook", agent, name], payload).done;
    expect(result).toEqual({ code: 0, stdout: "", stderr: "" });
  }
  async function rows(session: string) {
    return database.db
      .select()
      .from(schema.events)
      .innerJoin(
        schema.sessions,
        eq(schema.events.sessionId, schema.sessions.id),
      )
      .innerJoin(
        schema.devices,
        eq(schema.sessions.deviceId, schema.devices.id),
      )
      .where(eq(schema.sessions.agentSessionId, session))
      .orderBy(schema.sessions.startedAt, schema.events.seq);
  }
  const expectRows = (session: string, count: number) =>
    vi.waitFor(
      async () => {
        const found = await rows(session);
        expect(found).toHaveLength(count);
        return found;
      },
      { timeout: 15_000, interval: 50 },
    );
  const ended = (session: string, reason: string) =>
    vi.waitFor(
      async () => {
        const found = await rows(session);
        expect(found.at(-1)?.sessions.endReason).toBe(reason);
      },
      { timeout: 15_000, interval: 50 },
    );
  /** Every test uses its own sessions, because they share one database. */
  const fresh = () => randomUUID();

  it.each(["claude_code", "codex"] as const)(
    "%s: only the shared session reaches PostgreSQL, exactly as observed",
    async (agent) => {
      const [a, b] = [fresh(), fresh()];
      await pair(`journey_${agent}`);
      await daemon();
      for (const session of [a, b]) await hook(agent, "SessionStart", session);
      for (const session of [a, b])
        expect((await cli("track", session)).code).toBe(0);
      await hook(agent, "UserPromptSubmit", a, { prompt: "CANARY" });
      expect((await cli("share", a)).text).toContain("Nothing is shared yet");
      expect(received).toEqual([]);
      expect((await cli("share", a, "--yes")).code).toBe(0);

      const secret = { tool_input: { command: "CANARY" }, cwd: "/CANARY" };
      const names = ["PreToolUse", "PermissionRequest", "PostToolUse", "Stop"];
      for (const name of names)
        await Promise.all(
          [a, b].map((session) => hook(agent, name, session, secret)),
        );
      const found = await expectRows(a, 5);
      const data = found.map(({ events }) => [
        ...[events.seq, events.type, events.payload.data["source"]],
        ...[events.payload.data["status"], events.payload.data["category"]],
      ]);
      expect(data).toEqual([
        [1n, "tracking.started", "matka", "working", undefined],
        [2n, "tool.started", "PreToolUse", "working", "shell"],
        [
          3n,
          "permission.requested",
          "PermissionRequest",
          "waiting_for_input",
          "shell",
        ],
        [4n, "tool.finished", "PostToolUse", "working", "shell"],
        [5n, "turn.completed", "Stop", "idle", undefined],
      ]);
      // The same moments as in the local history, which began earlier.
      const local = (await cli("events", a)).text.trim().split("\n").slice(1);
      expect(local.map((line) => line.split("  ")[1])).toEqual(
        found.slice(1).map(({ events }) => events.occurredAt.toISOString()),
      );
      expect(found[0]?.sessions).toMatchObject({ agent, status: "idle" });
      expect(await rows(b)).toEqual([]);
      const wire = JSON.stringify(received);
      expect(wire).not.toContain(b);
      expect(wire).not.toContain("CANARY");
      const stored = JSON.stringify(found, (_key, value: unknown) =>
        typeof value === "bigint" ? String(value) : value,
      );
      expect(stored).not.toContain("CANARY");

      const status = (await cli("status")).text;
      expect(status).toMatch(
        /Sharing: online\. 1 session shared, 0 events waiting\. Last confirmed/u,
      );
      expect(status).not.toContain("matka_dev_");
      await cli("unshare", a);
      await ended(a, "unshared");
      await hook(agent, "Stop", a);
      expect(await rows(a)).toHaveLength(5);
    },
    60_000,
  );

  it("survives lost answers, an outage, a server restart and a killed daemon", async () => {
    const session = fresh();
    await pair("recovery");
    const first = await daemon();
    await hook("codex", "SessionStart", session);
    await cli("track", session);
    loseAnswers = 2;
    await cli("share", session, "--yes");
    await expectRows(session, 1);
    await vi.waitFor(
      () => {
        expect(received.length).toBeGreaterThanOrEqual(3);
      },
      { timeout: 15_000 },
    );
    // Repeated byte for byte, stored once.
    expect(received[1]).toEqual(received[0]);
    expect(await rows(session)).toHaveLength(1);
    // The third answer must have arrived before the outage begins.
    await vi.waitFor(
      async () => {
        expect((await cli("status")).text).toContain(" 0 events waiting");
      },
      { timeout: 15_000 },
    );

    await unlisten();
    await hook("codex", "UserPromptSubmit", session);
    await hook("codex", "PreToolUse", session);
    await vi.waitFor(
      async () => {
        expect((await cli("status")).text).toMatch(
          /Sharing: offline, the server cannot be reached.*2 events waiting/u,
        );
      },
      { timeout: 15_000 },
    );
    first.child.kill("SIGKILL");
    await first.done;
    expect(await rows(session)).toHaveLength(1);

    await listen();
    await daemon();
    const found = await expectRows(session, 3);
    expect(found.map(({ events }) => events.seq)).toEqual([1n, 2n, 3n]);
    // The new daemon does not continue on its own.
    await ended(session, "daemon_stopped");
    await hook("codex", "Stop", session);
    expect((await cli("sessions")).text).toContain("not tracked");
    expect(await rows(session)).toHaveLength(3);
  }, 60_000);

  it("withdrawal and logout discard what waits, and accounts never mix", async () => {
    const [a, b] = [fresh(), fresh()];
    await pair("first_owner");
    await daemon();
    for (const session of [a, b]) {
      await hook("codex", "SessionStart", session);
      await cli("track", session);
      await cli("share", session, "--yes");
      await expectRows(session, 1);
    }
    await unlisten();
    for (const session of [a, b]) await hook("codex", "Stop", session);
    expect((await cli("unshare", a)).text).toContain(
      "deleted what was not sent",
    );
    expect((await cli("logout")).text).toContain("could not be confirmed");
    await listen();

    await pair("second_owner");
    await hook("codex", "PreToolUse", b);
    expect((await cli("status")).text).toContain("Sharing: off");
    await cli("share", b, "--yes");
    const found = await expectRows(b, 2);
    const owners = found.map(({ devices }) => devices.userId);
    expect(new Set(owners).size).toBe(2);
    expect(found.map(({ events }) => events.seq)).toEqual([1n, 1n]);
    expect(await rows(a)).toHaveLength(1);
  }, 60_000);

  it("revoking in the browser stops delivery and closes the run", async () => {
    const session = fresh();
    await pair("revoker");
    await daemon();
    await hook("claude_code", "SessionStart", session);
    await cli("track", session);
    await cli("share", session, "--yes");
    const [row] = await expectRows(session, 1);
    await api
      .human("revoker")
      .devices.revoke.mutate({ deviceId: row?.devices.id ?? "" });
    await hook("claude_code", "Stop", session);
    await vi.waitFor(
      async () => {
        expect((await cli("status")).text).toMatch(
          /Sharing: paused, .*revoked/u,
        );
      },
      { timeout: 15_000 },
    );
    const doctor = await cli("doctor");
    expect(doctor.code).toBe(1);
    expect(doctor.text).toContain("needs attention");
    const found = await rows(session);
    expect(found).toHaveLength(1);
    expect(found[0]?.sessions.endReason).toBe("access_revoked");
  }, 60_000);
});
