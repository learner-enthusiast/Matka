import { randomUUID } from "node:crypto";
import type { DatabaseHandle } from "@matka/db";
import {
  agentKindSchema,
  type AgentKind,
  type SessionProgress,
} from "@matka/protocol";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  buildHarness,
  disposableDatabase,
  postgresReady,
} from "./helpers/harness.ts";
import { machine } from "./helpers/machine.ts";
import { connectAgent } from "./helpers/mcp.ts";

const soon = { timeout: 10_000, interval: 50 };
/** The agents' own words for the same moments. */
const names: Partial<Record<AgentKind, Record<string, string>>> = {
  cursor: {
    ...{ SessionStart: "sessionStart", UserPromptSubmit: "beforeSubmitPrompt" },
    ...{ PreToolUse: "preToolUse", PostToolUse: "postToolUse", Stop: "stop" },
  },
  antigravity: { UserPromptSubmit: "PreInvocation" },
  gemini: {
    ...{ UserPromptSubmit: "BeforeAgent", Stop: "AfterAgent" },
    ...{ PreToolUse: "BeforeTool", PostToolUse: "AfterTool" },
  },
};

describe.runIf(await postgresReady())("all agents on one machine", () => {
  let database: DatabaseHandle;
  let cleanup: () => Promise<void>;
  let api: ReturnType<typeof buildHarness>;
  let server: Awaited<ReturnType<typeof api.listen>>;
  beforeAll(async () => {
    ({ database, cleanup } = await disposableDatabase());
    api = buildHarness(database);
    server = await api.listen();
  });
  afterAll(async () => {
    await server.close();
    await cleanup();
  });

  it("keeps each session to itself, even with one ID for all", async () => {
    const own = await machine(api, server.origin, "mixed");
    const agents = agentKindSchema.options;
    // Only the agent tells these conversations apart.
    const id = randomUUID();
    const say = (agent: AgentKind, name: string, session = id) =>
      own.hook(agent, names[agent]?.[name] ?? name, session, {
        cwd: "/home/person/one-folder",
      });
    try {
      for (const agent of agents) {
        await say(agent, "SessionStart");
        // Another one of the same agent beside it, which nobody shares.
        await say(agent, "SessionStart", randomUUID());
        await own.client.request("track", { selector: { agent, id } });
        await own.client.request("share", {
          ...{ selector: { agent, id }, destination: own.destination },
        });
      }
      await Promise.all(
        agents.map(async (agent) => {
          await say(agent, "UserPromptSubmit");
          await say(agent, "PreToolUse");
          await say(agent, "PostToolUse");
          await say(agent, "Stop");
        }),
      );
      await own.restart();
      const person = api.human("mixed");
      const list = () => person.sessions.list.query({});
      await vi.waitFor(async () => {
        const { items: sessions } = await list();
        expect(sessions.map(({ agent }) => agent).sort()).toEqual(
          [...agents].sort(),
        );
        for (const { status } of sessions) expect(status).toBe("idle");
      }, soon);
      const { items: sessions } = await list();
      expect(new Set(sessions.map(({ id: one }) => one)).size).toBe(
        agents.length,
      );
      const supervisor = await connectAgent(api, "mixed");
      for (const { id: sessionId, agent, agentSessionId } of sessions) {
        expect(agentSessionId).toBe(id);
        const { data: progress } = await supervisor.call<SessionProgress>(
          "get_session_summary",
          { sessionId },
        );
        expect(progress?.tools).toEqual([
          {
            ...{ category: "shell", started: 1, finished: 1 },
            failed: ["claude_code", "cursor"].includes(agent) ? 0 : null,
          },
        ]);
        const follows = !["claude_code", "codex"].includes(agent);
        if (follows)
          expect(progress?.capabilities).toEqual({
            ...{ permission: true, prompt: true },
            ...{ question: false, idleMessage: false },
          });
      }
      // One filter, one agent.
      const { items: only } = await person.sessions.list.query({
        agent: "gemini",
      });
      expect(only.map(({ agent }) => agent)).toEqual(["gemini"]);
    } finally {
      await own.stop();
    }
  });

  it("refuses remote answers for sessions that Matka does not host", async () => {
    const own = await machine(api, server.origin, "refused");
    try {
      for (const agent of [
        "grok",
        "cursor",
        "copilot",
        "antigravity",
        "gemini",
      ] as const) {
        const id = randomUUID();
        await own.hook(
          agent,
          names[agent]?.["SessionStart"] ?? "SessionStart",
          id,
        );
        const selector = { agent, id };
        await own.client.request("track", { selector });
        await own.client.request("share", {
          ...{ selector, destination: own.destination },
        });
        for (const prompts of [false, true])
          await expect(
            own.client.request("remote", {
              ...{ selector, destination: own.destination },
              ...(prompts ? { prompts } : {}),
            }),
          ).rejects.toMatchObject({ code: "not_hosted" });
      }
    } finally {
      await own.stop();
    }
  });
});
