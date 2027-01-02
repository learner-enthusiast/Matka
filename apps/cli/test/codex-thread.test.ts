import { once } from "node:events";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
} from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WebSocketServer } from "ws";
import { codexThreads } from "../src/remote/codex-thread.ts";

const THREAD = "01a2acad-8f02-7912-8bba-b6ef5de7ff9c";
type Call = { id?: number; method: string; params: Record<string, unknown> };
let root: string;
const closing: (() => void)[] = [];
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "matka-codex-"));
});
afterEach(() => {
  for (const close of closing.splice(0)) close();
  rmSync(root, { recursive: true, force: true });
});

/** Answers like Codex 0.180, from recorded replies. */
async function server(
  path: string,
  options: {
    status?: string;
    loaded?: string[];
    onStart?: "error" | "drop";
    flags?: string[];
    turn?: string;
    read?: string;
    ended?: boolean;
    more?: boolean;
  } = {},
) {
  const calls: Call[] & { say?: (message: object) => void } = [];
  const http = createServer().listen(path);
  await once(http, "listening");
  const sockets = new WebSocketServer({ server: http });
  sockets.on("connection", (socket) => {
    calls.say = (message) => {
      socket.send(JSON.stringify(message));
    };
    socket.on("message", (data: Buffer) => {
      const call = JSON.parse(data.toString("utf8")) as Call;
      calls.push(call);
      if (call.id === undefined) return;
      const answer = (result: object) => {
        socket.send(JSON.stringify({ id: call.id, result }));
      };
      if (call.method === "thread/loaded/list")
        answer({ data: options.loaded ?? [THREAD], nextCursor: null });
      else if (call.method === "thread/read")
        answer({
          thread: {
            id: THREAD,
            status: {
              type: options.status ?? "idle",
              activeFlags: options.flags ?? [],
            },
          },
        });
      else if (call.method === "thread/turns/list")
        answer({
          data: [
            {
              ...{ id: "running", status: options.turn ?? "inProgress" },
              completedAt: options.ended ? 1 : null,
            },
          ],
        });
      else if (call.method === "thread/items/list")
        answer({
          data: [
            { item: { type: "agentMessage" } },
            { item: { type: "userMessage", clientId: options.read ?? null } },
          ],
          nextCursor: options.more ? "more" : null,
        });
      else if (!/\/(?:start|steer)$/u.test(call.method)) answer({});
      else if (options.onStart === "drop") socket.terminate();
      else if (options.onStart === "error")
        socket.send(JSON.stringify({ id: call.id, error: { code: 1 } }));
      else if (call.method === "turn/steer") answer({ turnId: "running" });
      else answer({ turn: { id: "turn" } });
    });
  });
  closing.push(() => {
    for (const socket of sockets.clients) socket.terminate();
    http.close();
  });
  return calls;
}
/** Codex links from its home to a socket in a directory of its own. */
function linked(mode = 0o700) {
  const control = join(root, "app-server-control");
  const actual = join(root, "daemon");
  mkdirSync(control);
  mkdirSync(actual);
  chmodSync(actual, mode);
  symlinkSync(join(actual, "s"), join(control, "app-server-control.sock"));
  return join(actual, "s");
}
const threads = () => codexThreads({ CODEX_HOME: root });

it("reaches Codex through the link that it creates", async () => {
  const calls = await server(linked());
  expect(await threads().isIdle(THREAD)).toBe(true);
  expect(await threads().send(THREAD, "two\nlines")).toBe("started");
  expect(calls.filter(({ method }) => method === "turn/start")).toEqual([
    expect.objectContaining({
      params: {
        threadId: THREAD,
        input: [{ type: "text", text: "two\nlines" }],
      },
    }),
  ]);
});
it("trusts no socket that others could replace", async () => {
  const calls = await server(linked(0o777));
  expect(await threads().isIdle(THREAD)).toBe(false);
  expect(await threads().send(THREAD, "x")).toBe("unavailable");
  expect(calls).toEqual([]);
});
it("sends nothing to a session that is busy or not loaded", async () => {
  const path = linked();
  const calls = await server(path, { status: "active" });
  expect(await threads().send(THREAD, "x")).toBe("unavailable");
  for (const close of closing.splice(0)) close();
  rmSync(path, { force: true });
  calls.push(...(await server(path, { loaded: [] })));
  expect(await threads().send(THREAD, "x")).toBe("unavailable");
  expect(calls.some(({ method }) => method === "turn/start")).toBe(false);
});
it("tells a refusal from an answer that never came", async () => {
  const path = linked();
  await server(path, { onStart: "error" });
  expect(await threads().send(THREAD, "x")).toBe("unavailable");
  for (const close of closing.splice(0)) close();
  rmSync(path, { force: true });
  await server(path, { onStart: "drop" });
  expect(await threads().send(THREAD, "x")).toBe("uncertain");
});
it("is not idle without a server", async () => {
  linked();
  expect(await threads().isIdle(THREAD)).toBe(false);
});

