import { spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { EventEmitter, once } from "node:events";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { Readable } from "node:stream";
import { adapters } from "@matka/adapters";
import { expect, onTestFinished, test, vi } from "vitest";
import {
  execute,
  localContext,
  type Context,
} from "../src/commands/registry.ts";
import { agentProcess } from "../src/local/ancestor.ts";
import { createDaemonClient } from "../src/local/client.ts";
import { startDaemon } from "../src/local/daemon.ts";
import { handleHook } from "../src/local/hook.ts";
import { Runs } from "../src/runtime/runs.ts";
import { hook, main, payload, temporaryHome } from "./helpers.ts";

/** Everything here starts processes, which is slow while others run. */
vi.setConfig({ testTimeout: 30_000 });

const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const guests = [
  ...(["grok", "cursor", "copilot", "antigravity", "gemini"] as const),
];
type Guest = (typeof guests)[number];
const files: Record<Guest, string> = {
  grok: ".grok/hooks/matka.json",
  cursor: ".cursor/hooks.json",
  copilot: ".copilot/hooks/matka.json",
  antigravity: ".gemini/config/hooks.json",
  gemini: ".gemini/settings.json",
};
/** Neither says that it waits for a permission. */
const silent = ["cursor", "antigravity"];
/** The agents' own words for the same moments. */
const events: Record<Guest, Record<string, string>> = {
  grok: {},
  copilot: {},
  antigravity: { UserPromptSubmit: "PreInvocation" },
  cursor: {
    ...{ SessionStart: "sessionStart", SessionEnd: "sessionEnd" },
    ...{ UserPromptSubmit: "beforeSubmitPrompt", Stop: "stop" },
    ...{ PreToolUse: "preToolUse", PostToolUse: "postToolUse" },
  },
  gemini: {
    ...{ UserPromptSubmit: "BeforeAgent", Stop: "AfterAgent" },
    ...{ PreToolUse: "BeforeTool", PostToolUse: "AfterTool" },
  },
};
/** Only its terminal program has this. */
const own = { CURSOR_INVOKED_AS: "cursor-agent" };

async function world() {
  const home = temporaryHome();
  const matkaHome = join(home, ".matka");
  const running = await startDaemon({ home: matkaHome, idleMs: 2_000 });
  onTestFinished(() => running.close());
  const client = createDaemonClient(matkaHome);
  const send = (
    agent: Guest,
    name: string,
    session: string,
    changes = {},
    env: NodeJS.ProcessEnv = {},
  ) => {
    const event = events[agent][name] ?? name;
    const body = payload(agent, event, session, changes);
    return hook(home, agent, event, body, { ...own, ...env });
  };
  const all = async () => (await client.request("sessions", {})).sessions;
  const session = async (id: string) =>
    (await all()).find(({ sessionId }) => sessionId === id);
  return { home, matkaHome, client, send, all, session };
}
const neutral = { code: 0, stdout: "", stderr: "" };

test.each(guests)(
  "%s: of two sessions in one folder, only the chosen one is tracked",
  async (agent) => {
    const { send, session, client } = await world();
    for (const id of [A, B])
      expect(await send(agent, "SessionStart", id)).toEqual(neutral);
    const said = await send(agent, "UserPromptSubmit", A, {
      [agent === "antigravity" ? "lastUserInput" : "prompt"]: "$matka start",
    });
    expect(said).toMatchObject({ code: 0, stderr: "" });
    expect(JSON.stringify(JSON.parse(said.stdout))).toContain("now tracking");
    for (const id of [A, B])
      for (const name of ["UserPromptSubmit", "PreToolUse", "PostToolUse"])
        expect(await send(agent, name, id)).toEqual(neutral);
    if (!silent.includes(agent)) {
      expect(await send(agent, "Notification", A)).toEqual(neutral);
      expect((await session(A))?.status).toBe("waiting_for_input");
    }
    for (const id of [A, B]) await send(agent, "Stop", id);
    expect(await session(A)).toMatchObject({
      ...{ agent, status: "idle", tracking: { active: true } },
    });
    expect(await session(B)).toMatchObject({ status: "idle", tracking: null });
    const { events } = await client.request("events", {
      ...{ selector: { agent, id: A }, limit: 50 },
    });
    expect(events.map(({ event }) => event.type)).toEqual([
      ...["prompt.submitted", "tool.started", "tool.finished"],
      ...(silent.includes(agent) ? [] : ["permission.requested"]),
      "turn.completed",
    ]);
    // The test below is about the only one that never says it.
    if (agent === "antigravity") return;
    // Gemini says it three times, and Grok ends its turn once more.
    for (let time = 0; time < 3; time++) await send(agent, "SessionEnd", A);
    if (agent === "grok") await send(agent, "Stop", A, { reason: "shutdown" });
    expect(await session(A)).toMatchObject({
      ...{
        status: "ended",
        tracking: { active: false, events: events.length + 1 },
      },
    });
    expect((await session(B))?.status).toBe("idle");
  },
);

test("setup adds its hooks to each in its own way, and takes them back", async () => {
  const home = temporaryHome();
  const versions = Object.fromEntries(
    guests.map((agent) => [agent, adapters[agent].verifiedVersion]),
  );
  const programs = {
    ...{ grok: "agent-host-2", cursor: "cursor-agent" },
    ...{ copilot: "copilot", gemini: "gemini", antigravity: "agy" },
  };
  const bin = join(home, "bin");
  mkdirSync(join(home, "real"));
  mkdirSync(bin);
  for (const agent of guests) {
    const file = join(home, "real", programs[agent]);
    writeFileSync(file, `#!/bin/sh\necho ${String(versions[agent])}\n`);
    chmodSync(file, 0o755);
    symlinkSync(file, join(bin, agent === "grok" ? "grok" : programs[agent]));
  }
  const matkaHome = join(home, ".matka");
  const context: Context = {
    ...localContext("1.2.3", "direct"),
    daemon: createDaemonClient(matkaHome),
    setup: {
      ...{ home, matkaHome, node: process.execPath, entry: main },
      env: { PATH: `${bin}:/usr/bin:/bin` },
    },
  };
  const run = (...args: string[]) => execute(args, context);
  const read = (agent: Guest) =>
    JSON.parse(
      readFileSync(join(home, files[agent]), "utf8").replace(
        // In Antigravity's file, this is the name of Matka's part.
        ...(['"matka":', '"hooks":'] as const),
      ),
    ) as {
      version?: number;
      hooks: Record<string, Record<string, unknown>[]>;
    };
  const mine = {
    cursor: { version: 1, hooks: { stop: [{ command: "mine" }] } },
    gemini: {
      theme: "x",
      hooks: {
        // Fields of its own, which stand beside the events.
        ...{ enabled: true, disabled: ["mine"], notifications: false },
        AfterAgent: [{ hooks: [{ type: "command", command: "mine" }] }],
      },
    },
  };
  for (const [agent, value] of Object.entries(mine)) {
    const file = join(home, files[agent as Guest]);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(value));
  }

  expect(await run("setup")).toMatchObject({ code: 0 });
  for (const agent of guests) {
    const { version, hooks } = read(agent);
    const wanted = adapters[agent].hooks.map(({ event }) => event);
    expect(Object.keys(hooks)).toEqual(expect.arrayContaining(wanted));
    // One entry of the wrong shape turns off all hooks in Antigravity's file.
    for (const event of wanted)
      expect(hooks[event]?.at(-1)?.["hooks"] !== undefined, event).toBe(
        agent === "antigravity"
          ? ["PreToolUse", "PostToolUse"].includes(event)
          : ["grok", "gemini"].includes(agent),
      );
    expect(version).toBe(["cursor", "copilot"].includes(agent) ? 1 : undefined);
    // None of them needs a skill, and Copilot would expand it first.
    expect(existsSync(join(home, `.${agent}/skills`))).toBe(false);
  }
  expect(read("cursor").hooks["stop"]).toHaveLength(2);
  expect((await run("setup")).message.match(/already set up/gu)).toHaveLength(
    guests.length,
  );
  const doctor = await run("doctor");
  expect(doctor.message).not.toContain("Skill");
  for (const agent of guests) {
    const count = String(adapters[agent].hooks.length);
    expect(doctor.message).toContain(`${count} of ${count} hooks`);
  }

  // Copilot refuses every tool if a hook before it fails.
  const before = read("copilot").hooks["PreToolUse"]?.[0]?.["command"];
  const gone = String(before).replace(process.execPath, "/nowhere/node");
  expect(spawnSync("/bin/sh", ["-c", gone]).status).toBe(0);

  // Antigravity's own switch for the hooks of one program.
  const shared = join(home, files.antigravity);
  const all = JSON.parse(readFileSync(shared, "utf8")) as { matka: object };
  const theirs = { Stop: [{ type: "command", command: "mine" }] };
  const off = { theirs, matka: { enabled: false, ...all.matka } };
  writeFileSync(shared, JSON.stringify(off));
  expect((await run("doctor")).message).toContain("They are turned off in");
  expect((await run("setup")).message).toContain("already set up");

  expect(await run("uninstall")).toMatchObject({ code: 0 });
  for (const agent of ["cursor", "gemini"] as const)
    expect(read(agent)).toEqual(mine[agent]);
  expect(read("antigravity")).toEqual({ theirs });
  for (const agent of ["grok", "copilot"] as const)
    expect(existsSync(dirname(join(home, files[agent])))).toBe(false);
});

