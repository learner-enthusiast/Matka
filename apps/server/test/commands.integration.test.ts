import type { DatabaseHandle } from "@matka/db";
import type { AgentKind, InterventionDecision } from "@matka/protocol";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { until } from "./helpers/device.ts";
import { connectAgent } from "./helpers/mcp.ts";
import {
  buildHarness,
  disposableDatabase,
  postgresReady,
} from "./helpers/harness.ts";
import { machine, type Machine } from "./helpers/machine.ts";

const compact = { kind: "command", command: "compact" } as const;

describe.runIf(await postgresReady())("commands of the agent itself", () => {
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
    await Promise.all(machines.splice(0).map((one) => one.stop()));
    machines = [];
  });
  afterAll(async () => {
    await server.close();
    await cleanup();
  });

  async function setup(
    level: "prompts" | "commands" = "commands",
    agent: AgentKind = "codex",
  ) {
    const owner = `commands${String(++n)}`;
    const mine = await machine(harness, server.origin, owner);
    machines.push(mine);
    const api = harness.human(owner);
    const session = await mine.session(agent, level);
    mine.codex.idle.add(session);
    const sessionId = (await mine.runId(session)) ?? "";
    const summary = () => api.sessions.get.query({ sessionId });
    const place = (not?: string) =>
      until(async () => {
        // Its first events may still be on their way.
        const { promptInputId } = await summary().catch(() => ({
          promptInputId: null,
        }));
        return promptInputId !== not && promptInputId;
      }, "a place");
    const decide = (id: string, decision: InterventionDecision) =>
      api.interventions.decide.mutate({ id, sessionId, decision });
    const view = (id: string) => api.interventions.get.query({ id });
    const reaches = (id: string, state: string) =>
      until(async () => {
        const one = await view(id);
        return one.state === state && one;
      }, state);
    return {
      ...{ owner, mine, api, session, sessionId, summary, place },
      ...{ decide, view, reaches },
    };
  }

  it("run once in this very session, by a typed call and not as text", async () => {
    const one = await setup();
    const { mine, session, place, decide, reaches, api } = one;
    const id = await place();
    expect((await one.summary()).commands).toEqual(["compact", "review"]);
    expect((await decide(id, compact)).status).toBe("recorded");
    // The same again, for example after a lost answer.
    expect((await decide(id, compact)).status).toBe("repeated");
    expect(
      (await decide(id, { kind: "command", command: "review" })).status,
    ).toBe("already_answered");
    await reaches(id, "handed_off");
    expect(mine.codex.ran).toEqual([{ threadId: session, command: "compact" }]);
    expect(mine.codex.sent).toEqual([]);
    // Text that looks like one stays text.
    const next = await place(id);
    await decide(next, { kind: "prompt", text: "/compact" });
    await reaches(next, "handed_off");
    expect(mine.codex.ran).toHaveLength(1);
    expect(mine.codex.sent).toEqual([{ threadId: session, text: "/compact" }]);
    const { items } = await api.interventions.audit.query({});
    expect(
      items.find(
        ({ action, interventionId }) =>
          action === "answered" && interventionId === id,
      ),
    ).toMatchObject({ command: "compact", outcome: null });
  });

  it("need their own consent", async () => {
    const { mine, session, summary, place, decide } = await setup("prompts");
    const id = await place();
    expect((await summary()).commands).toEqual([]);
    await expect(decide(id, compact)).rejects.toThrow();
    await mine.client.request("remote", {
      selector: { agent: "codex", id: session },
      ...{ destination: mine.destination, prompts: true, commands: true },
    });
    // The place without them stays, but the next one counts.
    const next = await place(id);
    expect((await summary()).commands).toEqual(["compact", "review"]);
    expect((await decide(next, compact)).status).toBe("recorded");
    await until(() => Promise.resolve(mine.codex.ran.length === 1));
  });

  it("are not offered for an agent that Matka cannot give them to", async () => {
    const { mine, session, sessionId, summary, place, decide } = await setup(
      "commands",
      "claude_code",
    );
    const id = await place();
    expect((await summary()).commands).toEqual([]);
    await expect(decide(id, compact)).rejects.toThrow();
    const { sessions } = await mine.client.request("sessions", {});
    expect(sessions.find((each) => each.sessionId === session)).toMatchObject({
      prompts: true,
    });
    expect(sessions[0]?.commands).toBeUndefined();
    // Nor when a machine claims it.
    const { status } = await fetch(`${server.origin}/v1/interventions`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${mine.token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        ...{ v: 1, id: crypto.randomUUID(), runId: sessionId },
        request: { kind: "prompt", commands: ["compact"] },
        ttlSeconds: 60,
      }),
    });
    expect(status).toBe(409);
  });

  it("run now or never, when the session is busy", async () => {
    const { mine, session, place, decide, reaches } = await setup();
    mine.codex.idle.delete(session);
    const id = await place();
    await decide(id, compact);
    const view = await reaches(id, "not_delivered");
    expect(view.reason).toBe("busy");
    mine.codex.idle.add(session);
    await new Promise((resolve) => setTimeout(resolve, 1_000));
    expect(mine.codex.ran).toEqual([]);
  }, 15_000);

  it("are not run by a machine that comes back later", async () => {
    const { mine, place, decide, reaches } = await setup();
    const id = await place();
    // Committed a minute ago, while nobody was there to take it.
    await database.pool.query(
      "UPDATE pending_inputs SET status = 'answered', created_at = now() - interval '62 seconds', answered_at = now() - interval '61 seconds', answer = $2, responder_type = 'human', answered_via = 'web', answered_by_user_id = (SELECT user_id FROM devices WHERE id = $3) WHERE id = $1",
      [
        id,
        JSON.stringify({
          ...{ decision: "answered", metadata: { decision: compact } },
        }),
        mine.deviceId,
      ],
    );
    await mine.restart();
    await reaches(id, "not_delivered");
    expect(mine.codex.ran).toEqual([]);
    expect((await decide(id, compact)).status).toBe("repeated");
  }, 15_000);

  it("say so when nobody can know whether it ran", async () => {
    const { mine, place, decide, reaches } = await setup();
    mine.codex.result = "uncertain";
    const id = await place();
    await decide(id, compact);
    await reaches(id, "uncertain");
    mine.codex.result = "unavailable";
    const next = await place(id);
    await decide(next, compact);
    expect((await reaches(next, "not_delivered")).reason).toBe("busy");
    expect(mine.codex.ran).toEqual([]);
  });

  it("are not for other people or connected agents", async () => {
    const { owner, mine, place, sessionId } = await setup();
    const id = await place();
    const input = { id, sessionId, decision: compact };
    await expect(
      harness.human("stranger").interventions.decide.mutate(input),
    ).rejects.toThrow();
    // What it sends is text, whatever it looks like.
    const agent = await connectAgent(harness, owner);
    const { data } = await agent.call("send_prompt", {
      ...{ inputId: id, sessionId, text: "/compact" },
    });
    expect(data).toBeDefined();
    await until(() => Promise.resolve(mine.codex.sent.length === 1));
    expect(mine.codex.ran).toEqual([]);
  });

  it("are run by a connected agent only with their own permission", async () => {
    const { mine, owner, sessionId, place } = await setup();
    const command = { sessionId, command: "compact" };
    const scopes = [
      ...(["matka:connection:read", "matka:sessions:read"] as const),
      ...(["matka:prompts:send", "matka:inputs:reply"] as const),
    ];
    const other = await connectAgent(harness, owner, { scopes });
    const { tools } = await other.client.listTools();
    expect(tools.map(({ name }) => name)).not.toContain("run_command");
    const agent = await connectAgent(harness, owner, {
      scopes: [...scopes, "matka:commands:run"],
    });
    const inputId = await place();
    expect(
      (await agent.call("run_command", { ...command, inputId, command: "new" }))
        .error,
    ).toBe("INVALID_ARGUMENTS");
    expect(mine.codex.ran).toEqual([]);
    const { data } = await agent.call("run_command", { ...command, inputId });
    expect(data).toMatchObject({ status: "recorded" });
    await until(() => Promise.resolve(mine.codex.ran.length === 1));
    // The same call again runs nothing twice.
    await agent.call("run_command", { ...command, inputId });
    expect(mine.codex.ran).toHaveLength(1);
  });
});
