import {
  deepStrictEqual,
  equal,
  notEqual,
  ok,
  rejects,
} from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { loadEnvFile } from "node:process";
import { and, eq, schema } from "@matka/db/testing";
import {
  mcpScopeList,
  readScopes,
  type McpAccess,
  type McpScope,
} from "@matka/protocol";
import { Coordinator } from "./coordinator.ts";
import { clerkSite, standInSite, type Someone } from "./mcp-site.ts";
import { until, World, type AgentName } from "./world-client.ts";

/**
 * Real Claude Code and Codex that are connected over MCP, and the real
 * sessions they follow, answer and write to.
 *
 *   node lab/mcp.ts [--identity clerk|stand-in] [--record]
 *
 * With `clerk`, the agents sign in through Clerk's OAuth. With `stand-in`,
 * nothing here says anything about sign-in, and the report says so.
 */
const repo = resolve(import.meta.dirname, "../../..");
const args = process.argv.slice(2);
const record = args.includes("--record");
const identity = args[args.indexOf("--identity") + 1] ?? "clerk";
if (!args.includes("--identity") || !["clerk", "stand-in"].includes(identity))
  throw new Error("Usage: mcp.ts --identity clerk|stand-in [--record]");
if (identity === "clerk") loadEnvFile(join(repo, ".env"));
const run = randomBytes(3).toString("hex");
const root = mkdtempSync(join(tmpdir(), `matka-lab-${run}-`));

type Evidence = Record<string, unknown>;
const journeys: {
  id: string;
  title: string;
  passed: boolean;
  ms: number;
  evidence?: Evidence;
  failure?: string;
}[] = [];
async function journey(
  title: string,
  body: () => Evidence | Promise<Evidence>,
  needed = false,
) {
  const id = `M${String(journeys.length + 1).padStart(2, "0")}`;
  const started = Date.now();
  try {
    const evidence = await body();
    const ms = Date.now() - started;
    journeys.push({ id, title, passed: true, ms, evidence });
    console.log("✓", id, title);
  } catch (error) {
    const failure = String(error).slice(0, 900);
    const ms = Date.now() - started;
    journeys.push({ id, title, passed: false, ms, failure });
    console.log("✗", id, title, failure);
    if (needed) throw error;
  }
}
/** Unique, so finding it anywhere proves where it went. */
const sentinels: string[] = [];
const sentinel = () => {
  const value = `S-${randomBytes(6).toString("hex")}`;
  sentinels.push(value);
  return value;
};

const site = await (identity === "clerk" ? clerkSite : standInSite)(run);
const { db } = site.database;
const { sessions, pendingInputs, approvalAudit, sessionMessages } = schema;
const worlds: World[] = [];
const agents: Coordinator[] = [];
let bridges: { close: () => void }[] = [];

/** It may look and fetch messages, but neither answer nor send. */
const readerScopes = [...readScopes, "matka:messages:read"] as const;
type Session = {
  world: World;
  name: string;
  agent: AgentName;
  id: string;
  runId: string;
};
async function session(
  world: World,
  name: string,
  agent: AgentName,
  consent: "track" | "remote" = "remote",
): Promise<Session> {
  const id = await world.open(name, agent, consent);
  const runId =
    consent === "track"
      ? ""
      : (
          await until("run", async () =>
            (
              await db
                .select()
                .from(sessions)
                .where(eq(sessions.agentSessionId, id))
            ).at(-1),
          )
        ).id;
  return { world, name, agent, id, runId };
}
const row = async (id: string) => {
  const [found] = await db
    .select()
    .from(pendingInputs)
    .where(eq(pendingInputs.id, id));
  if (!found) throw new Error("No such question");
  return found;
};
/** Has the agent ask, and waits until the question is stored. */
async function ask(
  { world, name, runId }: Session,
  file: string,
  kind = "touch",
) {
  await world.prompt(name, `LAB:${kind} FILE-${file}`);
  const { id } = await until("question", async () =>
    (
      await db
        .select()
        .from(pendingInputs)
        .where(
          and(
            eq(pendingInputs.sessionId, runId),
            eq(pendingInputs.status, "waiting"),
          ),
        )
    ).find(({ type }) => type !== "reply"),
  );
  return { inputId: id, sessionId: runId };
}
const audit = (inputId: string) =>
  db
    .select()
    .from(approvalAudit)
    .where(eq(approvalAudit.pendingInputId, inputId));