test("setup takes a place for Antigravity's state that nobody uses", async () => {
  const home = temporaryHome();
  const matkaHome = join(home, ".matka");
  const program = join(home, "bin/agy");
  mkdirSync(dirname(program));
  writeFileSync(program, "#!/bin/sh\necho 1.6.4\n", { mode: 0o755 });
  const context: Context = {
    ...localContext("1.2.3", "direct"),
    daemon: createDaemonClient(matkaHome),
    setup: {
      ...{ home, matkaHome, node: process.execPath, entry: main },
      env: { PATH: `${dirname(program)}:/usr/bin:/bin` },
    },
  };
  const run = async (...args: string[]) =>
    (await execute(args, context)).message;
  const file = join(home, ".gemini/antigravity-cli/settings.json");
  const read = () =>
    JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
  const write = (value: unknown) => {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(
      file,
      typeof value === "string" ? value : JSON.stringify(value),
    );
  };
  const theirs = { trustedWorkspaces: ["/a"] };
  const mine = { type: "command", command: "mine" };
  const ours: unknown = expect.objectContaining({
    command: expect.stringMatching(/'hook' 'antigravity' 'title'$/u) as unknown,
  });

  // In a file that was not there.
  expect(await run("setup")).toContain("set title, which shows nothing");
  expect(read()).toEqual({ title: ours });
  expect(await run("doctor")).toContain("Sees when it waits for you");
  expect(await run("setup")).toContain("already set up");
  await run("uninstall");
  expect(existsSync(file)).toBe(false);

  // Beside what the person has.
  write(theirs);
  await run("setup");
  expect(read()).toEqual({ ...theirs, title: ours });
  // They take the title for themselves later.
  write({ ...theirs, title: mine });
  expect(await run("doctor")).toContain("not Matka's any more");
  expect(await run("setup")).toContain("set statusLine");
  expect(read()).toEqual({ ...theirs, title: mine, statusLine: ours });
  expect(read()["statusLine"]).toMatchObject({ stack_with_default: true });
  await run("uninstall");
  expect(read()).toEqual({ ...theirs, title: mine });

  // Broken for a while, during which setup ran again.
  write(theirs);
  await run("setup");
  const whole = readFileSync(file, "utf8");
  write("{ // broken");
  await run("setup");
  write(whole);
  await run("uninstall");
  expect(read()).toEqual(theirs);

  // Nothing of theirs is ever replaced, and the rest is still set up.
  for (const value of [{ title: mine, statusLine: mine }, "{ // broken"]) {
    write(value);
    const before = readFileSync(file, "utf8");
    expect(await run("setup")).toContain("Matka will not see when");
    expect(readFileSync(file, "utf8")).toBe(before);
    expect(await run("doctor")).toContain("5 of 5 hooks");
    await run("uninstall");
    expect(readFileSync(file, "utf8")).toBe(before);
  }
});

