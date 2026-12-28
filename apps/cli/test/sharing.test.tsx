import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { join } from "node:path";
import type {
  ContinueRunRequest,
  ContinueRunResponse,
  EndRunRequest,
  IngestRequest,
  LifecycleEvent,
} from "@matka/protocol";
import { cleanup, render } from "ink-testing-library";
import {
  afterEach,
  beforeEach,
  expect,
  onTestFinished,
  test,
  vi,
} from "vitest";
import { ApiError } from "../src/auth/api.ts";
import { Store } from "../src/auth/store.ts";
import { execute, type Context } from "../src/commands/registry.ts";
import { createDaemonClient, type DaemonClient } from "../src/local/client.ts";
import { startDaemon, type Daemon } from "../src/local/daemon.ts";
import { App } from "../src/ui/App.tsx";
import { temporaryHome } from "./helpers.ts";

const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const server = "https://matka.example";
let home: string;
let store: Store;
let client: DaemonClient;
let daemon: Daemon;
let context: Context;
let online: boolean;
let batches: IngestRequest[];
let ends: EndRunRequest[];
let asked: ContinueRunRequest[];
/** What the server says about a conversation. */
let known: (body: ContinueRunRequest) => ContinueRunResponse;

/** Finds the run among what was delivered, as the real server does. */
function fromBatches(body: ContinueRunRequest): ContinueRunResponse {
  const mine = batches.filter(
    ({ run: shared }) => shared.agentSessionId === body.agentSessionId,
  );
  const last = mine.at(-1);
  const event = last?.events.at(-1);
  if (!last || !event) return { status: "none" };
  return {
    ...{ status: "found", runId: last.run.id, lastSeq: event.seq },
    ...{ startedAt: last.run.startedAt, lastEventAt: event.occurredAt },
    endReason: ends.at(-1)?.reason ?? "resumed",
  };
}
afterEach(cleanup);

const api = () => ({
  ingest: (_token: string, body: IngestRequest) => {
    if (!online) return Promise.reject(new ApiError("unreachable"));
    batches.push(body);
    return Promise.resolve({
      status: "committed" as const,
      committedSeq: body.events.at(-1)?.seq ?? "",
      ...{ accepted: body.events.length, duplicates: 0 },
    });
  },
  endRun: (_token: string, body: EndRunRequest) => {
    if (!online) return Promise.reject(new ApiError("unreachable"));
    ends.push(body);
    return Promise.resolve({ status: "ended" as const });
  },
  continueRun: (_token: string, body: ContinueRunRequest) => {
    if (!online) return Promise.reject(new ApiError("unreachable"));
    asked.push(body);
    return Promise.resolve(known(body));
  },
});
async function restart() {
  daemon = await startDaemon({
    ...{ home, link: false },
    sharing: { api, minIntervalMs: 1 },
  });
  const { close } = daemon;
  onTestFinished(() => close());
}
const pair = (deviceId: string = randomUUID()) =>
  store.saveCredentials({
    ...{ version: 1, server, webOrigin: server, deviceId },
    token: "matka_dev_" + randomUUID().replaceAll("-", "").padEnd(43, "x"),
    expiresAt: "2099-01-01T00:00:00.000Z",
  });
beforeEach(async () => {
  home = join(temporaryHome(), "m");
  store = new Store(home);
  [online, batches, ends, asked] = [true, [], [], []];
  known = fromBatches;
  await restart();
  await pair();
  client = createDaemonClient(home);
  const unused = () => Promise.reject(new Error("unused"));
  context = {
    ...{ version: "1.2.3", machine: "workstation", os: "Linux" },
    ...{ mode: "direct", signal: new AbortController().signal },
    ...{ daemon: client, store, env: {} },
    auth: {
      ...{ login: unused, status: unused },
      logout: async () => {
        await store.clearCredentials();
        return { code: 0, message: "Logged out." };
      },
    },
  };
});
const observe = (sessionId: string, event: LifecycleEvent) =>
  client.request("observe", {
    observation: {
      ...{ agent: "codex", sessionId, event, hook: "PreToolUse" },
      occurredAt: new Date().toISOString(),
    },
  });