const handedOff = (inputId: string) =>
  until("hand-off", async () => {
    const all = await audit(inputId);
    return all.some(({ action }) => action === "handed_off") && all;
  });
const who = async (inputId: string) =>
  (await audit(inputId)).find(({ action }) => action === "answered")?.actorType;
const items = (data: Record<string, unknown> | undefined) =>
  (data?.["items"] ?? []) as Record<string, unknown>[];
const ids = (data: Record<string, unknown> | undefined) =>
  items(data)
    .map(({ id }) => String(id))
    .sort();

async function pair(world: World, owner: Someone, starts = true) {
  const userCode = await world.call<string>("login");
  const found = await owner.api.deviceAuth.lookup.mutate({ userCode });
  if (found.status !== "pending") throw new Error("Pairing: " + found.status);
  const { requestId } = found.request;
  await owner.api.deviceAuth.approve.mutate({ requestId, userCode });
  equal((await world.call<{ code: number }>("loggedIn")).code, 0);
  if (starts) await world.call("startDaemon");
}
async function connect(
  owner: Someone,
  agent: AgentName,
  name: string,
  scopes: readonly McpScope[],
  access: McpAccess,
) {
  const coordinator = new Coordinator(agent, name, root);
  agents.push(coordinator);
  await coordinator.start();
  const connection = await owner.api.connections.create.mutate({
    ...{ name, clientKind: agent === "claude" ? "claude_code" : "codex" },
    ...{ scopes: [...scopes], access, expiresInDays: 1 },
  });
  await owner.connect(coordinator, connection);
  return {
    ...connection,
    ask: coordinator.call.bind(coordinator),
    coordinator,
  };
}
const only = (...runs: Session[]): McpAccess => ({
  ...{ allDevices: false, devices: [] },
  sessionIds: runs.map(({ runId }) => runId),
});

