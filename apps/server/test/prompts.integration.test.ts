import { schema, type DatabaseHandle } from "@matka/db";
import type { AgentKind, DecideOutput, SessionSummary } from "@matka/protocol";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { until } from "./helpers/device.ts";
import { allScopes, connectAgent, nothing } from "./helpers/mcp.ts";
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

const ready = await postgresReady();
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** What Claude Code reads from the hook, without what surrounds the text. */
const given = (text: string | undefined) => {
  if (!text) return undefined;
  const { hookSpecificOutput: out, systemMessage } = JSON.parse(text) as {
    systemMessage: string;
    hookSpecificOutput: { hookEventName: string; additionalContext: string };
  };
  return {
    event: out.hookEventName,
    text: out.additionalContext.split("\n\n").slice(1).join("\n\n"),
    shown: systemMessage,
  };
};

describe.runIf(ready)("messages that no agent asked for", () => {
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

  async function setup(owner = `steers${String(++n)}`) {
    const mine = await machine(harness, server.origin, owner);
    machines.push(mine);
    const api = harness.human(owner);
    async function open(agent: AgentKind = "claude_code") {
      const session = await mine.session(agent, "prompts");
      const sessionId = (await mine.runId(session)) ?? "";
      const summary = () => api.sessions.get.query({ sessionId });
      const place = (not?: string) =>
        until(async () => {
          const { promptInputId } = await summary().catch(() => ({
            promptInputId: null,
          }));
          return promptInputId !== not && promptInputId;
        }, "a place for a message");
      const put = (id: string, text: string) =>
        api.interventions.decide.mutate({
          ...{ id, sessionId, decision: { kind: "prompt", text } },
        });
      return {
        ...{ session, sessionId, summary, place, put },
        /** Stores a message and waits until the next one could follow. */
        async send(text: string) {
          const id = await place();
          expect((await put(id, text)).status).toBe("recorded");
          await place(id);
          return id;
        },
        /** One hook of the agent, which passes on what it was given. */
        async hook(event: string, changes: Record<string, unknown> = {}) {
          const output = await mine.hook(agent, event, session, changes);
          await output?.written?.();
          return given(output?.text);
        },
      };
    }
    const view = (id: string) => api.interventions.get.query({ id });
    const reaches = (id: string, state: string) =>
      until(async () => (await view(id)).state === state, state);
    return { owner, mine, api, open, view, reaches };
  }

  it("reaches a working Claude session after its next tool, once", async () => {
    const { mine, open, reaches, view } = await setup();
    const [a, b] = [await open(), await open()];
    await a.hook("UserPromptSubmit", { prompt: "work" });
    const text = 'Use the "other" file, $(not this)\n\nand ünï 🟦';
    const id = await a.send(text);
    await reaches(id, "received");
    // Nobody else gets it: a sibling, a subagent, or a hook that cannot.
    expect(await b.hook("PostToolUse")).toBeUndefined();
    expect(await a.hook("PostToolUse", { agent_id: "sub" })).toBeUndefined();
    expect(await a.hook("PreToolUse")).toBeUndefined();
    expect((await view(id)).state).toBe("received");
    expect(await a.hook("PostToolUse")).toEqual({
      ...{ event: "PostToolUse", text },
      shown: `Matka passed on a message: ${text}`,
    });
    await reaches(id, "handed_off");
    expect(await a.hook("PostToolUse")).toBeUndefined();
    expect(await a.hook("Stop")).toBeUndefined();
    // The machine lists it for this session only, and without its text.
    const { entries } = await mine.client.request("activity", { after: 0 });
    expect(
      entries.flatMap(({ sessionId, what }) =>
        what.kind === "remote" ? [[sessionId, what.request, what.step]] : [],
      ),
    ).toEqual([
      [a.session, "prompt", "received"],
      [a.session, "prompt", "passed"],
    ]);
    expect(JSON.stringify(entries)).not.toContain("not this");
  });

  it("keeps Claude working when the turn was about to end", async () => {
    const { open, reaches } = await setup();
    const one = await open();
    await one.hook("UserPromptSubmit", { prompt: "work" });
    const id = await one.send("also run the tests");
    await reaches(id, "received");
    expect(await one.hook("Stop")).toMatchObject({
      ...{ event: "Stop", text: "also run the tests" },
    });
    await reaches(id, "handed_off");
    await until(async () => (await one.summary()).status === "working");
    expect(await one.hook("Stop")).toBeUndefined();
    await until(async () => (await one.summary()).status === "idle");
  });

  it("holds a message for an idle Claude session until it works again", async () => {
    const { open, reaches, view } = await setup();
    const one = await open();
    await one.hook("UserPromptSubmit", { prompt: "work" });
    await one.hook("Stop");
    const [first, second] = [await one.send("first"), await one.send("second")];
    await reaches(second, "received");
    await pause(300);
    expect((await view(first)).state).toBe("received");
    await one.hook("UserPromptSubmit", { prompt: "more" });
    expect((await one.hook("PostToolUse"))?.text).toBe("first");
    // Its end says that the other one never arrived.
    await one.hook("SessionEnd");
    await reaches(second, "not_delivered");
    expect(await view(second)).toMatchObject({ reason: "session_ended" });
    await until(async () => (await one.summary()).promptInputId === null);
  });

  it("joins a running Codex turn, or starts one, in order", async () => {
    const { mine, open, reaches } = await setup();
    const [a, b] = [await open("codex"), await open("codex")];
    mine.codex.working.add(a.session);
    mine.codex.idle.add(b.session);
    const ids = [await a.send("one"), await a.send("two"), await b.send("b")];
    for (const id of ids) await reaches(id, "handed_off");
    const got = (threadId: string) =>
      mine.codex.sent.flatMap((one) =>
        one.threadId === threadId ? [one.text] : [],
      );
    expect(got(a.session)).toEqual(["one", "two"]);
    expect(got(b.session)).toEqual(["b"]);
  });

  it("tries again when Codex refused, and never when unsure", async () => {
    const { mine, open, reaches, view } = await setup();
    const one = await open("codex");
    mine.codex.working.add(one.session);
    mine.codex.result = "unavailable";
    const id = await one.send("while it is compacting");
    await reaches(id, "received");
    await pause(400);
    expect((await view(id)).state).toBe("received");
    mine.codex.result = "started";
    await reaches(id, "handed_off");
    mine.codex.result = "uncertain";
    const lost = await one.send("cut off");
    await reaches(lost, "uncertain");
    mine.codex.result = "started";
    await one.hook("PostToolUse");
    await pause(400);
    expect(mine.codex.sent.map(({ text }) => text)).toEqual([
      ...["while it is compacting", "cut off"],
    ]);
  });

  it("says what became of a message that Codex took but did not read", async () => {
    const { mine, open, reaches, view } = await setup();
    const one = await open("codex");
    mine.codex.working.add(one.session);
    // It waits behind a permission, and is read after that.
    mine.codex.fates = Array.from({ length: 3 }, () => "waiting" as const);
    const read = await one.send("read later");
    await reaches(read, "received");
    await reaches(read, "handed_off");
    // Somebody pressed Escape first. It must not start new work after that.
    mine.codex.fates = ["waiting", "interrupted"];
    const stopped = await one.send("stopped");
    await reaches(stopped, "not_delivered");
    expect((await view(stopped)).reason).toBe("session_moved_on");
    // The turn ended just before.
    mine.codex.fates = ["dropped", "dropped", "read"];
    await reaches(await one.send("once more"), "handed_off");
    // A single look that did not find it proves nothing.
    mine.codex.fates = ["dropped", "waiting", "read"];
    await reaches(await one.send("only once"), "handed_off");
    mine.codex.fates = Array.from({ length: 5 }, () => "unknown" as const);
    const lost = await one.send("Codex is gone");
    await one.hook("PostToolUse");
    await pause(1_500);
    await one.hook("PostToolUse");
    await pause(2_000);
    await one.hook("PostToolUse");
    await reaches(lost, "uncertain");
    expect(mine.codex.sent.map(({ text }) => text)).toEqual([
      ...["read later", "stopped", "once more", "once more", "only once"],
      "Codex is gone",
    ]);
  }, 20_000);

  it("gives nothing again after a hook died with it", async () => {
    const { mine, open, reaches } = await setup();
    const one = await open();
    const id = await one.send("fragile");
    await reaches(id, "received");
    const output = await mine.hook("claude_code", "PostToolUse", one.session);
    expect(given(output?.text)?.text).toBe("fragile");
    // It never says that it wrote the text, and has five seconds to.
    await pause(4_000);
    await reaches(id, "uncertain");
    expect(await one.hook("PostToolUse")).toBeUndefined();
  }, 15_000);

  it("claims nothing for a hook that the agent may have given up", async () => {
    const { mine, open, reaches, view } = await setup();
    const one = await open();
    const id = await one.send("on a busy machine");
    await reaches(id, "received");
    const hook = async (ages: number[]) => {
      const output = await mine.hook(
        ...(["claude_code", "PostToolUse", one.session, {}] as const),
        ...([undefined, () => ages.shift() ?? 0] as const),
      );
      await output?.written?.();
      return given(output?.text)?.text;
    };
    // It started so slowly that it takes nothing. The message stays.
    expect(await hook([2_500])).toBeUndefined();
    expect((await view(id)).state).toBe("received");
    expect(await hook([1_000, 4_000])).toBe("on a busy machine");
    await pause(4_000);
    await reaches(id, "uncertain");
    expect(await hook([0, 0])).toBeUndefined();
  }, 15_000);

  it("takes each place once, whoever sends", async () => {
    const { open, reaches } = await setup();
    const one = await open();
    const id = await one.place();
    const results = await Promise.all([
      ...[one.put(id, "same"), one.put(id, "same"), one.put(id, "other")],
    ]);
    const statuses = results.map(({ status }) => status);
    expect(statuses.filter((status) => status === "recorded")).toHaveLength(1);
    expect(statuses).toContain("already_answered");
    await reaches(id, "received");
    const winner = results.find(({ status }) => status === "recorded");
    expect(await one.hook("PostToolUse")).toMatchObject({
      text: (winner?.intervention.decision as { text: string }).text,
    });
    expect(await one.hook("PostToolUse")).toBeUndefined();
  });

  it("needs consent for messages in particular", async () => {
    const { mine, api, open } = await setup();
    const session = await mine.session("claude_code", "remote");
    const other = await open();
    await other.place();
    const sessionId = (await mine.runId(session)) ?? "";
    const { promptInputId } = await api.sessions.get.query({ sessionId });
    expect(promptInputId).toBeNull();
    // The place of another session does not serve this one.
    await expect(
      api.interventions.decide.mutate({
        ...{ id: await other.place(), sessionId },
        decision: { kind: "prompt", text: "hello" },
      }),
    ).rejects.toMatchObject({ data: { code: "NOT_FOUND" } });
    // Consent for messages can follow later.
    await mine.client.request("remote", {
      selector: { agent: "claude_code", id: session },
      ...{ destination: mine.destination, prompts: true },
    });
    await until(
      async () => (await api.sessions.get.query({ sessionId })).promptInputId,
    );
  });

  it("is no way for other people", async () => {
    const [mine, theirs] = [await setup(), await setup()];
    const one = await mine.open();
    const id = await one.place();
    await expect(
      theirs.api.interventions.decide.mutate({
        ...{ id, sessionId: one.sessionId },
        decision: { kind: "prompt", text: "mine now" },
      }),
    ).rejects.toMatchObject({ data: { code: "NOT_FOUND" } });
    expect(await one.hook("PostToolUse")).toBeUndefined();
  });

  it("lets a connected agent steer only with that very permission", async () => {
    const { owner, open, reaches, api } = await setup();
    const [one, other] = [await open(), await open("codex")];
    const id = await one.place();
    const text = "from a supervisor";
    const input = { sessionId: one.sessionId, inputId: id, text };
    const without = await connectAgent(harness, owner, {
      scopes: allScopes.filter((scope) => scope !== "matka:prompts:send"),
    });
    const { tools } = await without.client.listTools();
    expect(tools.map(({ name }) => name)).not.toContain("send_prompt");
    // The tool for answers is no way around it.
    expect((await without.call("reply_to_input", input)).error).toBe(
      "VALIDATION_ERROR",
    );
    const elsewhere = await connectAgent(harness, owner, {
      access: { ...nothing, sessionIds: [other.sessionId] },
    });
    expect((await elsewhere.call("send_prompt", input)).error).toBe(
      "NOT_FOUND",
    );
    const agent = await connectAgent(harness, owner);
    const { sessionId } = one;
    const session = await agent.call<SessionSummary>("get_session", {
      sessionId,
    });
    expect(session.data?.promptInputId).toBe(id);
    const send = () => agent.call<DecideOutput>("send_prompt", input);
    expect((await send()).data?.status).toBe("recorded");
    expect((await send()).data?.status).toBe("repeated");
    await reaches(id, "received");
    expect((await one.hook("PostToolUse"))?.text).toBe(text);
    expect(await one.hook("PostToolUse")).toBeUndefined();
    await reaches(id, "handed_off");
    // Everyone can see afterwards that it was an agent.
    const { items } = await api.interventions.audit.query({ limit: 100 });
    expect(items.map(({ action, actor }) => [action, actor])).toContainEqual([
      ...["answered", "supervisor"],
    ]);
    // A revoked connection steers nothing any more.
    const next = await one.place();
    await api.connections.revoke.mutate({ connectionId: agent.connection.id });
    await agent
      .call("send_prompt", { ...input, inputId: next })
      .then(({ error }) => {
        expect(error).toBeDefined();
      })
      .catch(() => undefined);
    expect((await api.interventions.get.query({ id: next })).state).toBe(
      "waiting",
    );
  });

  it("neither answers a question nor lets an answer in", async () => {
    const { mine, api, open, reaches } = await setup();
    const one = await open();
    const command = mine.ask("claude_code", one.session, bash("rm -r build"));
    const asked = await until(async () => {
      const { items } = await api.interventions.list.query({});
      return items[0];
    });
    expect(asked.request.kind).toBe("permission");
    const { sessionId } = one;
    const decide = (id: string, decision: object) =>
      api.interventions.decide.mutate({
        ...{ id, sessionId },
        decision: decision as { kind: "prompt"; text: string },
      });
    const refused = { data: { code: "BAD_REQUEST" } };
    const approve = { kind: "permission", action: "approve" };
    await expect(
      decide(asked.id, { kind: "prompt", text: "approve" }),
    ).rejects.toMatchObject(refused);
    const id = await one.place();
    for (const wrong of [approve, { kind: "reply", text: "hi" }])
      await expect(decide(id, wrong)).rejects.toMatchObject(refused);
    // A message meanwhile approves nothing, and the question stays open.
    await one.send("approve it");
    await reaches(id, "received");
    const { state } = await api.interventions.get.query({ id: asked.id });
    expect(state).toBe("waiting");
    await decide(asked.id, { kind: "permission", action: "deny" });
    expect(spoken(await command)?.behavior).toBe("deny");
    expect((await one.hook("PostToolUse"))?.text).toBe("approve it");
  });

  it.each([
    ["nothing", " \n "],
    ["Matka's own command", " /matka stop"],
    ["Matka's command for Codex", "$matka stop"],
    ["keys for a terminal", "ls\u001b[A\r"],
    ["too much", "x".repeat(8_001)],
  ])("refuses %s", async (_name, text) => {
    const { open } = await setup();
    const one = await open();
    await expect(one.put(await one.place(), text)).rejects.toMatchObject({
      data: { code: "BAD_REQUEST" },
    });
  });

  it("keeps one consent when it is turned on several times at once", async () => {
    const { mine, api, reaches } = await setup();
    const session = await mine.session("claude_code", "share");
    const sessionId = (await mine.runId(session)) ?? "";
    // A person tries again while the server is slow.
    const turnOn = (prompts: boolean) =>
      mine.client.request("remote", {
        selector: { agent: "claude_code", id: session },
        destination: mine.destination,
        ...(prompts ? { prompts } : {}),
      });
    const changes = await Promise.all(
      [false, true, true, false].map((prompts) => turnOn(prompts)),
    );
    expect(changes.filter(({ changed }) => changed).length).toBeLessThan(3);
    const place = await until(
      async () => (await api.sessions.get.query({ sessionId })).promptInputId,
    );
    await pause(2_500);
    const { db } = database;
    const places = (await db.select().from(schema.pendingInputs)).filter(
      (row) => row.sessionId === sessionId,
    );
    expect(places.map(({ id }) => id)).toEqual([place]);
    await api.interventions.decide.mutate({
      ...{ id: place, sessionId },
      decision: { kind: "prompt", text: "still arrives" },
    });
    await reaches(place, "received");
    const output = await mine.hook("claude_code", "PostToolUse", session);
    await output?.written?.();
    expect(given(output?.text)?.text).toBe("still arrives");
    await reaches(place, "handed_off");
  }, 15_000);

  it("withdraws what waits when the owner turns it off", async () => {
    const { mine, open, reaches, view } = await setup();
    const one = await open();
    const id = await one.send("too late");
    await reaches(id, "received");
    await mine.client.request("unremote", {
      selector: { agent: "claude_code", id: one.session },
    });
    await reaches(id, "not_delivered");
    expect((await view(id)).reason).toBe("remote_off");
    expect(await one.hook("PostToolUse")).toBeUndefined();
    await until(async () => (await one.summary()).promptInputId === null);
  });

  it("says so when the daemon stopped with a message", async () => {
    const { mine, open, reaches } = await setup();
    const one = await open();
    const id = await one.send("not yet passed on");
    await reaches(id, "received");
    await mine.restart();
    await reaches(id, "not_delivered");
    expect(await one.hook("PostToolUse")).toBeUndefined();
  });

  it("waits for a machine that lost its connection", async () => {
    const { mine, open, view, reaches } = await setup();
    const one = await open();
    const id = await one.place();
    const port = Number(new URL(server.origin).port);
    await server.close();
    const service = harness.human(`steers${String(n)}`);
    // The API of another server process still runs.
    await service.interventions.decide.mutate({
      ...{ id, sessionId: one.sessionId },
      decision: { kind: "prompt", text: "from far away" },
    });
    expect((await view(id)).state).toBe("submitted");
    expect(await one.hook("PostToolUse")).toBeUndefined();
    server = await harness.listen({}, port);
    await reaches(id, "received");
    expect((await one.hook("PostToolUse"))?.text).toBe("from far away");
    expect(await one.hook("PostToolUse")).toBeUndefined();
    await reaches(id, "handed_off");
    expect((await mine.status()).link.state).toBe("connected");
  }, 20_000);

  it("holds ten messages for a session, and not an eleventh", async () => {
    const { open, reaches } = await setup();
    const one = await open();
    let id = await one.place();
    for (let count = 1; count <= 10; count++) {
      await one.put(id, `message ${String(count)}`);
      await reaches(id, "received");
      if (count < 10) id = await one.place(id);
    }
    await pause(300);
    expect((await one.summary()).promptInputId).toBeNull();
    expect((await one.hook("PostToolUse"))?.text).toBe("message 1");
    await pause(1_000);
    expect((await one.hook("PostToolUse"))?.text).toBe("message 2");
    await one.place();
  }, 20_000);

  it("has room for many sessions beside their questions", async () => {
    const { mine, api, open } = await setup();
    const all = await Promise.all(Array.from({ length: 30 }, () => open()));
    await Promise.all(all.map((one) => one.place()));
    // Together more than the limit for questions.
    const questions = all
      .slice(0, 6)
      .map(({ session }) => mine.ask("claude_code", session, askInput()));
    // Places are neither questions nor news.
    const items = await until(async () => {
      const page = await api.interventions.list.query({ limit: 100 });
      return page.items.length === 6 && page.items;
    });
    expect(new Set(items.map(({ request }) => request.kind))).toEqual(
      new Set(["question"]),
    );
    expect((await mine.status()).remote.waiting).toBe(6);
    const audit = await api.interventions.audit.query({ limit: 100 });
    expect(audit.items).toHaveLength(6);
    await mine.stop();
    await Promise.all(questions);
  }, 30_000);
});