const opened: LifecycleEvent = { type: "session.started", source: "startup" };
const tool: LifecycleEvent = { type: "tool.started", tool: "PrivateTool" };
const run = (...args: string[]) => execute(args, context);
const events = () => batches.flatMap((batch) => batch.events);
const sync = async () => (await client.request("status", {})).sync;
const delivered = (count: number) =>
  vi.waitFor(() => {
    expect(events()).toHaveLength(count);
  });
async function shareA() {
  await observe(A, opened);
  await run("track", A);
  const result = await run("share", A, "--yes");
  expect(result).toMatchObject({ code: 0, kind: "success" });
}

test("tracking alone sends nothing, and sharing needs a confirmation", async () => {
  await observe(A, opened);
  expect((await run("share", A)).message).toContain("not tracked");
  await run("track", A);
  await observe(A, tool);
  const preview = await run("share", A);
  expect(preview.message).toContain(server);
  expect(preview.message).toContain("Codex session 0000000a");
  expect(preview.message).toContain("Never sent: prompts");
  expect(preview.message).toContain("Nothing is shared yet");
  expect(await sync()).toMatchObject({ state: "off", shared: 0, queued: 0 });
  expect(batches).toEqual([]);
  for (const args of [[], [A, "--now"], [A, "--yes", B], ["--all", "--yes"]])
    expect((await run("share", ...args)).message).toContain("Usage: share");
});

test("sharing starts at sequence 1 with a snapshot and no history", async () => {
  await observe(A, opened);
  await run("track", A);
  await observe(A, { type: "prompt.submitted" });
  await run("share", A, "--yes");
  await observe(A, tool);
  await delivered(2);
  expect(events()).toMatchObject([
    { seq: "1", status: "working", event: { type: "tracking.started" } },
    {
      ...{ seq: "2", status: "working", hook: "PreToolUse" },
      event: { type: "tool.started", category: "other" },
    },
  ]);
  expect(JSON.stringify(batches)).not.toContain("PrivateTool");
  // The shared run has its own ID.
  const { sessions } = await client.request("sessions", {});
  expect(sessions[0]?.sharing?.runId).toBe(batches[0]?.run.id);
  expect(sessions[0]?.tracking?.runId).not.toBe(batches[0]?.run.id);
  expect((await run("share", A, "--yes")).message).toMatch(/^Already sharing/u);
});

test("another session in the same place is never sent", async () => {
  await observe(B, opened);
  await run("track", B);
  await shareA();
  for (let count = 0; count < 5; count++)
    await Promise.all([observe(A, tool), observe(B, tool)]);
  await delivered(6);
  expect(
    new Set(batches.map(({ run: shared }) => shared.agentSessionId)),
  ).toEqual(new Set([A]));
});

test("unshare deletes what waits, ends the run and keeps local tracking", async () => {
  await shareA();
  await delivered(1);
  online = false;
  await observe(A, tool);
  expect((await sync()).queued).toBe(1);
  const result = await run("unshare", A);
  expect(result.message).toContain("deleted what was not sent");
  expect((await sync()).queued).toBe(0);
  expect((await run("unshare", A)).message).toContain("is not shared");
  await observe(A, tool);
  expect((await run("events", A)).message.split("\n")).toHaveLength(2);
  expect(events()).toHaveLength(1);

  // Sharing again goes on in the same run, and says what is missing.
  online = true;
  await run("share", A, "--yes");
  await vi.waitFor(
    () => {
      expect(events()).toHaveLength(2);
    },
    { timeout: 4_000 },
  );
  expect(asked).toMatchObject([
    { agentSessionId: A, runId: batches[0]?.run.id },
  ]);
  expect(batches[1]?.run).toEqual(batches[0]?.run);
  expect(events()[1]).toMatchObject({
    ...{ seq: "2", status: "working" },
    event: {
      ...{ type: "tracking.resumed", after: "unshared" },
      since: events()[0]?.occurredAt,
    },
  });
  // The late end of before must not be sent after it went on.
  expect(ends).toEqual([]);
});

