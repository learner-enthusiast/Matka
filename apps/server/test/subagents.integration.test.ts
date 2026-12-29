import { randomUUID } from "node:crypto";
import type { DatabaseHandle } from "@matka/db";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { until } from "./helpers/device.ts";
import {
  buildHarness,
  disposableDatabase,
  postgresReady,
} from "./helpers/harness.ts";
import { connectAgent, nothing } from "./helpers/mcp.ts";
import { machine, type Machine } from "./helpers/machine.ts";

const ready = await postgresReady();

describe.runIf(ready)("subagents of a session", () => {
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

  async function setup() {
    const owner = `parents${String(++n)}`;
    const mine = await machine(harness, server.origin, owner);
    machines.push(mine);
    const api = harness.human(owner);
    const session = await mine.session("claude_code", "share");
    const sessionId = (await mine.runId(session)) ?? "";
    const hook = (event: string, changes: Record<string, unknown> = {}) =>
      mine.hook("claude_code", event, session, {
        tool_use_id: randomUUID(),
        ...changes,
      });
    const list = () => api.sessions.subagents.query({ sessionId });
    return { owner, api, sessionId, hook, list };
  }
  const child = (agent_id: string) => ({
    ...{ agent_id, agent_type: "general-purpose" },
  });
  const started = (agentId: string) => ({
    ...{ tool_name: "Agent", tool_input: { prompt: "SECRET" } },
    tool_response: { status: "completed", agentId, content: "SECRET" },
  });

  it("shows what the hooks said, and only to the owner", async () => {
    const { owner, api, sessionId, hook, list } = await setup();
    await hook("SubagentStart", child("one"));
    await hook("SubagentStart", child("two"));
    await hook("PostToolUse", { ...child("one"), ...started("two") });
    await hook("SubagentStop", { ...child("two"), agent_type: "my-secret" });
    await hook("SubagentStop", child("one"));
    await hook("PostToolUse", started("one"));
    // A side question of Claude Code itself.
    await hook("SubagentStop", { agent_id: "side", agent_type: "" });
    const found = await until(async () => {
      const now = await list().catch(() => undefined);
      return now?.helpers === 1 && now;
    }, "the helper");
    expect(found).toMatchObject({
      ...{ coverage: "nested", unclear: 0, more: false },
      items: [
        { id: "one", parent: "root", state: "finished" },
        { id: "two", parent: { id: "one" }, state: "finished" },
      ],
    });
    const { items } = await api.sessions.events.query({ sessionId, limit: 50 });
    expect(JSON.stringify([found, items])).not.toMatch(/secret/iu);
    // They are part of their session, not sessions of their own.
    const all = await api.sessions.list.query({ limit: 50 });
    expect(all.items).toHaveLength(1);

    const agent = await connectAgent(harness, owner, {
      scopes: ["matka:connection:read", "matka:events:read"],
    });
    expect((await agent.call("list_subagents", { sessionId })).data).toEqual(
      found,
    );
    const blind = await connectAgent(harness, owner, { access: nothing });
    expect((await blind.call("list_subagents", { sessionId })).error).toBe(
      "NOT_FOUND",
    );
    await expect(
      harness.human("stranger").sessions.subagents.query({ sessionId }),
    ).rejects.toMatchObject({ data: { code: "NOT_FOUND" } });
  });
});
