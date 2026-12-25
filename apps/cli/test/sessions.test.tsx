import { join } from "node:path";
import type { AgentKind, LifecycleEvent } from "@matka/protocol";
import { cleanup, render } from "ink-testing-library";
import {
  afterEach,
  beforeEach,
  expect,
  onTestFinished,
  test,
  vi,
} from "vitest";
import { execute, type Context } from "../src/commands/registry.ts";
import { createDaemonClient, type DaemonClient } from "../src/local/client.ts";
import { startDaemon } from "../src/local/daemon.ts";
import { App } from "../src/ui/App.tsx";
import { temporaryHome } from "./helpers.ts";

const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
let client: DaemonClient;
let direct: Context;
let interactive: Context;
let close: () => Promise<void>;
afterEach(cleanup);
beforeEach(async () => {
  const home = join(temporaryHome(), "m");
  const daemon = await startDaemon({ home });
  close = daemon.close;
  onTestFinished(daemon.close);
  client = createDaemonClient(home);
  direct = {
    ...{ version: "1.2.3", machine: "workstation", os: "Linux" },
    mode: "direct",
    signal: new AbortController().signal,
    auth: {
      login: () => Promise.reject(new Error("unused")),
      logout: () => Promise.reject(new Error("unused")),
      status: () =>
        Promise.resolve({
          code: 1,
          kind: "warning",
          message: "Paired with https://matka.example, but not verified.",
        }),
    },
    daemon: client,
    env: {},
  };
  interactive = { ...direct, mode: "interactive" };
});
const observe = (
  sessionId: string,
  event: LifecycleEvent,
  agent: AgentKind = "codex",
) =>
  client.request("observe", {
    observation: {
      ...{ agent, sessionId, event },
      occurredAt: new Date().toISOString(),
    },
  });
const start: LifecycleEvent = { type: "session.started", source: "startup" };
const run = (...args: string[]) => execute(args, direct);

test("tracks by full ID or suffix, repeatedly, and reports changes", async () => {
  await observe(A, start);
  expect((await run("track", A)).message).toMatch(/^Tracking Codex/u);
  expect((await run("track", "codex:0000000a")).message).toMatch(/^Already/u);
  await observe(A, { type: "tool.finished", tool: "Bash", failed: true });
  expect((await run("events", A)).message).toMatch(
    /^1 {2}\S+Z {2}tool\.finished Bash failed$/u,
  );
  expect((await run("untrack", A)).message).toContain("deleted its events");
  expect((await run("untrack", A)).message).toContain("was not tracked");
});

test("refuses missing, unknown, ambiguous and malformed selections", async () => {
  await observe(A, start);
  await observe(A, start, "claude_code");
  for (const args of [[], [A, B], ["x"], ["--current"], ["--all"]])
    expect(await run("track", ...args)).toEqual({
      code: 1,
      message: "Usage: track <session>",
    });
  expect((await run("track", A)).message).toContain("Several sessions match");
  expect((await run("track", B)).message).toContain("No such session");
  expect((await run("status")).message).toContain("0 tracked");
  expect((await run("track", "claude:" + A)).code).toBe(0);
});

test("a model's shell cannot opt a session in", async () => {
  await observe(A, start);
  for (const env of [{ CLAUDECODE: "1" }, { CODEX_THREAD_ID: A }]) {
    const result = await execute(["track", A], { ...direct, env });
    expect(result.code).toBe(1);
    expect(result.message).toContain("your own terminal");
  }
  expect((await client.request("status", {})).tracked).toBe(0);
});

test("status keeps pairing and daemon apart", async () => {
  const before = await run("status");
  expect(before).toMatchObject({ code: 1, kind: "warning" });
  expect(before.message).toContain("not verified");
  expect(before.message).toContain("Daemon: running, 0 open sessions seen");
  await close();
  const after = await run("status");
  expect(after.message).toContain("not verified");
  expect(after.message).toContain("Daemon: not running");
  expect((await run("sessions")).message).toContain("daemon is not running");
});

test("/track opens a picker that needs a deliberate choice", async () => {
  await observe(A, start);
  // Lists are ordered by milliseconds.
  await new Promise((resolve) => setTimeout(resolve, 5));
  await observe(B, start);
  const ui = render(<App context={interactive} />);
  const shows = (text: string) =>
    vi.waitFor(() => {
      expect(ui.lastFrame()).toContain(text);
    });
  const tracked = async () => (await client.request("status", {})).tracked;
  const open = async () => {
    ui.stdin.write("/track");
    await shows("Track one session");
    ui.stdin.write("\r");
    await shows("Track which session?");
  };
  await open();
  // Nothing is preselected, so a second Enter does nothing.
  expect(ui.lastFrame()).not.toMatch(/› codex/u);
  ui.stdin.write("\r");
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(await tracked()).toBe(0);
  ui.stdin.write("\x1b");
  await vi.waitFor(() => {
    expect(ui.lastFrame()).not.toContain("Track which session?");
  });

  await open();
  // Newest first: B, then A.
  ui.stdin.write("\x1b[B");
  await shows("› codex:0000000b");
  ui.stdin.write("\x1b[B");
  await shows("› codex:0000000a");
  ui.stdin.write("\r");
  await shows("Done  Tracking Codex session 0000000a");
  const { sessions } = await client.request("sessions", {});
  expect(
    sessions.filter(({ tracking }) => tracking).map((item) => item.sessionId),
  ).toEqual([A]);
});

test("a session resumed since it was listed is not tracked by its old entry", async () => {
  await observe(A, start);
  const { choose } = await execute(["track"], interactive);
  const [option] = choose?.options ?? [];
  await observe(A, { type: "session.started", source: "resume" });
  const result = await execute(option?.args ?? [], interactive);
  expect(result).toMatchObject({ code: 1 });
  expect(result.message).toContain("choose it again");
  expect((await client.request("status", {})).tracked).toBe(0);
});

test("untracking while events arrive leaves nothing behind", async () => {
  await observe(A, start);
  await run("track", A);
  const event: LifecycleEvent = { type: "tool.started", tool: "Bash" };
  const flood = Array.from({ length: 30 }, () => observe(A, event));
  const untracked = client.request("untrack", { selector: { id: A } });
  await Promise.all([...flood, untracked]);
  await expect(
    client.request("events", { selector: { id: A }, limit: 5 }),
  ).rejects.toMatchObject({ code: "not_tracked" });
});
