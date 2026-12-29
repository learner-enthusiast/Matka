import { randomUUID } from "node:crypto";
import type { DatabaseHandle } from "@matka/db";
import { eq, schema, sql } from "@matka/db/testing";
import {
  readScopes,
  type LaunchInput,
  type LaunchOffer,
  type LaunchOutput,
} from "@matka/protocol";
import { errorCode } from "@matka/trpc/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { device, until } from "./helpers/device.ts";
import {
  buildHarness,
  disposableDatabase,
  postgresReady,
} from "./helpers/harness.ts";
import { linkSocket } from "./helpers/link.ts";
import { connectAgent } from "./helpers/mcp.ts";

const ready = await postgresReady();
const RUNTIME = "0123456789abcdef";
const { deviceCommands } = schema;

describe.runIf(ready)("requests to start agents", () => {
  let database: DatabaseHandle;
  let cleanup: () => Promise<void>;
  let harness: ReturnType<typeof buildHarness>;
  let server: Awaited<ReturnType<typeof harness.listen>>;
  let people = 0;
  beforeAll(async () => {
    ({ database, cleanup } = await disposableDatabase());
    harness = buildHarness(database);
    server = await harness.listen({ receiptMs: 150 });
  });
  afterAll(async () => {
    await server.close();
    await cleanup();
  });

  const offerOf = (changes: Partial<LaunchOffer> = {}): LaunchOffer => ({
    policy: randomUUID(),
    agents: [
      {
        ...{ agent: "claude_code", runtime: RUNTIME, version: "2.1.358" },
        ...{
          state: "ready",
          modes: ["plan"],
          models: null,
          efforts: [],
          savesModel: false,
        },
        needsPrompt: { start: false, resume: false },
      },
      {
        ...{ agent: "codex", runtime: RUNTIME, version: "0.180.0" },
        ...{
          state: "ready",
          modes: [],
          models: null,
          efforts: [],
          savesModel: false,
        },
        needsPrompt: { start: true, resume: true },
      },
      {
        ...{ agent: "gemini", runtime: RUNTIME, version: null },
        ...{
          state: "missing",
          modes: [],
          models: null,
          efforts: [],
          savesModel: false,
        },
        needsPrompt: { start: false, resume: false },
      },
    ],
    projects: [{ id: randomUUID(), name: "app" }],
    ...{ answers: false, conversations: null, limit: 4, running: [] },
    using: [],
    ...changes,
  });
  async function world(offer: LaunchOffer | null = offerOf()) {
    const owner = `launcher${String(++people)}`;
    const mine = await device(harness, owner);
    const link = await linkSocket(server.origin, mine.token);
    if (offer) await link.call("offer", { v: 1, offer });
    const api = harness.human(owner).launches;
    const { deviceId } = mine;
    const input = (
      changes: object = {},
      idempotencyKey: string = randomUUID(),
    ) =>
      ({
        ...{ deviceId, idempotencyKey },
        request: {
          ...{ type: "start", agent: "claude_code", runtime: RUNTIME },
          ...{ policy: offer?.policy ?? randomUUID() },
          projectId: offer?.projects[0]?.id ?? randomUUID(),
          ...changes,
        },
      }) as LaunchInput;
    const deliveries = () =>
      link.frames.flatMap((frame) =>
        frame.type === "launch" ? [frame.command] : [],
      );
    /** Each once. The server sends one again until the machine has it. */
    const launches = () => [
      ...new Map(deliveries().map((one) => [one.commandId, one])).values(),
    ];
    const report = (id: string, outcome: string, more = {}) =>
      link.call("launched", { ...{ v: 1, id, outcome }, ...more });
    const row = async (id: string) =>
      (
        await database.db
          .select()
          .from(deviceCommands)
          .where(eq(deviceCommands.id, id))
      )[0];
    return {
      ...{ owner, mine, link, api, input, launches, deliveries },
      ...{ report, row, offer },
    };
  }
  const refusal = async (promise: Promise<unknown>) => {
    const error: unknown = await promise.then(
      () => undefined,
      (cause: unknown) => cause,
    );
    return [errorCode(error), error instanceof Error ? error.message : ""];
  };

  it("goes from a request to a session and keeps no message", async () => {
    const { mine, api, input, launches, report, row, link } = await world();
    const { launch, status } = await api.request.mutate(
      input({ prompt: "fix the tests", mode: "plan" }),
    );
    expect(status).toBe("recorded");
    expect(launch).toMatchObject({
      ...{ state: "requested", kind: "start", project: "app" },
      ...{ prompt: "waiting", sessionId: null, byConnection: false },
    });
    const command = await until(() => launches()[0], "launch");
    expect(command).toMatchObject({
      commandId: launch.id,
      request: { type: "start", prompt: "fix the tests", mode: "plan" },
    });
    expect(command.validForMs).toBeLessThanOrEqual(60_000);
    expect(await report(launch.id, "received")).toEqual({ status: "recorded" });
    expect((await row(launch.id))?.request).toBeNull();
    await report(launch.id, "starting");
    await report(launch.id, "unconfirmed");
    // The first events of the session are still on their way.
    const running = { runId: randomUUID(), prompt: "waiting" };
    expect(await report(launch.id, "running", running)).toEqual({
      status: "unknown_run",
    });
    const runId = await mine.run();
    await report(launch.id, "running", { runId, prompt: "waiting" });
    await report(launch.id, "running", { runId, prompt: "applied" });
    // Late and repeated reports lead nowhere back.
    await report(launch.id, "starting");
    await report(launch.id, "running", { runId, prompt: "applied" });
    expect(await api.get.query({ id: launch.id })).toMatchObject({
      ...{ state: "running", sessionId: runId, prompt: "applied" },
    });
    expect(JSON.stringify(await row(launch.id))).not.toContain("fix the");
    expect(harness.logs.lines.join("\n")).not.toContain("fix the tests");
    link.close();
  });

  it("gives one receipt for one key, and refuses another request for it", async () => {
    const { api, input, launches, link } = await world();
    const key = randomUUID();
    const wanted = input({}, key);
    const all = await Promise.all(
      Array.from({ length: 5 }, () => api.request.mutate(wanted)),
    );
    expect(new Set(all.map(({ launch }) => launch.id)).size).toBe(1);
    expect(all.filter(({ status }) => status === "recorded")).toHaveLength(1);
    expect(
      await refusal(api.request.mutate(input({ mode: "plan" }, key))),
    ).toEqual(["CONFLICT", "This key was used for another request"]);
    await until(() => launches().length, "launch");
    expect(launches()).toHaveLength(1);
    link.close();
    // The receipt is still there when the machine is not.
    await until(async () => {
      const { launch } = await api.request.mutate(wanted);
      return !launch.machineConnected;
    });
  });

  it("refuses what the machine does not offer, and stores nothing", async () => {
    const { api, input, link, mine } = await world();
    const sessionId = await mine.run("codex");
    for (const [changes, words] of [
      [{ policy: randomUUID() }, "allows has changed"],
      [{ runtime: "f".repeat(16) }, "agent has changed"],
      [{ projectId: randomUUID() }, "folder is not allowed"],
      [{ agent: "gemini" }, "agent has changed"],
      [{ agent: "grok" }, "does not have it"],
      [{ agent: "codex" }, "needs a first message"],
      [{ agent: "codex", prompt: "x", mode: "plan" }, "not have that mode"],
      [
        {
          ...{ type: "resume", sessionId },
          ...{ agent: undefined, projectId: undefined },
        },
        "needs a first message",
      ],
      [
        {
          ...{ type: "stop", launchId: randomUUID(), agent: undefined },
          ...{ policy: undefined, runtime: undefined, projectId: undefined },
        },
        "",
      ],
    ] as const) {
      const { idempotencyKey, deviceId, request } = input(changes);
      const clean = Object.fromEntries(
        Object.entries(request).filter(([, value]) => value !== undefined),
      ) as LaunchInput["request"];
      const [code, message] = await refusal(
        api.request.mutate({ idempotencyKey, deviceId, request: clean }),
      );
      expect(code, words).toBe(words ? "CONFLICT" : "NOT_FOUND");
      expect(message).toContain(words);
    }
    expect((await api.list.query({})).items).toEqual([]);
    // Nothing that is not data ever gets in.
    for (const changes of [
      ...[
        { path: "/etc" },
        { args: ["--yolo"] },
        { mode: "bypassPermissions" },
      ],
      ...[{ prompt: "/clear" }, { prompt: " !rm" }, { prompt: "$matka stop" }],
      ...[{ prompt: "\u0003" }, { env: {} }, { prompt: "ü".repeat(4_001) }],
      { prompt: "漢".repeat(3_000) },
    ])
      expect(
        (await refusal(api.request.mutate(input(changes))))[0],
        JSON.stringify(changes).slice(0, 60),
      ).toBe("BAD_REQUEST");
    link.close();
  });

  it("needs a connected machine whose owner allows it", async () => {
    const off = await world(null);
    expect((await off.api.targets.query()).items).toEqual([]);
    expect(await refusal(off.api.request.mutate(off.input()))).toEqual([
      ...["CONFLICT", "This machine does not allow starting agents"],
    ]);
    const on = await world();
    expect((await on.api.targets.query()).items).toHaveLength(1);
    await on.link.call("offer", { v: 1, offer: null });
    expect((await on.api.targets.query()).items).toEqual([]);
    await on.link.call("offer", { v: 1, offer: on.offer });
    on.link.close();
    await until(async () => !(await on.api.targets.query()).items.length);
    expect((await refusal(on.api.request.mutate(on.input())))[1]).toBe(
      "This machine is not connected",
    );
  });

  it("hides everything from other people", async () => {
    const [a, b] = [await world(), await world()];
    const { launch } = await a.api.request.mutate(a.input());
    for (const attempt of [
      () => b.api.get.query({ id: launch.id }),
      () => b.api.cancel.mutate({ id: launch.id }),
      () => b.api.request.mutate(a.input()),
      async () => b.api.controls.query({ sessionId: await a.mine.run() }),
    ])
      expect((await refusal(attempt()))[0]).toBe("NOT_FOUND");
    // Another machine cannot claim or report it either.
    expect(await b.report(launch.id, "received")).toEqual({
      status: "unknown",
    });
    const foreign = { runId: await b.mine.run(), prompt: "none" };
    await a.report(launch.id, "received");
    expect(await a.report(launch.id, "running", foreign)).toEqual({
      status: "unknown_run",
    });
    // A session of another agent proves nothing.
    const other = { runId: await a.mine.run("codex"), prompt: "none" };
    expect(await a.report(launch.id, "running", other)).toEqual({
      status: "unknown",
    });
    for (const one of [a, b]) one.link.close();
  });

  it("lets either the claim or the withdrawal win, never both", async () => {
    const { api, input, report, link } = await world();
    for (let round = 0; round < 4; round++) {
      const { launch } = await api.request.mutate(input());
      const [claim, cancel] = await Promise.all([
        report(launch.id, "received"),
        api.cancel.mutate({ id: launch.id }).then(
          () => "cancelled",
          () => "refused",
        ),
      ]);
      expect([claim["status"], cancel]).toEqual(
        cancel === "cancelled"
          ? ["closed", "cancelled"]
          : ["recorded", "refused"],
      );
      if (cancel === "refused")
        await report(launch.id, "failed", { reason: "start_failed" });
    }
    link.close();
  });

  it("repeats a lost delivery, but nothing that expired", async () => {
    const { api, input, deliveries, report, row, link } = await world();
    const { launch } = await api.request.mutate(input());
    const same = () =>
      deliveries().filter(({ commandId }) => commandId === launch.id);
    await until(() => same().length >= 2, "second delivery");
    expect(new Set(same().map(({ deliveryId }) => deliveryId)).size).toBe(
      same().length,
    );
    await database.db
      .update(deviceCommands)
      .set({
        createdAt: sql`now() - interval '2 minutes'`,
        expiresAt: sql`now() - interval '1 minute'`,
      })
      .where(eq(deviceCommands.id, launch.id));
    expect((await api.get.query({ id: launch.id })).state).toBe("expired");
    expect(await report(launch.id, "received")).toEqual({ status: "closed" });
    await harness.auth.launches.expireDue();
    expect(await row(launch.id)).toMatchObject({
      ...{ state: "expired", request: null },
    });
    link.close();
  });

  it("calls silence uncertain, until there is better evidence", async () => {
    const { api, input, report, link, mine } = await world();
    const { launch } = await api.request.mutate(input());
    await report(launch.id, "received");
    await report(launch.id, "starting");
    await database.db
      .update(deviceCommands)
      .set({ updatedAt: sql`now() - interval '1 hour'` })
      .where(eq(deviceCommands.id, launch.id));
    await harness.auth.launches.expireDue();
    const state = async () => (await api.get.query({ id: launch.id })).state;
    expect(await state()).toBe("uncertain");
    const runId = await mine.run();
    await report(launch.id, "running", { runId, prompt: "none" });
    expect(await state()).toBe("running");
    link.close();
  });

  it("ends with the access of the machine", async () => {
    const { owner, api, input, report, mine, link } = await world();
    const { launch: first } = await api.request.mutate(input());
    await report(first.id, "received");
    const { launch: second } = await api.request.mutate(input());
    await harness
      .human(owner)
      .devices.revoke.mutate({ deviceId: mine.deviceId });
    await until(() => link.closed(), "closed");
    expect(await api.get.query({ id: first.id })).toMatchObject({
      ...{ state: "uncertain", reason: "access_revoked" },
    });
    expect(await api.get.query({ id: second.id })).toMatchObject({
      ...{ state: "cancelled", reason: "access_revoked" },
    });
    expect((await api.targets.query()).items).toEqual([]);
  });

  it("bounds how many wait for one machine", async () => {
    const { api, input, link } = await world();
    for (let n = 0; n < 5; n++) await api.request.mutate(input());
    expect((await refusal(api.request.mutate(input())))[1]).toBe(
      "This machine is still busy with other requests",
    );
    const full = await world(offerOf({ limit: 1, running: [randomUUID()] }));
    expect((await refusal(full.api.request.mutate(full.input())))[1]).toBe(
      "As many agents run there as the machine allows",
    );
    for (const one of [link, full.link]) one.close();
  });

  it("takes a model as a name, and never as an option", async () => {
    const { input, api, launches, link } = await world();
    const one = input();
    const wanted = (model: string) => ({
      ...{ deviceId: one.deviceId, idempotencyKey: randomUUID() },
      request: { ...one.request, model } as LaunchInput["request"],
    });
    for (const model of ["--yolo", "a b", "$(id)", "a;b", "", "a\nb"])
      await expect(api.request.mutate(wanted(model))).rejects.toThrow();
    const { launch } = await api.request.mutate(wanted("claude-opus-5[1m]"));
    const sent = await until(
      () => launches().find(({ commandId }) => commandId === launch.id),
      "launch",
    );
    expect(sent.request).toMatchObject({ model: "claude-opus-5[1m]" });
    for (const effort of ['high"', "a b", "--max", "HIGH", ""])
      await expect(
        api.request.mutate({
          ...{ ...one, idempotencyKey: randomUUID() },
          request: { ...one.request, effort } as LaunchInput["request"],
        }),
      ).rejects.toThrow();
    link.close();
  });

  it("offers to resume and stop only what that machine can", async () => {
    const { api, input, report, link, mine, offer, launches } = await world();
    const sessionId = await mine.run();
    const controls = () => api.controls.query({ sessionId });
    expect(await controls()).toEqual({
      stop: null,
      resume: null,
      change: null,
    });
    const { launch } = await api.request.mutate(input());
    await report(launch.id, "received");
    await report(launch.id, "running", { runId: sessionId, prompt: "none" });
    await link.call("offer", {
      v: 1,
      offer: { ...offer, running: [launch.id] },
    });
    expect(await controls()).toMatchObject({
      ...{ stop: launch.id, resume: null },
      change: { agent: "claude_code", policy: offer?.policy },
    });
    const { launch: stop } = await api.request.mutate({
      ...{ deviceId: mine.deviceId, idempotencyKey: randomUUID() },
      request: { type: "stop", launchId: launch.id },
    });
    expect(stop).toMatchObject({ kind: "stop", sessionId });
    await until(
      () => launches().find(({ commandId }) => commandId === stop.id),
      "stop",
    );
    await report(stop.id, "received");
    await report(stop.id, "stopped");
    await mine.end(sessionId, "session_ended");
    await link.call("offer", { v: 1, offer });
    const { stop: none, resume } = await controls();
    expect(none).toBeNull();
    expect(resume).toMatchObject({ agent: "claude_code", runtime: RUNTIME });
    const { launch: again } = await api.request.mutate({
      ...{ deviceId: mine.deviceId, idempotencyKey: randomUUID() },
      request: {
        ...{ type: "resume", sessionId, runtime: RUNTIME },
        policy: resume?.policy ?? "",
      },
    });
    const command = await until(
      () => launches().find(({ commandId }) => commandId === again.id),
      "resume",
    );
    expect(command.request).toMatchObject({ type: "resume", runId: sessionId });
    // It has to go on in exactly this session.
    await report(again.id, "received");
    const wrong = { runId: await mine.run(), prompt: "none" };
    expect(await report(again.id, "running", wrong)).toEqual({
      status: "unknown",
    });
    link.close();
  });

  it("sends nothing to a machine that never offered anything", async () => {
    const { owner, link, offer, launches } = await world();
    const { api, input } = { api: harness.human(owner).launches, input: null };
    expect(input).toBeNull();
    const { items } = await api.targets.query();
    // The same machine with an older program takes its place.
    const target = items[0];
    link.close();
    await until(async () => !(await api.targets.query()).items.length);
    expect(target?.offer).toEqual(offer);
    expect(launches()).toEqual([]);
  });

  describe("for connected agents", () => {
    const read = ["matka:connection:read", "matka:sessions:read"] as const;
    const all = [
      ...read,
      ...(["matka:agents:read", "matka:agents:start"] as const),
      "matka:agents:stop",
    ] as const;
    const toolsOf = async (agent: Awaited<ReturnType<typeof connectAgent>>) =>
      (await agent.client.listTools()).tools.map(({ name }) => name);
    const changing = ["start_agent", "resume_session", "stop_agent"];

    it("need permissions that no connection has by itself", async () => {
      const { owner, api, link } = await world();
      const agent = await connectAgent(harness, owner, {
        scopes: [...readScopes],
      });
      const names = await toolsOf(agent);
      for (const name of [...changing, "list_launch_targets", "run_command"])
        expect(names).not.toContain(name);
      expect((await api.list.query({})).items).toEqual([]);
      link.close();
    });

    it("start only where later sessions are theirs, once for a key", async () => {
      const { owner, mine, link, api, launches, report, row, offer } =
        await world();
      const { deviceId } = mine;
      const grant = (futureRuns: boolean) => ({
        ...{ allDevices: false, sessionIds: [] },
        devices: [{ deviceId, futureRuns }],
      });
      const input = {
        ...{ deviceId, agent: "claude_code", runtime: RUNTIME },
        ...{ policy: offer?.policy, projectId: offer?.projects[0]?.id },
        ...{ idempotencyKey: randomUUID(), prompt: "fix the tests" },
      };
      const past = await connectAgent(harness, owner, {
        ...{ scopes: [...all], access: grant(false) },
      });
      expect((await past.call("list_launch_targets")).data).toEqual({
        items: [],
      });
      expect((await past.call("start_agent", input)).error).toBe("NOT_FOUND");
      expect((await api.list.query({})).items).toEqual([]);

      const agent = await connectAgent(harness, owner, {
        ...{ scopes: [...all], access: grant(true) },
      });
      expect((await agent.call("list_launch_targets")).data).toMatchObject({
        items: [{ machine: { id: deviceId }, offer: { conversations: null } }],
      });
      const { data } = await agent.call<LaunchOutput>("start_agent", input);
      const id = data?.launch.id ?? "";
      expect(data).toMatchObject({
        status: "recorded",
        launch: { state: "requested", byConnection: true },
      });
      expect((await agent.call("start_agent", input)).data).toMatchObject({
        ...{ status: "repeated", launch: { id } },
      });
      // Neither the person nor another connection gets this receipt by the key.
      const second = await connectAgent(harness, owner, { scopes: [...all] });
      expect((await second.call("start_agent", input)).error).toBe("CONFLICT");
      expect((await second.call("get_launch", { launchId: id })).error).toBe(
        "NOT_FOUND",
      );
      await until(() => launches().length === 1, "one launch");
      await report(id, "received");
      const runId = await mine.run();
      await report(id, "running", { runId, prompt: "applied" });
      expect(
        (await agent.call("get_launch", { launchId: id })).data,
      ).toMatchObject({ state: "running", sessionId: runId });
      expect((await row(id))?.connectionId).toBe(agent.connection.id);

      // Only the one that started it can stop it, and the person.
      const next = offerOf({ running: [id] });
      await link.call("offer", { v: 1, offer: next });
      const stop = { launchId: id, idempotencyKey: randomUUID() };
      expect((await second.call("stop_agent", stop)).error).toBe("NOT_FOUND");
      const hidden = await second.call("get_session_controls", {
        sessionId: runId,
      });
      expect(hidden.data).toMatchObject({ stop: null });
      // Another model needs a new start, which is not a connection's to ask.
      const own = await agent.call("get_session_controls", {
        sessionId: runId,
      });
      expect(own.data).toMatchObject({ stop: id, change: null });
      expect(
        (
          await agent.call("resume_session", {
            ...{ sessionId: runId, runtime: RUNTIME, policy: next.policy },
            ...{ idempotencyKey: randomUUID(), replaces: id },
          })
        ).error,
      ).toBe("INVALID_ARGUMENTS");
      expect((await agent.call("stop_agent", stop)).data).toMatchObject({
        launch: { kind: "stop" },
      });
      await until(() => launches().length === 2, "the stop");
      link.close();
    });

    it("are refused after their access ended, and leave a record", async () => {
      const { owner, mine, link, api, launches, offer } = await world();
      const agent = await connectAgent(harness, owner, { scopes: [...all] });
      const wanted = {
        ...{ deviceId: mine.deviceId, agent: "claude_code" },
        ...{ runtime: RUNTIME, projectId: offer?.projects[0]?.id },
      };
      expect(
        await agent.call("start_agent", {
          ...{ ...wanted, policy: randomUUID(), idempotencyKey: randomUUID() },
        }),
      ).toMatchObject({ error: "CONFLICT" });
      // There is no place for a path, an argument or a program.
      expect(
        await agent.call("start_agent", {
          ...{ ...wanted, policy: offer?.policy, idempotencyKey: randomUUID() },
          args: ["--yolo"],
        }),
      ).toMatchObject({ error: "INVALID_ARGUMENTS" });
      const { connections } = harness.human(owner);
      const audit = await connections.audit.query({ limit: 25 });
      expect(audit.items).toMatchObject([
        { action: "start", outcome: "conflict" },
        { action: "connect" },
      ]);
      await connections.revoke.mutate({ connectionId: agent.connection.id });
      await expect(
        agent.call("start_agent", {
          ...{ ...wanted, policy: offer?.policy, idempotencyKey: randomUUID() },
        }),
      ).rejects.toThrow();
      expect(launches()).toEqual([]);
      expect((await api.list.query({})).items).toEqual([]);
      link.close();
    });
  });
});