test("a conversation keeps one shared run through ends and resumptions", async () => {
  await shareA();
  await delivered(1);
  await observe(A, { type: "session.ended" });
  await vi.waitFor(() => {
    expect(ends.at(-1)?.reason).toBe("session_ended");
  });
  expect(events().at(-1)).toMatchObject({ seq: "2", status: "ended" });

  // Resumed, but nobody has said that it is to be followed again.
  await observe(A, { type: "session.started", source: "resume" });
  await observe(A, tool);
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(events()).toHaveLength(2);
  expect((await run("track", A)).message).toContain("shared as before");
  await observe(A, tool);
  await delivered(4);
  expect(new Set(batches.map(({ run: shared }) => shared.id)).size).toBe(1);
  expect(events().map(({ seq }) => seq)).toEqual(["1", "2", "3", "4"]);
  expect(events()[2]?.event).toEqual({
    ...{ type: "tracking.resumed", after: "session_ended" },
    since: events()[1]?.occurredAt,
  });
  // The machine knew all of it, so it asked nobody.
  expect(asked).toEqual([]);

  // Repeated activations change nothing.
  expect((await run("track", A)).message).toMatch(/^Already tracking/u);
  expect((await run("share", A, "--yes")).message).toMatch(/^Already sharing/u);
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(events()).toHaveLength(4);
});

test("a resumed session goes on after a restart and without a connection", async () => {
  await shareA();
  await observe(A, tool);
  await delivered(2);
  await daemon.close();
  online = false;
  await restart();
  await observe(A, { type: "session.started", source: "resume" });
  await run("track", A);
  await observe(A, tool);
  expect((await sync()).queued).toBe(2);
  online = true;
  await vi.waitFor(
    () => {
      expect(events()).toHaveLength(4);
    },
    { timeout: 4_000 },
  );
  expect(new Set(batches.map(({ run: shared }) => shared.id)).size).toBe(1);
  expect(events().map(({ seq }) => seq)).toEqual(["1", "2", "3", "4"]);
  expect(events()[2]?.event).toMatchObject({
    ...{ type: "tracking.resumed", after: "daemon_stopped" },
  });
});

test("what an owner withdrew does not come back by itself", async () => {
  await shareA();
  await delivered(1);
  await run("untrack", A);
  await vi.waitFor(() => {
    expect(ends.map(({ reason }) => reason)).toEqual(["untracked"]);
  });
  await observe(A, { type: "session.started", source: "resume" });
  expect((await run("track", A)).message).toContain("kept on this machine");
  await observe(A, tool);
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(events()).toHaveLength(1);

  // Nobody but the server knows what it has, so a choice has to wait for it.
  online = false;
  expect(await run("share", A, "--yes")).toMatchObject({ code: 1 });
  expect((await sync()).shared).toBe(0);
  online = true;
  await run("share", A, "--yes");
  await delivered(2);
  expect(batches[1]?.run.id).toBe(batches[0]?.run.id);
});

test("a session from before asks, and never guesses between histories", async () => {
  const [one, two] = [randomUUID(), randomUUID()];
  const [startedAt, lastEventAt] = [
    ...["2026-01-01T00:00:00.000Z", "2026-01-02T00:00:00.000Z"],
  ] as [string, string];
  const runs = [one, two].map((runId) => ({ runId, startedAt, lastEventAt }));
  known = ({ runId }) =>
    runId
      ? {
          ...{ status: "found", runId, startedAt, lastEventAt, lastSeq: "7" },
          endReason: "resumed",
        }
      : { status: "several", runs };
  await observe(A, { type: "session.started", source: "resume" });
  await run("track", A);
  const answer = await run("share", A, "--yes");
  expect(answer).toMatchObject({ code: 1 });
  expect(answer.message).toContain("not clear which history");
  expect(answer.message).toContain(`--into ${two}`);
  expect((await sync()).shared).toBe(0);
  await run("share", A, "--yes", "--into", two);
  await delivered(1);
  expect(batches[0]?.run).toMatchObject({ id: two, startedAt });
  expect(events()).toMatchObject([
    { seq: "8", event: { type: "tracking.resumed", since: lastEventAt } },
  ]);
});

test("the same ID in another settings directory is another conversation", async () => {
  await shareA();
  await delivered(1);
  await observe(A, { type: "session.ended" });
  await delivered(2);
  await client.request("observe", {
    observation: {
      ...{ agent: "codex", sessionId: A, profile: "0123456789abcdef" },
      event: { type: "session.started", source: "resume" },
      occurredAt: new Date().toISOString(),
    },
  });
  const { sessions } = await client.request("sessions", {});
  expect(sessions).toHaveLength(2);
  const other = sessions.find(({ profile }) => profile);
  await run("track", `${A}@${other?.instanceId ?? ""}`);
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(events()).toHaveLength(2);
});