test("a session of Antigravity ends when its program is gone", async () => {
  const { home, client, session } = await world();
  const programs = [A, B].map((id) => {
    const program = spawn("sleep", ["60"], { stdio: "ignore" });
    onTestFinished(() => void program.kill("SIGKILL"));
    return { id, program };
  });
  const say = (id: string, event: string, pid: number | undefined) =>
    handleHook(
      ...(["antigravity", event] as const),
      Readable.from([
        Buffer.from(JSON.stringify(payload("antigravity", event, id))),
      ]),
      client,
      { home, findAgent: () => Promise.resolve(pid) },
    );
  for (const { id, program } of programs) {
    await say(id, "SessionStart", program.pid);
    await client.request("track", { selector: { agent: "antigravity", id } });
    await say(id, "PreInvocation", program.pid);
  }
  const [first] = programs;
  const gone = once(first?.program ?? new EventEmitter(), "exit");
  first?.program.kill("SIGKILL");
  await gone;
  expect(await session(A)).toMatchObject({
    ...{ status: "ended", tracking: { active: false } },
  });
  expect(await session(B)).toMatchObject({
    ...{ status: "working", tracking: { active: true } },
  });
  const { events } = await client.request("events", {
    ...{ selector: { agent: "antigravity", id: A }, limit: 50 },
  });
  expect(events.map(({ event }) => event.type)).toEqual([
    ...["prompt.submitted", "session.ended"],
  ]);
  // Opened again by hand, and nobody chose that one yet.
  await say(A, "PreInvocation", process.pid);
  expect(await session(A)).toMatchObject({
    ...{ status: "working", tracking: null },
  });
  // Without a known program nothing is guessed.
  await say(B, "Stop", undefined);
  expect((await session(B))?.status).toBe("idle");
});