const effects = (calls: Call[]) =>
  calls.filter(({ method }) => method.startsWith("turn/"));
it("adds a message to the turn that is running, even while it asks", async () => {
  const calls = await server(linked(), {
    ...{ status: "active", flags: ["waitingOnApproval"] },
  });
  expect(
    await threads().prompt(THREAD, { id: "m", text: "steer" }, () => true),
  ).toEqual({ turnId: "running" });
  expect(effects(calls)).toMatchObject([
    {
      method: "turn/steer",
      params: {
        ...{ threadId: THREAD, expectedTurnId: "running" },
        clientUserMessageId: "m",
        input: [{ type: "text", text: "steer" }],
      },
    },
  ]);
});
it("starts a turn with a message while idle, unless told to stop", async () => {
  const calls = await server(linked());
  expect(
    await threads().prompt(THREAD, { id: "m", text: "x" }, () => false),
  ).toBe("unavailable");
  expect(effects(calls)).toEqual([]);
  expect(
    await threads().prompt(THREAD, { id: "m", text: "x" }, () => true),
  ).toEqual({ turnId: "turn" });
  expect(effects(calls).map(({ method }) => method)).toEqual(["turn/start"]);
});
it.each([
  ["Codex waits for typed input", { flags: ["waitingOnUserInput"] }],
  ["the turn just ended", { turn: "completed" }],
  ["another process has the session", { loaded: [] }],
  ["the session is broken", { status: "systemError" }],
])("gives no message while %s", async (_name, options) => {
  const calls = await server(linked(), { status: "active", ...options });
  let begun = false;
  const begin = () => (begun = true);
  expect(await threads().prompt(THREAD, { id: "m", text: "x" }, begin)).toBe(
    "unavailable",
  );
  expect(begun).toBe(false);
  expect(effects(calls)).toEqual([]);
});
it("knows a refused message from one that may have arrived", async () => {
  const path = linked();
  await server(path, { status: "active", onStart: "error" });
  expect(
    await threads().prompt(THREAD, { id: "m", text: "x" }, () => true),
  ).toBe("unavailable");
  for (const close of closing.splice(0)) close();
  rmSync(path, { force: true });
  await server(path, { status: "active", onStart: "drop" });
  expect(
    await threads().prompt(THREAD, { id: "m", text: "x" }, () => true),
  ).toBe("uncertain");
});

it.each([
  ["read", { read: "m" }],
  ["read", { read: "m", turn: "interrupted", ended: true }],
  ["waiting", {}],
  // Codex lists a turn like this for a moment while it starts.
  ["waiting", { turn: "interrupted" }],
  ["interrupted", { turn: "interrupted", ended: true }],
  ["dropped", { turn: "completed", ended: true, read: "another" }],
  ["unknown", { turn: "completed", ended: true, more: true }],
])("finds out that a message is %s", async (fate, options) => {
  await server(linked(), options);
  const message = { id: "m", turnId: "running" };
  expect(await threads().fate(THREAD, message)).toBe(fate);
  expect(await threads().fate(THREAD, { ...message, turnId: "gone" })).toBe(
    fate === "read" ? "read" : "unknown",
  );
});