test("logout deletes everything first, with or without a daemon", async () => {
  await shareA();
  await delivered(1);
  online = false;
  await observe(A, tool);
  expect((await run("logout")).message).toBe("Logged out.");
  expect(await sync()).toMatchObject({ state: "off", queued: 0, shared: 0 });
  online = true;
  await observe(A, tool);
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(events()).toHaveLength(1);

  await pair();
  await run("untrack", A);
  await run("track", A);
  online = false;
  await run("share", A, "--yes");
  await daemon.close();
  expect((await run("logout")).message).toBe("Logged out.");
  online = true;
  await restart();
  expect((await sync()).state).toBe("off");
  expect(events()).toHaveLength(1);
});

test("a changed pairing invalidates consent, whoever paired", async () => {
  await observe(A, opened);
  await run("track", A);
  const shown = await store.readCredentials();
  await pair();
  await expect(
    client.request("share", {
      selector: { id: A },
      destination: { server, deviceId: shown?.deviceId ?? "" },
    }),
  ).rejects.toMatchObject({ code: "destination_changed" });
  online = false;
  await run("share", A, "--yes");
  await pair();
  online = true;
  await observe(A, tool);
  await vi.waitFor(async () => {
    expect((await sync()).state).toBe("off");
  });
  expect(batches).toEqual([]);
  await store.clearCredentials();
  expect((await run("share", A, "--yes")).message).toContain("not paired");
});

test("after a restart old events arrive and nothing new is shared", async () => {
  online = false;
  await shareA();
  await observe(A, tool);
  await daemon.close();
  online = true;
  await restart();
  await observe(A, tool);
  await delivered(2);
  await vi.waitFor(() => {
    expect(ends.map(({ reason }) => reason)).toEqual(["daemon_stopped"]);
  });
  expect((await run("sessions")).message).toContain("not tracked");
});

test("a normal stop delivers the rest and ends the run", async () => {
  await shareA();
  await observe(A, tool);
  await daemon.close();
  expect(events()).toHaveLength(2);
  expect(ends.map(({ reason }) => reason)).toEqual(["daemon_stopped"]);
});

test("a model's shell cannot share a session", async () => {
  await observe(A, opened);
  await run("track", A);
  for (const env of [{ CLAUDECODE: "1" }, { CODEX_THREAD_ID: A }]) {
    const result = await execute(["share", A, "--yes"], { ...context, env });
    expect(result).toMatchObject({ code: 1 });
    expect(result.message).toContain("your own terminal");
  }
  expect((await sync()).state).toBe("off");
});

test("local tracking survives an unusable outbox", async () => {
  await daemon.close();
  const { writeFileSync } = await import("node:fs");
  writeFileSync(join(home, "outbox.db"), "broken", { mode: 0o600 });
  await restart();
  await observe(A, opened);
  expect((await run("track", A)).code).toBe(0);
  expect((await run("share", A, "--yes")).message).toContain("Run doctor");
  await observe(A, tool);
  expect((await run("events", A)).message).toContain("tool.started");
  expect(await sync()).toMatchObject({ state: "paused", problem: "storage" });
  expect(existsSync(join(home, "outbox.db"))).toBe(true);
});

test("interactive mode explains first and preselects nothing", async () => {
  await observe(A, opened);
  await run("track", A);
  const ui = render(<App context={{ ...context, mode: "interactive" }} />);
  const shows = (text: string) =>
    vi.waitFor(() => {
      expect(ui.lastFrame()).toContain(text);
    });
  ui.stdin.write("/share");
  await shows("Send a tracked session's metadata");
  ui.stdin.write("\r");
  await shows("Share which session with your account?");
  ui.stdin.write("\x1b[B");
  await shows("› codex:0000000a");
  ui.stdin.write("\r");
  await shows("Share this session?");
  expect(ui.lastFrame()).toContain("Never sent: prompts");
  ui.stdin.write("\r");
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect((await sync()).state).toBe("off");
  ui.stdin.write("\x1b[B");
  await shows("› Share from now on");
  ui.stdin.write("\r");
  await shows("Sharing Codex session 0000000a");
  await delivered(1);
});