test("a run whose session was closed from outside can have it again", async () => {
  const { home, matkaHome, client, session } = await world();
  const runs = new Runs(matkaHome);
  const { id: managedRun } = runs.create("antigravity");
  runs.running(managedRun);
  const program = spawn("sleep", ["60"], { stdio: "ignore" });
  onTestFinished(() => void program.kill("SIGKILL"));
  const say = (event: string, pid: number | undefined) =>
    handleHook(
      ...(["antigravity", event] as const),
      Readable.from([
        Buffer.from(JSON.stringify(payload("antigravity", event, A))),
      ]),
      client,
      { home, managedRun, findAgent: () => Promise.resolve(pid) },
    );
  await say("SessionStart", program.pid);
  expect(await session(A)).toMatchObject({ tracking: { active: true } });
  const gone = once(program, "exit");
  program.kill("SIGKILL");
  await gone;
  expect((await session(A))?.status).toBe("ended");
  await say("SessionStart", process.pid);
  expect(await session(A)).toMatchObject({
    ...{ status: "idle", tracking: { active: true } },
  });
});

test("Cursor asks when an announced command does not start", async () => {
  const { home, client, session } = await world();
  // Plays Cursor: its commands are children of this program.
  const program = spawn(
    process.execPath,
    [
      "-e",
      // Something of its own at first, then the command in a shell.
      `const { spawn } = require("node:child_process");
      process.stdin.on("data", (key) => String(key) === "other"
        ? spawn("sleep", ["30"]) : spawn("sh", ["-c", "sleep 30; true"]))`,
    ],
    { stdio: ["pipe", "ignore", "ignore"], detached: true },
  );
  const { pid = 0 } = program;
  onTestFinished(() => void process.kill(-pid, "SIGKILL"));
  const say = (event: string, changes = {}) =>
    handleHook(
      ...(["cursor", event] as const),
      Readable.from([
        Buffer.from(JSON.stringify(payload("cursor", event, A, changes))),
      ]),
      client,
      { home, env: own, findAgent: () => Promise.resolve(pid) },
    );
  await say("beforeSubmitPrompt");
  await client.request("track", { selector: { agent: "cursor", id: A } });
  await say("preToolUse");
  expect((await session(A))?.status).toBe("working");
  const becomes = (status: string) =>
    vi.waitFor(
      async () => {
        expect((await session(A))?.status).toBe(status);
      },
      { timeout: 10_000, interval: 200 },
    );
  await becomes("waiting_for_input");
  program.stdin.write("other");
  await new Promise((done) => setTimeout(done, 2_500));
  expect((await session(A))?.status).toBe("waiting_for_input");
  program.stdin.write("allowed");
  await becomes("working");
  await say("postToolUse");
  await say("stop");
  const { events } = await client.request("events", {
    ...{ selector: { agent: "cursor", id: A }, limit: 50 },
  });
  expect(events.map(({ event }) => event)).toEqual([
    { type: "tool.started", tool: "Shell" },
    { type: "permission.requested", tool: "Shell" },
    { type: "permission.answered" },
    { type: "tool.finished", tool: "Shell" },
    { type: "turn.completed" },
  ]);
  // Its program is known only for this. Cursor says itself when it ends.
  process.kill(-pid, "SIGKILL");
  expect((await session(A))?.status).toBe("idle");
});

