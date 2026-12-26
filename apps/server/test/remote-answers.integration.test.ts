import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import type { DatabaseHandle } from "@matka/db";
import type { InterventionDecision, InterventionView } from "@matka/protocol";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { until } from "./helpers/device.ts";
import {
  buildHarness,
  disposableDatabase,
  postgresReady,
} from "./helpers/harness.ts";
import {
  askInput,
  bash,
  machine,
  spoken,
  type Machine,
} from "./helpers/machine.ts";

/** The tests name only items that they waited for. */
type Items = [InterventionView, ...InterventionView[]];
const ready = await postgresReady();
const approve = { kind: "permission", action: "approve" } as const;
const deny = { kind: "permission", action: "deny" } as const;
const main = `${import.meta.dirname}/../../cli/dist/main.js`;

describe.runIf(ready)("answers from the dashboard to the agent", () => {
  let database: DatabaseHandle;
  let cleanup: () => Promise<void>;
  let harness: ReturnType<typeof buildHarness>;
  let server: Awaited<ReturnType<typeof harness.listen>>;
  let machines: Machine[] = [];
  let n = 0;
  beforeAll(async () => {
    ({ database, cleanup } = await disposableDatabase());
    harness = buildHarness(database);
    server = await harness.listen();
  });
  afterEach(async () => {
    await Promise.all(machines.map((one) => one.stop()));
    machines = [];
  });
  afterAll(async () => {
    await server.close();
    await cleanup();
  });
  async function setup(
    options: Parameters<typeof machine>[3] = {},
    owner = `person${String(++n)}`,
  ) {
    const mine = await machine(harness, server.origin, owner, options);
    machines.push(mine);
    const api = harness.human(owner);
    const open = (count = 1) =>
      until(async () => {
        const { items } = await api.interventions.list.query({});
        return items.length === count && (items as Items);
      }, "open questions");
    const answer = (
      { id, sessionId }: InterventionView,
      decision: InterventionDecision,
    ) => api.interventions.decide.mutate({ id, sessionId, decision });
    const state = async (id: string) =>
      (await api.interventions.get.query({ id })).state;
    const reaches = (id: string, wanted: string) =>
      until(async () => (await state(id)) === wanted, wanted);
    return { owner, mine, api, open, answer, state, reaches };
  }

  it.each(["claude_code", "codex"] as const)(
    "approves and denies for %s",
    async (agent) => {
      const { mine, open, answer, reaches } = await setup();
      const session = await mine.session(agent);
      for (const [decision, behavior] of [
        [approve, "allow"],
        [deny, "deny"],
      ] as const) {
        const asked = mine.ask(agent, session, bash("ls /home/person/x"));
        const [item] = await open();
        expect(item.request).toMatchObject({ detail: "ls ~/x" });
        await answer(item, decision);
        expect(spoken(await asked)?.behavior).toBe(behavior);
        await reaches(item.id, "handed_off");
      }
    },
  );

  it("passes typed text to the question that asked, unchanged", async () => {
    const { mine, open, answer, reaches } = await setup();
    const [a, b] = [await mine.session(), await mine.session()];
    const first = mine.ask("claude_code", a, askInput());
    const [one] = await open();
    const second = mine.ask("claude_code", b, askInput());
    const other = (await open(2)).find(({ id }) => id !== one.id);
    const text = '  "quoted" $(id) ünï 🟦\nsecond line ';
    // Answered in the opposite order.
    if (other) await answer(other, { kind: "question", answers: ["for b"] });
    expect(spoken(await second)?.updatedInput?.answers).toEqual({
      "Which color?": "for b",
    });
    await answer(one, { kind: "question", answers: [text] });
    expect(spoken(await first)?.updatedInput?.answers).toEqual({
      "Which color?": text,
    });
    await reaches(one.id, "handed_off");
  });

  it("sends a message to an idle Codex session only while it is loaded", async () => {
    const { mine, open, answer, reaches, api } = await setup();
    const [a, b] = [await mine.session("codex"), await mine.session("codex")];
    mine.codex.idle.add(a);
    await mine.hook("codex", "Stop", a);
    await mine.hook("codex", "Stop", b);
    const [item] = await open();
    expect(item).toMatchObject({
      agentSessionId: a,
      request: { kind: "reply" },
    });
    await answer(item, { kind: "reply", text: "go on" });
    await reaches(item.id, "handed_off");
    expect(mine.codex.sent).toEqual([{ threadId: a, text: "go on" }]);
    // A prompt typed in the terminal makes the offer pointless.
    await mine.hook("codex", "Stop", a);
    const [next] = await open();
    await mine.hook("codex", "UserPromptSubmit", a, { prompt: "local" });
    await reaches(next.id, "cancelled");
    expect((await api.interventions.get.query({ id: next.id })).reason).toBe(
      "answered_locally",
    );
    // It stopped being idle between the offer and the answer.
    await mine.hook("codex", "Stop", a);
    const [last] = await open();
    mine.codex.idle.clear();
    await answer(last, { kind: "reply", text: "too late" });
    await reaches(last.id, "not_delivered");
    expect(mine.codex.sent).toHaveLength(1);
  });

  it("asks nobody without consent for exactly that session", async () => {
    const { mine, api } = await setup();
    const sessions = [
      await mine.session("claude_code", "seen"),
      await mine.session("claude_code", "track"),
      await mine.session("claude_code", "share"),
    ];
    await mine.session("claude_code", "remote");
    for (const session of sessions) {
      const started = Date.now();
      expect(await mine.ask("claude_code", session)).toBeUndefined();
      expect(Date.now() - started).toBeLessThan(500);
    }
    expect(
      (await api.interventions.list.query({ scope: "all" })).items,
    ).toEqual([]);
    expect((await mine.status()).remote).toMatchObject({
      ...{ sessions: 1, waiting: 0, connection: "open" },
    });
  });

  it("keeps one connection, with no session, with many and after them", async () => {
    const { mine, open, answer } = await setup();
    const connected = async () =>
      (await mine.status()).remote.connection === "open";
    await until(connected);
    const { connectedAt } = (await mine.status()).link;
    expect(server.sockets.size()).toBe(1);
    const sessions = await Promise.all([
      mine.session(),
      mine.session("codex"),
      mine.session(),
    ]);
    const asked = sessions.map((session, index) =>
      mine.ask(index === 1 ? "codex" : "claude_code", session),
    );
    const items = await open(3);
    expect(server.sockets.size()).toBe(1);
    await Promise.all(items.map((item) => answer(item, deny)));
    expect((await Promise.all(asked)).map((t) => spoken(t)?.behavior)).toEqual([
      ...["deny", "deny", "deny"],
    ]);
    for (const session of sessions)
      await mine.client.request("untrack", { selector: { id: session } });
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect((await mine.status()).link).toMatchObject({
      ...{ state: "connected", connectedAt, reconnects: 0 },
    });
    expect(server.sockets.size()).toBe(1);
    await mine.stop();
    machines = machines.filter((one) => one !== mine);
    await until(() => server.sockets.size() === 0);
  });

  it("lets the terminal win and ignores the late answer", async () => {
    const { mine, open, answer, api } = await setup();
    const session = await mine.session();
    const command = bash("touch a");
    const asked = mine.ask("claude_code", session, command);
    const [item] = await open();
    // Another tool finishing says nothing about this question.
    await mine.hook("claude_code", "PostToolUse", session, {
      ...bash("touch b"),
      tool_use_id: randomUUID(),
    });
    expect(await open()).toHaveLength(1);
    await mine.hook("claude_code", "PostToolUse", session, {
      ...command,
      tool_use_id: randomUUID(),
    });
    expect(await asked).toBeUndefined();
    await open(0);
    expect(await answer(item, approve)).toMatchObject({ status: "cancelled" });
    expect((await api.interventions.get.query({ id: item.id })).reason).toBe(
      "answered_locally",
    );
  });

  it.each([
    ["untrack", "sharing_ended"],
    ["unshare", "sharing_ended"],
    ["unremote", "remote_off"],
  ] as const)("%s ends the wait at once", async (action, reason) => {
    const { mine, open, answer, api } = await setup();
    const session = await mine.session();
    const asked = mine.ask("claude_code", session);
    const [item] = await open();
    await mine.client.request(action, { selector: { id: session } });
    expect(await asked).toBeUndefined();
    await open(0);
    const view = await api.interventions.get.query({ id: item.id });
    expect(view).toMatchObject({ state: "cancelled", reason });
    expect(await answer(item, approve)).toMatchObject({ status: "cancelled" });
  });

  it("goes on without an answer when time runs out", async () => {
    const { mine, open, reaches } = await setup({ remote: { waitMs: 6_000 } });
    const session = await mine.session("codex");
    const asked = mine.ask("codex", session);
    const [item] = await open();
    expect(await asked).toBeUndefined();
    await until(async () => (await mine.status()).remote.waiting === 0);
    await reaches(item.id, "cancelled").catch(() =>
      reaches(item.id, "expired"),
    );
  }, 12_000);

  it("falls back when the server is gone, and recovers a stored answer", async () => {
    const { mine, open, answer, reaches } = await setup();
    const session = await mine.session();
    const asked = mine.ask("claude_code", session);
    const [item] = await open();
    const { port } = server;
    await server.close();
    // The answer is committed while the machine is cut off.
    await answer(item, approve);
    server = await harness.listen({}, port);
    expect(spoken(await asked)?.behavior).toBe("allow");
    await reaches(item.id, "handed_off");
    await server.close();
    const started = Date.now();
    expect(await mine.ask("claude_code", session)).toBeUndefined();
    expect(Date.now() - started).toBeLessThan(6_000);
    server = await harness.listen({}, port);
  }, 20_000);

  it("closes its questions when the daemon stops or access is revoked", async () => {
    const { mine, open, reaches, api } = await setup();
    const session = await mine.session();
    const asked = mine.ask("claude_code", session).catch(() => "failed");
    const [item] = await open();
    await mine.restart();
    expect(["failed", undefined]).toContain(await asked);
    await reaches(item.id, "cancelled");
    // Nothing is tracked after a restart, so nothing may ask again.
    expect(await mine.ask("claude_code", session)).toBeUndefined();

    const next = await mine.session();
    const waiting = mine.ask("claude_code", next);
    const [last] = await open();
    await api.devices.revoke.mutate({ deviceId: mine.deviceId });
    expect(await waiting).toBeUndefined();
    await reaches(last.id, "cancelled");
  });

  it("never gives the answer of one run to the next", async () => {
    const { mine, open, answer, state } = await setup();
    const session = await mine.session();
    const asked = mine.ask("claude_code", session);
    const [item] = await open();
    await mine.hook("claude_code", "SessionStart", session, {
      source: "resume",
    });
    expect(await asked).toBeUndefined();
    await answer(item, approve);
    expect(await mine.ask("claude_code", session)).toBeUndefined();
    // Whether the answer or the report about the end came first.
    await until(async () =>
      ["cancelled", "not_delivered"].includes(await state(item.id)),
    );
  });

  it("works through real hook processes, and notices one that is killed", async () => {
    const { mine, open, answer, api } = await setup();
    const session = await mine.session();
    const hook = () => {
      const child = spawn(
        process.execPath,
        [main, "hook", "claude_code", "PermissionRequest", "--home", mine.home],
        { env: { HOME: mine.home, PATH: "/usr/bin:/bin" } },
      );
      const input = {
        ...{ hook_event_name: "PermissionRequest", session_id: session },
        ...{ cwd: "/work", ...bash("API_TOKEN=abcdef123456 ./deploy") },
      };
      child.stdin.end(JSON.stringify(input));
      let stdout = "";
      child.stdout.on("data", (chunk) => (stdout += String(chunk)));
      const done = new Promise<{ code: number | null; stdout: string }>(
        (resolve) =>
          child.on("close", (code) => {
            resolve({ code, stdout });
          }),
      );
      return { child, done };
    };
    const first = hook();
    const [item] = await open();
    expect(item.request).toMatchObject({
      ...{ detail: "API_TOKEN=[hidden] ./deploy", hidden: true },
    });
    await answer(item, approve);
    const { code, stdout } = await first.done;
    expect(code).toBe(0);
    expect(spoken(stdout)).toEqual({ behavior: "allow" });

    const second = hook();
    const [next] = await open();
    second.child.kill("SIGTERM");
    await open(0);
    expect(await api.interventions.get.query({ id: next.id })).toMatchObject({
      ...{ state: "cancelled", reason: "receiver_gone" },
    });
  });
});