it("runs its own commands by their calls, only while idle", async () => {
  const path = linked();
  const calls = await server(path);
  const run = (begin = () => true) =>
    threads().command(THREAD, "compact", begin);
  expect(await run(() => false)).toBe("unavailable");
  expect(calls.some(({ method }) => method.endsWith("/start"))).toBe(false);
  expect(await run()).toBe("started");
  expect(await threads().command(THREAD, "review", () => true)).toBe("started");
  expect(
    calls
      .filter(({ method }) => method.endsWith("/start"))
      .map(({ method, params }) => [method, params]),
  ).toEqual([
    ["thread/compact/start", { threadId: THREAD }],
    [
      "review/start",
      { threadId: THREAD, target: { type: "uncommittedChanges" } },
    ],
  ]);
  const cases: [Parameters<typeof server>[1], string][] = [
    [{ status: "active" }, "unavailable"],
    [{ loaded: [] }, "unavailable"],
    [{ onStart: "error" }, "unavailable"],
    [{ onStart: "drop" }, "uncertain"],
  ];
  for (const [options, result] of cases) {
    for (const close of closing.splice(0)) close();
    rmSync(path, { force: true });
    await server(path, options);
    expect(await run()).toBe(result);
  }
});

describe("questions of Codex", () => {
  const question = (id: number, more: object = {}) => ({
    ...{ id, method: "item/tool/requestUserInput" },
    params: {
      ...{ threadId: THREAD, turnId: "t", itemId: "i" },
      questions: [
        {
          ...{ id: "colour", header: "Colour", question: "Which?" },
          ...{ isOther: true, isSecret: false },
          options: [{ label: "Red", description: "Warm" }, { label: "Blue" }],
          ...more,
        },
      ],
    },
  });
  const follow = async (options: Parameters<typeof server>[1] = {}) => {
    const calls = await server(linked(), { status: "active", ...options });
    const heard: { questions: unknown; gone: AbortSignal }[] = [];
    const answers: ((given: string[] | undefined) => void)[] = [];
    const over = new AbortController();
    const followed = threads().questions(
      THREAD,
      (questions, gone) => {
        heard.push({ questions, gone });
        return new Promise((resolve) => answers.push(resolve));
      },
      over.signal,
    );
    const replies = () =>
      calls.filter((call) => !("method" in call) && "result" in call);
    return { calls, heard, answers, over, followed, replies };
  };
  const ready = (calls: Call[]) =>
    vi.waitFor(() => {
      expect(calls.at(-1)).toMatchObject({
        method: "thread/resume",
        params: { threadId: THREAD, excludeTurns: true },
      });
    });

  it("are heard and answered, while approvals are left alone", async () => {
    const { calls, heard, answers, over, followed, replies } = await follow();
    await ready(calls);
    // Its number equals one of ours.
    calls.say?.({
      ...{ id: 1, method: "item/commandExecution/requestApproval" },
      params: { threadId: THREAD },
    });
    calls.say?.(question(2));
    await vi.waitFor(() => {
      expect(heard).toHaveLength(1);
    });
    expect(heard[0]?.questions).toEqual([
      {
        ...{ text: "Which?", header: "Colour", multiple: false },
        options: [{ label: "Red", description: "Warm" }, { label: "Blue" }],
      },
    ]);
    answers[0]?.(["Blue"]);
    await vi.waitFor(() => {
      expect(replies()).toEqual([
        { id: 2, result: { answers: { colour: { answers: ["Blue"] } } } },
      ]);
    });
    over.abort();
    await followed;
    expect(replies()).toHaveLength(1);
  });
  it("that were answered in the terminal are not answered again", async () => {
    const { calls, heard, answers, over, followed, replies } = await follow();
    await ready(calls);
    calls.say?.(question(0));
    await vi.waitFor(() => {
      expect(heard).toHaveLength(1);
    });
    calls.say?.({
      method: "serverRequest/resolved",
      params: { threadId: THREAD, requestId: 0 },
    });
    await vi.waitFor(() => {
      expect(heard[0]?.gone.aborted).toBe(true);
    });
    answers[0]?.(["Blue"]);
    over.abort();
    await followed;
    expect(replies()).toEqual([]);
  });
  it("for a secret stay in the terminal", async () => {
    const { calls, heard, over, followed } = await follow();
    await ready(calls);
    calls.say?.(question(1, { isSecret: true }));
    calls.say?.(question(2));
    await vi.waitFor(() => {
      expect(heard).toHaveLength(1);
    });
    over.abort();
    await followed;
    // Nobody waits for an answer that can no longer be given.
    expect(heard[0]?.gone.aborted).toBe(true);
  });
  it("never load a session that is not open", async () => {
    const { calls, followed } = await follow({ loaded: [] });
    await followed;
    expect(calls.map(({ method }) => method)).not.toContain("thread/resume");
  });
});