test("Antigravity's title says when it waits, and shows nothing", async () => {
  const { home, send, session, all } = await world();
  const title = (id: string, state: string, isAsking = false) =>
    hook(home, "antigravity", "title", {
      ...{ cwd: "/nowhere", session_id: id, conversation_id: id },
      ...{ agent_state: state, email: "person@example.com" },
      ...(isAsking ? { tool_confirmation_pending: true } : {}),
    });
  // It is no proof that somebody opened a conversation.
  expect(await title(A, "working")).toEqual(neutral);
  expect(await all()).toEqual([]);
  await send("antigravity", "UserPromptSubmit", A);
  await send("antigravity", "PreToolUse", A);
  expect(await title(A, "tool_use", true)).toEqual(neutral);
  expect((await session(A))?.status).toBe("waiting_for_input");
  await title(A, "working");
  expect((await session(A))?.status).toBe("working");
  await title(A, "tool_use", true);
  await title(A, "idle");
  await vi.waitFor(
    async () => {
      expect((await session(A))?.status).toBe("interrupted");
    },
    { timeout: 8_000, interval: 200 },
  );
});

test("the program that runs a hook is found through its shell", async () => {
  const run = (line: string) =>
    new Promise<string>((done) => {
      const child = spawn("sh", ["-c", line]);
      let text = String(child.pid);
      child.stdout.on("data", (chunk) => (text += " " + String(chunk).trim()));
      child.on("close", () => {
        done(text);
      });
    });
  const module = join(import.meta.dirname, "../dist/local/ancestor.js");
  const code = `import(${JSON.stringify(module)}).then(async ({ agentProcess }) => console.log(await agentProcess()))`;
  const call = `'${process.execPath}' -e '${code}'`;
  // The shell stays between the two, or puts the hook in its own place.
  for (const line of [`${call}; true`, `exec ${call}`])
    expect((await run(line)).split(" ")[1]).toBe(String(process.pid));
  expect(await agentProcess(2 ** 30)).toBeUndefined();
});

test("Cursor's own app and its subagents never become sessions", async () => {
  const { home, send, all } = await world();
  // The app runs the same file of hooks, without the mark of the terminal.
  const start = payload("cursor", "sessionStart", B);
  await hook(home, "cursor", "sessionStart", start);
  expect(await all()).toEqual([]);
  await send("cursor", "SessionStart", A);
  // Nobody started or prompted this one, so it works for another session.
  for (const name of ["PreToolUse", "PostToolUse"])
    await send("cursor", name, B);
  expect((await all()).map(({ sessionId }) => sessionId)).toEqual([A]);
});

test("a prompt proves that Cursor resumed what Matka asked for", async () => {
  const { send, session, client } = await world();
  const claim = randomUUID();
  const expecting = { agent: "cursor", sessionId: A, claim } as const;
  await client.request("expect", { ...expecting, step: "wait" });
  // Not from another terminal, and not another conversation.
  await send("cursor", "UserPromptSubmit", A, {}, { MATKA_RUN: randomUUID() });
  await send("cursor", "UserPromptSubmit", B, {}, { MATKA_RUN: claim });
  for (const id of [A, B]) expect((await session(id))?.tracking).toBeNull();
  await send("cursor", "UserPromptSubmit", A, {}, { MATKA_RUN: claim });
  expect(await session(A)).toMatchObject({
    ...{ status: "working", tracking: { active: true } },
  });
  const events = async () =>
    (
      await client.request("events", {
        ...{ selector: { agent: "cursor", id: A }, limit: 50 },
      })
    ).events.map(({ event }) => event.type);
  // Only once. Later prompts are just prompts.
  const first = await events();
  await send("cursor", "Stop", A, {}, { MATKA_RUN: claim });
  await send("cursor", "UserPromptSubmit", A, {}, { MATKA_RUN: claim });
  expect(await events()).toEqual([
    ...[...first, "turn.completed", "prompt.submitted"],
  ]);
});