try {
  for (const name of ["lab-one", "lab-two", "lab-three"])
    worlds.push(new World(name, root));
  const [one, two, three] = worlds;
  if (!one || !two || !three) throw new Error("No machines");
  bridges = await Promise.all(worlds.map((world) => site.bridge(world.bridge)));
  await Promise.all(worlds.map((world) => world.ready()));
  const alice = await site.person("alice");
  const bob = await site.person("bob");
  await journey(
    "pair two machines of one person and one of another",
    async () => {
      await pair(one, alice);
      await pair(two, alice);
      await pair(three, bob);
      return { machines: 3, people: 2 };
    },
    true,
  );
  let a!: Session, b!: Session, c!: Session, d!: Session, foreign!: Session;
  await journey(
    "share chosen sessions of both agents on both machines",
    async () => {
      [a, b, c, d, foreign] = await Promise.all([
        session(one, "a", "claude"),
        session(one, "b", "codex"),
        session(two, "c", "claude"),
        session(one, "d", "claude", "track"),
        session(three, "f", "claude"),
      ]);
      equal(
        (
          await db
            .select()
            .from(sessions)
            .where(eq(sessions.agentSessionId, d.id))
        ).length,
        0,
      );
      return { shared: 4, trackedOnly: 1 };
    },
    true,
  );
  type Connected = Awaited<ReturnType<typeof connect>>;
  let reader!: Connected, actor!: Connected, stranger!: Connected;
  await journey(
    identity === "clerk"
      ? "Claude Code and Codex sign in through Clerk, each with a client of its own"
      : "Claude Code and Codex are connected, each with a client of its own",
    async () => {
      // One after another, because both use the person's browser.
      reader = await connect(
        ...([alice, "claude", "Reader", readerScopes] as const),
        only(b, c),
      );
      actor = await connect(
        ...([alice, "codex", "Helper", mcpScopeList] as const),
        only(a, b, c),
      );
      stranger = await connect(
        ...([bob, "claude", "Stranger", mcpScopeList] as const),
        { allDevices: true, devices: [], sessionIds: [] },
      );
      const [first, second] = await Promise.all([
        reader.ask("get_connection"),
        actor.ask("get_connection"),
      ]);
      equal(first.data?.["id"], reader.id, first.text.slice(0, 300));
      equal(second.data?.["id"], actor.id, second.text.slice(0, 300));
      equal(first.data?.["callerSession"], "unknown");
      notEqual(reader.oauthClientId, actor.oauthClientId);
      return { reader: first.data?.["scopes"], actor: second.data?.["scopes"] };
    },
    true,
  );

  const { refuse } = alice;
  if (refuse)
    await journey(
      "a person says no at Clerk, and the agent gets nothing",
      async () => {
        const agent = new Coordinator("claude", "Refused", root);
        agents.push(agent);
        await agent.start();
        const connection = await alice.api.connections.create.mutate({
          ...{ name: "Refused", clientKind: "claude_code", expiresInDays: 1 },
          ...{ scopes: [...readScopes], access: only(b) },
        });
        await rejects(refuse(agent, connection), /Sign-in/u);
        const { error } = await agent
          .call("list_sessions")
          .catch(() => ({ error: "NO_TOOLS" }));
        ok(["NOT_OFFERED", "NO_TOOLS"].includes(error ?? ""), error);
        await alice.api.connections.revoke.mutate({
          connectionId: connection.id,
        });
        return { agent: error };
      },
    );

  // Reading
  await journey(
    "each agent lists exactly what was assigned to it",
    async () => {
      const [mine, theirs, other] = await Promise.all([
        reader.ask("list_sessions"),
        actor.ask("list_sessions"),
        stranger.ask("list_sessions"),
      ]);
      deepStrictEqual(ids(mine.data), [b.runId, c.runId].sort());
      deepStrictEqual(ids(theirs.data), [a.runId, b.runId, c.runId].sort());
      deepStrictEqual(ids(other.data), [foreign.runId]);
      for (const { text } of [mine, theirs, other]) ok(!text.includes(d.id));
      return { reader: 2, helper: 3, stranger: 1 };
    },
  );
  for (const [title, by, of] of [
    [
      "Claude Code reads what Codex did on another machine",
      () => reader,
      () => b,
    ],
    [
      "Codex reads what Claude Code did on another machine",
      () => actor,
      () => c,
    ],
  ] as const)
    await journey(title, async () => {
      const target = of();
      await target.world.turn(target.name, "LAB:plain");
      const hooks = await target.world.call<string[]>("hooks", {
        session: target.id,
      });
      const stored = await until("events", async () => {
        const all = await db
          .select()
          .from(schema.events)
          .where(eq(schema.events.sessionId, target.runId));
        return all.some(({ type }) => type === "turn.completed") && all;
      });
      const { data } = await by().ask("list_session_events", {
        ...{ sessionId: target.runId, limit: 100 },
      });
      deepStrictEqual(ids(data), stored.map(({ id }) => id).sort());
      const summary = await by().ask("get_session_summary", {
        sessionId: target.runId,
      });
      equal(summary.data?.["transcript"], "not_available");
      return { hooks: hooks.length, events: stored.length };
    });
  await journey(
    "nobody reaches a session that is foreign, unassigned or not shared",
    async () => {
      const tries = await Promise.all([
        reader.ask("get_session", { sessionId: a.runId }),
        actor.ask("list_session_events", { sessionId: foreign.runId }),
        stranger.ask("get_session_summary", { sessionId: a.runId }),
        actor.ask("get_session", { sessionId: randomUUID() }),
      ]);
      for (const { error } of tries) equal(error, "NOT_FOUND");
      return { refused: tries.length };
    },
  );
  await journey("reading opens no connection to a machine", async () => {
    const before = await two.sockets();
    await reader.ask("get_session", { sessionId: c.runId });
    const after = await two.sockets();
    equal(after.upgrades, before.upgrades);
    return { upgrades: after.upgrades };
  });

  // Answers
  for (const [title, of, file] of [
    [
      "Codex approves a command of Claude Code on another machine",
      () => c,
      "ma",
    ],
    ["Codex approves a command of another Codex session", () => b, "mb"],
  ] as const)
    await journey(title, async () => {
      const target = await ask(of(), file);
      equal(await of().world.made(file), false);
      const { data } = await actor.ask("approve_input", target);
      equal(data?.["status"], "recorded");
      await handedOff(target.inputId);
      await until("file", () => of().world.made(file));
      equal(await who(target.inputId), "supervisor");
      return { actions: (await audit(target.inputId)).map((x) => x.action) };
    });
  await journey("Codex denies a command, and it does not run", async () => {
    const target = await ask(a, "denied");
    const { turns } = await a.world.state(a.name);
    const { data } = await actor.ask("deny_input", target);
    equal(data?.["status"], "recorded");
    await until(
      "turn",
      async () => (await a.world.state(a.name)).turns > turns,
    );
    equal(await a.world.made("denied"), false);
    return { answered: await who(target.inputId) };
  });
  await journey("Codex answers a question of Claude Code", async () => {
    const target = await ask(a, "colors", "ask");
    const answer = sentinel();
    const { data } = await actor.ask("reply_to_input", {
      ...{ ...target, answers: [answer] },
    });
    equal(data?.["status"], "recorded");
    await until("answer", async () =>
      (await a.world.reached(answer)).includes("a"),
    );
    deepStrictEqual(await a.world.reached(answer), ["a"]);
    return { reached: "a" };
  });
  await journey(
    "text reaches one idle Codex session in the same conversation",
    async () => {
      const { id: inputId } = await until("offer", async () =>
        (
          await db
            .select()
            .from(pendingInputs)
            .where(eq(pendingInputs.sessionId, b.runId))
        ).find(({ type, status }) => type === "reply" && status === "waiting"),
      );
      const text = sentinel();
      const { data } = await actor.ask("reply_to_input", {
        ...{ inputId, sessionId: b.runId, text },
      });
      equal(data?.["status"], "recorded");
      await until("text", async () => (await b.world.reached(text)).length > 0);
      deepStrictEqual(await b.world.reached(text), ["b"]);
      return { reached: "b" };
    },
  );
  await journey("an agent that may only look cannot answer", async () => {
    const target = await ask(c, "looked");
    const seen = await reader.ask("get_pending_input", {
      inputId: target.inputId,
    });
    equal(seen.data?.["state"], "waiting");
    const { error } = await reader.ask("approve_input", target);
    equal(error, "NOT_OFFERED");
    ok(!reader.coordinator.offered.some((tool) => /approve/u.test(tool)));
    equal((await row(target.inputId)).status, "waiting");
    // The person decides instead.
    await alice.api.interventions.decide.mutate({
      ...{ id: target.inputId, sessionId: c.runId },
      decision: { kind: "permission", action: "deny" },
    });
    await handedOff(target.inputId);
    equal(await c.world.made("looked"), false);
    return { refused: error };
  });
  await journey("another person's agent cannot answer", async () => {
    const target = await ask(c, "stolen");
    const { error } = await stranger.ask("approve_input", target);
    equal(error, "NOT_FOUND");
    equal((await row(target.inputId)).status, "waiting");
    const wrong = await actor.ask("approve_input", {
      ...{ inputId: target.inputId, sessionId: a.runId },
    });
    equal(wrong.error, "NOT_FOUND");
    await actor.ask("deny_input", target);
    await handedOff(target.inputId);
    return { foreign: error, wrongSession: wrong.error };
  });
  await journey(
    "a command with a hidden secret is left to the person",
    async () => {
      const target = await ask(a, "hidden", "secret");
      const { error } = await actor.ask("approve_input", target);
      equal(error, "FORBIDDEN");
      const marked = await actor.ask("escalate_to_human", target);
      equal(marked.data?.["status"], "recorded");
      equal(
        (await actor.ask("escalate_to_human", target)).data?.["status"],
        "repeated",
      );
      const view = await alice.api.interventions.get.query({
        id: target.inputId,
      });
      equal(view.escalated, true);
      ok(!JSON.stringify(view).includes("synthetic-secret"));
      await alice.api.interventions.decide.mutate({
        ...{ id: target.inputId, sessionId: a.runId },
        decision: { kind: "permission", action: "deny" },
      });
      await handedOff(target.inputId);
      equal(await who(target.inputId), "human");
      return { agent: error, decidedBy: "human" };
    },
  );
  await journey("person and agent at the same moment: one answer", async () => {
    const outcomes: string[] = [];
    const delays: number[] = [];
    // Moves towards the moment at which either of them can be first.
    let delay = 300;
    let step = 160;
    for (let n = 0; n < 10; n++) {
      const wait = delay;
      const target = await ask(c, `race${String(n)}`);
      const [agent] = await Promise.all([
        actor.ask("approve_input", target),
        // The agent has to start first.
        new Promise((done) => setTimeout(done, wait)).then(() =>
          alice.api.interventions.decide.mutate({
            ...{ id: target.inputId, sessionId: c.runId },
            decision: { kind: "permission", action: "deny" },
          }),
        ),
      ]);
      const all = await handedOff(target.inputId);
      equal(all.filter(({ action }) => action === "answered").length, 1);
      const winner = String(await who(target.inputId));
      equal(
        agent.data?.["status"],
        winner === "supervisor" ? "recorded" : "already_answered",
      );
      if (winner === "human")
        equal(await c.world.made(`race${String(n)}`), false);
      outcomes.push(winner);
      delays.push(wait);
      delay = Math.max(0, delay + (winner === "human" ? step : -step));
      // Wider until both have been first, because Clerk takes its time.
      step = new Set(outcomes).size < 2 ? step * 2 : Math.max(10, step / 2);
    }
    // Otherwise nothing was close.
    equal(new Set(outcomes).size, 2, outcomes.join());
    return { winners: outcomes, delays };
  });

  // Messages
  const send = (to: Session, text: string, idempotencyKey: string) =>
    actor.ask("send_message", {
      ...{ sessionId: to.runId, text, idempotencyKey },
    });
  await journey(
    "a session takes no message before its owner allows it",
    async () => {
      equal((await send(a, "early", "early")).error, "CONFLICT");
      for (const { runId } of [a, b, c])
        await alice.api.messages.setConsent.mutate({
          ...{ sessionId: runId, enabled: true },
        });
      return { refused: "CONFLICT" };
    },
  );
  await journey(
    "messages reach exactly the sessions they were meant for",
    async () => {
      const texts = [sentinel(), sentinel(), sentinel()];
      // In reverse, so that order cannot pass for the right target.
      for (const [index, to] of [c, b, a].entries()) {
        const { data } = await send(to, texts[index] ?? "", `to-${to.name}`);
        equal((data?.["message"] as { status?: string }).status, "queued");
      }
      for (const [index, to] of [c, b, a].entries()) {
        const text = await to.world.matka("messages", to.id);
        for (const [other, value] of texts.entries())
          equal(text.includes(value), other === index, to.name);
        ok(!(await to.world.matka("messages", to.id)).includes("S-"));
      }
      const states = await db.select().from(sessionMessages);
      ok(states.every(({ status }) => status === "retrieved"));
      // It was printed on the machine. No agent was given it as a prompt.
      for (const value of texts)
        for (const world of worlds)
          deepStrictEqual(await world.reached(value), []);
      return { sent: 3, wrong: 0 };
    },
  );
  await journey(
    "Claude Code fetches over MCP what Codex left for a session",
    async () => {
      const text = sentinel();
      const sent = await send(c, text, "handover");
      const { id } = sent.data?.["message"] as { id: string };
      const fetch = () =>
        reader.ask("receive_messages", { sessionId: c.runId });
      const { data } = await fetch();
      const messages = (data?.["messages"] ?? []) as Record<string, unknown>[];
      deepStrictEqual(
        messages.map((one) => [one["id"], one["text"]]),
        [[id, text]],
      );
      const again = await fetch();
      deepStrictEqual(again.data?.["messages"], []);
      const status = await actor.ask("get_message_status", { messageId: id });
      ok(status.text.includes('"retrieved"'), status.text);
      equal(
        (
          await reader.ask("send_message", {
            ...{ sessionId: c.runId, text: "no", idempotencyKey: "no" },
          })
        ).error,
        "NOT_OFFERED",
      );
      return { from: "Codex", to: "Claude Code", status: "retrieved" };
    },
  );
  await journey("sending again with the same key sends once", async () => {
    const text = sentinel();
    const first = await send(a, text, "again");
    const second = await send(a, text, "again");
    equal(second.data?.["status"], "repeated");
    deepStrictEqual(
      (second.data?.["message"] as { id: string }).id,
      (first.data?.["message"] as { id: string }).id,
    );
    equal((await send(a, text + "!", "again")).error, "CONFLICT");
    equal((await a.world.matka("messages", a.id)).split(text).length, 2);
    return { stored: 1 };
  });
  await journey(
    "a message waits while the machine is offline, and arrives once",
    async () => {
      await two.call("network", { up: false });
      const text = sentinel();
      const { data } = await send(c, text, "offline");
      equal((data?.["message"] as { status?: string }).status, "queued");
      const { code } = await two.call<{ code: number }>("matka", {
        args: ["messages", c.id],
      });
      equal(code, 1);
      await two.call("network", { up: true });
      ok((await two.matka("messages", c.id)).includes(text));
      ok(!(await two.matka("messages", c.id)).includes(text));
      return { offline: code };
    },
  );

  // At any time, and what a run printed. Both need a scope of their own.
  await journey("Codex steers a session that asked for nothing", async () => {
    const place = async () =>
      (await actor.ask("get_session", { sessionId: b.runId })).data?.[
        "promptInputId"
      ] as string | null | undefined;
    equal(await place(), null);
    await one.matka("remote", b.id, "--prompts", "--yes");
    const inputId = await until("place", place);
    const text = `LAB:plain ${sentinel()}`;
    const input = { inputId, sessionId: b.runId, text };
    equal((await reader.ask("send_prompt", input)).error, "NOT_OFFERED");
    equal((await stranger.ask("send_prompt", input)).error, "NOT_FOUND");
    const { data, text: said } = await actor.ask("send_prompt", input);
    equal(data?.["status"], "recorded", said.slice(0, 300));
    const reached = await until("model", async () => {
      const all = await one.reached(text);
      return all.length > 0 && all;
    });
    deepStrictEqual(reached, [b.name]);
    equal(await who(inputId), "supervisor");
    return { reached };
  });
  await journey("Codex reads what a run printed, and nobody else", async () => {
    // Its daemon runs in the background, as a run in tmux needs.
    const four = new World("lab-four", root);
    worlds.push(four);
    bridges.push(await site.bridge(four.bridge));
    await four.ready();
    await pair(four, alice, false);
    const { run: short, session: id } = await four.call<{
      run: string;
      session: string;
    }>("printer", { name: "shown", lines: 50 });
    await until("printer", async () =>
      (await four.matka("sessions")).includes(id.slice(-8)),
    );
    await four.matka("track", id);
    await four.matka("share", id, "--yes");
    const printed = await until("run", async () =>
      (
        await db.select().from(sessions).where(eq(sessions.agentSessionId, id))
      ).at(-1),
    );
    await alice.api.sessions.setLogSettings.mutate({
      ...{ terminalOutput: true, retentionDays: 1 },
    });
    await alice.api.connections.update.mutate({
      ...{ connectionId: actor.id, scopes: [...mcpScopeList] },
      access: {
        ...only(a, b, c),
        sessionIds: [a.runId, b.runId, c.runId, printed.id],
      },
    });
    await four.matka("logs", short, "upload", "--yes");
    await four.call("print", { name: "shown" });
    const input = { sessionId: printed.id, limit: 8 };
    const text = await until("output", async () => {
      const answer = await actor.ask("get_session_log", input);
      return answer.text.includes("PRINTED shown 49 .") && answer.text;
    });
    for (let n = 0; n < 50; n++)
      ok(text.includes(`PRINTED shown ${String(n)} .`), String(n));
    equal((await reader.ask("get_session_log", input)).error, "NOT_OFFERED");
    equal((await stranger.ask("get_session_log", input)).error, "NOT_FOUND");
    return { lines: 50 };
  });

  // The end of access
  await journey(
    "everything works again after the server restarted",
    async () => {
      const target = await ask(c, "restart");
      await site.restart();
      const { data, error } = await actor.ask("approve_input", target);
      equal(data?.["status"] ?? error, "recorded");
      await until("file", () => c.world.made("restart"));
      equal((await reader.ask("list_sessions")).error, undefined);
      return { answered: await who(target.inputId) };
    },
  );
  await journey("fewer permissions count at once", async () => {
    await alice.api.connections.update.mutate({
      ...{ connectionId: actor.id, access: only(a) },
      scopes: mcpScopeList.filter((scope) => scope !== "matka:inputs:approve"),
    });
    const target = await ask(a, "narrow");
    equal((await actor.ask("approve_input", target)).error, "NOT_OFFERED");
    equal(
      (await actor.ask("get_session", { sessionId: c.runId })).error,
      "NOT_FOUND",
    );
    equal((await actor.ask("deny_input", target)).data?.["status"], "recorded");
    await handedOff(target.inputId);
    return { stillAllowed: "deny" };
  });
  await journey(
    "revoking one agent ends its access and leaves the other's",
    async () => {
      const text = sentinel();
      await send(a, text, "unread");
      const result = await alice.api.connections.revoke.mutate({
        connectionId: actor.id,
      });
      equal(result.provider, "removed");
      const refused = await actor.ask("list_sessions").then(
        ({ error }) => error ?? "answered",
        () => "NO_TOOLS",
      );
      ok(["NOT_OFFERED", "NO_TOOLS"].includes(refused), refused);
      deepStrictEqual(ids((await reader.ask("list_sessions")).data), [
        ...[b.runId, c.runId].sort(),
      ]);
      ok(!(await a.world.matka("messages", a.id)).includes(text));
      return { revoked: refused, other: "works" };
    },
  );
  await journey(
    "no message and no permission outlives a daemon restart",
    async () => {
      const setConsent = (sessionId: string) =>
        bob.api.messages.setConsent.mutate({ sessionId, enabled: true });
      const { runId } = foreign;
      await setConsent(runId);
      const text = sentinel();
      const post = (idempotencyKey: string) =>
        stranger.ask("send_message", {
          ...{ sessionId: runId, text, idempotencyKey },
        });
      equal((await post("old")).error, undefined);
      await three.call("stopDaemon", { signal: "SIGKILL" });
      await three.call("startDaemon");
      // The new daemon knows a session once it does something.
      await three.turn(foreign.name, "LAB:plain");
      await three.consent(foreign.id, "remote");
      const all = () =>
        db
          .select()
          .from(sessions)
          .where(eq(sessions.agentSessionId, foreign.id));
      await until("the run to go on", async () =>
        (await all()).every(({ trackingEndedAt }) => trackingEndedAt === null),
      );
      ok(!(await three.matka("messages", foreign.id)).includes(text));
      const error = await until(
        "the permission to end",
        async () => (await post("new")).error,
      );
      ok(["CONFLICT", "NOT_FOUND"].includes(error), error);
      const rows = await all();
      deepStrictEqual(
        rows.map(({ id }) => id),
        [runId],
      );
      await setConsent(runId);
      return { runs: rows.length, withoutPermission: error };
    },
  );
  await journey("the owner sees what the agents did", async () => {
    const { items: entries } = await alice.api.connections.audit.query({
      limit: 100,
    });
    const seen = new Set(entries.map(({ action }) => action));
    for (const action of ["connect", "approve", "deny", "reply", "send"])
      ok(seen.has(action), action);
    ok(entries.every(({ connection }) => connection.name !== "Stranger"));
    return { entries: entries.length, actions: [...seen].sort() };
  });
  await journey("no text, token or answer is in the server's logs", () => {
    const logs = site.logs();
    ok(logs.length > 1_000);
    for (const secret of [
      ...sentinels,
      ...["touch ", "matka_dev_", "synthetic-secret", "Bearer ", "oat_"],
    ])
      ok(!logs.includes(secret), "Logged: " + secret.slice(0, 12));
    return { logBytes: logs.length };
  });
} catch (error) {
  console.error("The lab ended early:", error);
  // Paths, codes and durations. The server logs nothing private.
  console.error(site.logs().split("\n").slice(-12).join("\n"));
  process.exitCode = 1;
} finally {
  for (const server of bridges) server.close();
  for (const agent of agents) agent.stop();
  for (const world of worlds) world.stop();
  const cleanup = await site.close();
  const version = (name: string) =>
    execFileSync(name, ["--version"], { encoding: "utf8" }).trim();
  const failed = journeys.filter(({ passed }) => !passed).length;
  const report = {
    identity,
    real: `Claude Code and Codex, both as callers over MCP and as the sessions they reach, hooks, CLI, daemons, HTTP, WebSocket and PostgreSQL, ${site.real}`,
    simulated: site.simulated,
    versions: { claude: version("claude"), codex: version("codex") },
    ...{ passed: journeys.length - failed, failed },
    finished: process.exitCode === undefined,
    ...{ journeys, cleanup },
  };
  const target = record
    ? join(repo, `docs/testing/results/mcp-lab-${identity}.json`)
    : join(root, "report.json");
  writeFileSync(target, JSON.stringify(report, null, 2) + "\n");
  console.log(`${String(report.passed)} passed, ${String(failed)} failed.`);
  console.log(target);
  if (record && !failed) rmSync(root, { recursive: true, force: true });
  process.exit(failed || process.exitCode ? 1 : 0);
}
