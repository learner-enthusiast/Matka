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
import { afterEach, beforeEach, expect, it } from "vitest";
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
  } = {},
) {
  const calls: Call[] = [];
  const http = createServer().listen(path);
  await once(http, "listening");
  const sockets = new WebSocketServer({ server: http });
  sockets.on("connection", (socket) => {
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
          thread: { id: THREAD, status: { type: options.status ?? "idle" } },
        });
      else if (call.method !== "turn/start") answer({});
      else if (options.onStart === "drop") socket.terminate();
      else if (options.onStart === "error")
        socket.send(JSON.stringify({ id: call.id, error: { code: 1 } }));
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