test.each(["copilot", "antigravity"] as const)(
  "%s: the first prompt may arrive before the start of its session",
  async (agent) => {
    const { matkaHome, send, session, client } = await world();
    const runs = new Runs(matkaHome);
    onTestFinished(() => {
      runs.close();
    });
    const { id: run } = runs.create(agent);
    runs.running(run);
    const env = { MATKA_RUN: run };
    // They are two processes, so on a busy computer either can be first.
    for (const name of [
      ...["UserPromptSubmit", "SessionStart", "PreToolUse", "PostToolUse"],
      "Stop",
    ])
      await send(agent, name, A, {}, env);
    expect(await session(A)).toMatchObject({
      ...{
        status: "idle",
        tracking: { active: true },
        managed: { runId: run },
      },
    });
    const events = async (id: string) =>
      (
        await client.request("events", { selector: { agent, id }, limit: 50 })
      ).events.map(({ event }) => event.type);
    expect(await events(A)).toEqual([
      ...["prompt.submitted", "tool.started", "tool.finished"],
      "turn.completed",
    ]);
    // Another conversation with the same mark is not the one of the run.
    await send(agent, "UserPromptSubmit", B, {}, env);
    expect(await session(B)).toMatchObject({ tracking: null });
    if (agent === "antigravity") return;
    // Chosen with the very first words of a resumed conversation.
    await send(agent, "SessionEnd", B);
    await send(agent, "UserPromptSubmit", B, { prompt: "$matka start" });
    await send(agent, "SessionStart", B, { source: "resume" });
    expect((await session(B))?.tracking?.active).toBe(true);
    // The next start is another one.
    await send(agent, "SessionStart", B, { source: "resume" });
    expect((await session(B))?.tracking).toBeNull();
  },
);

test("a run whose terminal can show other sessions is not sent", async () => {
  const { home, matkaHome, client } = await world();
  const runs = new Runs(matkaHome);
  const upload = async (agent: "gemini" | "codex", session: string) => {
    const { id } = runs.create(agent);
    runs.running(id);
    const event = "SessionStart";
    const body = payload(agent, event, session, { source: "startup" });
    await hook(home, agent, event, body, { MATKA_RUN: id });
    expect(runs.get(id)).toMatchObject({ session, sessionOpen: true });
    return client
      .request("upload", {
        run: id,
        destination: { server: "http://127.0.0.1:9", deviceId: randomUUID() },
      })
      .then(
        () => "sent",
        (error: unknown) => (error as { code: string }).code,
      );
  };
  expect(await upload("gemini", A)).toBe("unavailable");
  // Codex gets as far as the question whether the session is shared.
  expect(await upload("codex", B)).toBe("not_shared");
  runs.close();
});

test("remote answers are refused before anyone could wait for them", async () => {
  const { home, client, send } = await world();
  const destination = { server: "http://127.0.0.1:9", deviceId: randomUUID() };
  const turnOn = (agent: Guest | "codex", id: string, prompts?: true) =>
    client
      .request("remote", {
        ...{ selector: { agent, id }, destination },
        ...(prompts ? { prompts } : {}),
      })
      .then(
        () => "on",
        (error: unknown) => (error as { code: string }).code,
      );
  for (const agent of guests) {
    await send(agent, "SessionStart", A);
    await client.request("track", { selector: { agent, id: A } });
    expect(await turnOn(agent, A)).toBe("unavailable");
    expect(await turnOn(agent, A, true)).toBe("unavailable");
  }
  // Codex gets as far as the question whether this machine is paired.
  const body = payload("codex", "SessionStart", B, { source: "startup" });
  await hook(home, "codex", "SessionStart", body);
  expect(await turnOn("codex", B)).toBe("not_paired");
});
