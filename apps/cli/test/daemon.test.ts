import { randomUUID } from "node:crypto";
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { connect, createServer } from "node:net";
import { join } from "node:path";
import { SessionRegistry } from "@matka/core/tracking";
import { MAX_REQUEST_BYTES } from "@matka/protocol";
import { expect, onTestFinished, test, vi } from "vitest";
import { createDaemonClient } from "../src/local/client.ts";
import { startDaemon } from "../src/local/daemon.ts";
import { FrameDecoder, FrameTooLarge } from "../src/local/frames.ts";
import { endpoint } from "../src/local/transport.ts";
import {
  daemonProcess,
  hook,
  matka,
  payload,
  temporaryHome,
} from "./helpers.ts";

// Many tests start processes, which is slow while other suites run.
vi.setConfig({ testTimeout: 20_000 });

const A = "00000000-0000-4000-8000-00000000000a";
async function daemon(home = join(temporaryHome(), "m"), idleMs = 2_000) {
  const running = await startDaemon({ home, idleMs });
  onTestFinished(() => running.close());
  return { home, socket: running.socket, client: createDaemonClient(home) };
}
/** Raw bytes in, everything the daemon sent back out. */
function raw(socket: string, chunks: (string | Buffer)[], end = true) {
  return new Promise<string>((resolve, reject) => {
    let text = "";
    const client = connect(socket, () => {
      void (async () => {
        for (const chunk of chunks) {
          client.write(chunk);
          await new Promise((next) => setTimeout(next, 5));
        }
        if (end) client.end();
      })();
    });
    client.on("data", (chunk) => (text += String(chunk)));
    client.on("close", () => {
      resolve(text);
    });
    client.on("error", reject);
  });
}
const status = () =>
  JSON.stringify({ v: 1, id: randomUUID(), type: "status" }) + "\n";
const code = (response: string) =>
  (JSON.parse(response) as { error?: { code: string } }).error?.code;

test("frames survive any split and stay bounded", () => {
  const text = '{"a":"é🙂"}\n{"b":2}\n';
  const bytes = Buffer.from(text);
  for (let size = 1; size <= bytes.length; size++) {
    const decoder = new FrameDecoder(64);
    const frames: string[] = [];
    for (let at = 0; at < bytes.length; at += size)
      frames.push(...decoder.push(bytes.subarray(at, at + size)));
    expect(frames).toEqual(['{"a":"é🙂"}', '{"b":2}']);
  }
  const decoder = new FrameDecoder(4);
  decoder.push(Buffer.from("123"));
  expect(() => decoder.push(Buffer.from("45"))).toThrow(FrameTooLarge);
});

test("the endpoint refuses unsupported systems and unusable paths", () => {
  expect(() => endpoint("/home/x/.matka", "win32")).toThrow("not support");
  expect(() => endpoint("relative", "linux")).toThrow("absolute");
  expect(() => endpoint("/" + "x".repeat(100), "linux")).toThrow("too long");
});

test("the socket and its directory are private", async () => {
  const { home, socket, client } = await daemon();
  expect(statSync(home).mode & 0o777).toBe(0o700);
  expect(statSync(join(home, "run")).mode & 0o777).toBe(0o700);
  expect(statSync(socket).mode & 0o777).toBe(0o600);
  expect(existsSync(join(home, "run/daemon.lock"))).toBe(false);
  expect(await client.request("status", {})).toMatchObject({
    sessions: 0,
    tracked: 0,
  });
});

test("split and coalesced requests are answered in order", async () => {
  const { socket } = await daemon(undefined, 200);
  const [first, second] = [status(), status()];
  const text = first + second;
  const reply = await raw(socket, [text.slice(0, 20), text.slice(20)], false);
  const ids = reply
    .trim()
    .split("\n")
    .map((line) => (JSON.parse(line) as { id: string }).id);
  expect(ids).toEqual(
    [first, second].map((line) => (JSON.parse(line) as { id: string }).id),
  );
});

test("bad requests get a typed error that repeats nothing", async () => {
  const { socket } = await daemon(undefined, 200);
  const id = randomUUID();
  const cases: [string, string][] = [
    ["SECRET\n", "invalid_request"],
    ["[]\n", "invalid_request"],
    [
      JSON.stringify({ v: 2, id, type: "status" }) + "\n",
      "unsupported_version",
    ],
    [JSON.stringify({ v: 1, id, type: "SECRET" }) + "\n", "invalid_request"],
    ["x".repeat(MAX_REQUEST_BYTES + 1), "too_large"],
  ];
  for (const [text, expected] of cases) {
    const reply = await raw(socket, [text], false);
    expect(code(reply)).toBe(expected);
    expect(reply).not.toContain("SECRET");
  }
});

test("an incomplete request cannot hold a connection open", async () => {
  const { socket } = await daemon(undefined, 100);
  const started = Date.now();
  expect(await raw(socket, ['{"v":1'], false)).toBe("");
  expect(Date.now() - started).toBeLessThan(1_500);
});

test("many clients at once are all served", async () => {
  const { client } = await daemon();
  const answers = await Promise.all(
    Array.from({ length: 40 }, (_, index) =>
      client.request("observe", {
        observation: {
          agent: "codex",
          sessionId: `session-${String(index % 4).padStart(4, "0")}`,
          occurredAt: new Date().toISOString(),
          event: { type: "prompt.submitted" },
        },
      }),
    ),
  );
  expect(answers).toHaveLength(40);
  expect((await client.request("status", {})).sessions).toBe(4);
});

test("clients tell a missing daemon from a silent one", async () => {
  const home = temporaryHome();
  const client = createDaemonClient(home);
  await expect(client.request("status", {})).rejects.toMatchObject({
    code: "not_running",
  });
  mkdirSync(join(home, "run"), { mode: 0o700 });
  const silent = createServer(() => undefined).listen(
    join(home, "run/daemon.sock"),
  );
  onTestFinished(() => {
    silent.close();
  });
  await vi.waitFor(() => {
    expect(existsSync(join(home, "run/daemon.sock"))).toBe(true);
  });
  await expect(
    client.request("status", {}, { timeoutMs: 100 }),
  ).rejects.toMatchObject({ code: "no_answer" });
});

// The process stands still, as when the disk does not finish a write.
test("a request that waited during a standstill is still answered", async () => {
  const home = temporaryHome();
  const { child } = await daemonProcess(home);
  const socket = connect(join(home, ".matka/run/daemon.sock"));
  onTestFinished(() => {
    socket.destroy();
  });
  let answers = "";
  socket.on("data", (chunk) => (answers += String(chunk)));
  const count = () => answers.split("\n").length - 1;
  // Answered once, so the daemon has accepted this connection.
  socket.write(status());
  await vi.waitFor(() => {
    expect(count()).toBe(1);
  });
  child.kill("SIGSTOP");
  socket.write(status());
  await new Promise((next) => setTimeout(next, 2_600));
  child.kill("SIGCONT");
  await vi.waitFor(() => {
    expect(count()).toBe(2);
  });
});

test("a hook never waits for a standstill, and its event is not lost", async () => {
  const home = temporaryHome();
  const { child } = await daemonProcess(home);
  child.kill("SIGSTOP");
  const began = performance.now();
  const { code, stdout, stderr } = await hook(
    home,
    "claude_code",
    "SessionStart",
    payload("claude_code", "SessionStart", A),
  );
  expect({ code, stdout, stderr }).toEqual({ code: 0, stdout: "", stderr: "" });
  expect(performance.now() - began).toBeLessThan(5_000);
  child.kill("SIGCONT");
  const mine = createDaemonClient(join(home, ".matka"));
  await vi.waitFor(async () => {
    const { sessions } = await mine.request("sessions", {});
    expect(sessions.map(({ sessionId }) => sessionId)).toEqual([A]);
  });
});

test("a person's command waits for a short standstill", async () => {
  const home = temporaryHome();
  const { child } = await daemonProcess(home);
  child.kill("SIGSTOP");
  setTimeout(() => child.kill("SIGCONT"), 2_600);
  const client = createDaemonClient(join(home, ".matka"));
  expect((await client.request("sessions", {})).sessions).toEqual([]);
});

test("only one daemon runs, even when several start together", async () => {
  const home = join(temporaryHome(), "m");
  const results = await Promise.allSettled(
    Array.from({ length: 5 }, () => startDaemon({ home })),
  );
  const winners = results.filter((result) => result.status === "fulfilled");
  for (const { value } of winners) onTestFinished(() => value.close());
  expect(winners).toHaveLength(1);
  for (const result of results)
    if (result.status === "rejected")
      expect(String(result.reason)).toContain("already running");
  expect(await createDaemonClient(home).request("status", {})).toBeTruthy();
});

test("never removes a file, symlink or live socket that is not stale", async () => {
  const home = join(temporaryHome(), "m");
  const run = join(home, "run");
  mkdirSync(run, { recursive: true, mode: 0o700 });
  chmodSync(home, 0o700);
  const path = join(run, "daemon.sock");
  writeFileSync(path, "mine");
  await expect(startDaemon({ home })).rejects.toThrow("not a Matka socket");
  expect(readFileSync(path, "utf8")).toBe("mine");
  rmSync(path);

  const target = join(home, "target");
  writeFileSync(target, "mine");
  symlinkSync(target, path);
  await expect(startDaemon({ home })).rejects.toThrow("not a Matka socket");
  expect(lstatSync(path).isSymbolicLink()).toBe(true);
  rmSync(path);

  const other = createServer(() => undefined).listen(path);
  await vi.waitFor(() => {
    expect(existsSync(path)).toBe(true);
  });
  await expect(startDaemon({ home })).rejects.toThrow("already running");
  other.close();

  chmodSync(run, 0o755);
  await expect(startDaemon({ home })).rejects.toThrow("other users");
});

test("a daemon whose socket is replaced stops without touching the new one", async () => {
  const home = join(temporaryHome(), "m");
  const first = await startDaemon({ home });
  rmSync(first.socket);
  const second = await startDaemon({ home });
  onTestFinished(() => second.close());
  expect(await first.closed).toBe("displaced");
  expect(await createDaemonClient(home).request("status", {})).toBeTruthy();
});

test("processes: singleton, crash recovery, clean shutdown and restart", async () => {
  const home = temporaryHome();
  const path = join(home, ".matka/run/daemon.sock");
  const first = await daemonProcess(home);
  const second = await matka(home, ["daemon"]).done;
  expect(second).toMatchObject({ code: 1, stdout: "" });
  expect(second.stderr).toContain("already running");

  await hook(home, "codex", "Stop", payload("codex", "Stop", A));
  await matka(home, ["track", A]).done;
  first.child.kill("SIGKILL");
  await first.done;
  expect(existsSync(path)).toBe(true);

  // Nothing is tracked again until someone asks for it.
  const third = await daemonProcess(home);
  await hook(home, "codex", "Stop", payload("codex", "Stop", A));
  expect((await matka(home, ["sessions"]).done).stdout).toContain(
    "not tracked",
  );
  third.child.kill("SIGTERM");
  expect(await third.done).toMatchObject({
    code: 0,
    stdout: "The daemon stopped.\n",
  });
  expect(existsSync(path)).toBe(false);
});

test("hooks stay silent and neutral whatever goes wrong", async () => {
  const home = temporaryHome();
  const neutral = { code: 0, stdout: "", stderr: "" };
  const stop = payload("codex", "Stop", A);
  // No daemon, and none is started or created by a hook.
  expect(await hook(home, "codex", "Stop", stop)).toEqual(neutral);
  expect(existsSync(join(home, ".matka"))).toBe(false);
  await daemonProcess(home);
  const bodies = ["", "{", "[]", "x".repeat(5 * 1024 * 1024)];
  for (const result of await Promise.all(
    bodies.map((body) => hook(home, "codex", "Stop", body)),
  ))
    expect(result).toEqual(neutral);
  for (const args of [
    ["hook"],
    ["hook", "other", "Stop"],
    ["hook", "codex", "Invented"],
    ["hook", "claude_code", "Stop"],
  ])
    expect(await matka(home, args, JSON.stringify(stop)).done).toEqual(neutral);
  const permission = payload("codex", "PermissionRequest", A);
  expect(await hook(home, "codex", "PermissionRequest", permission)).toEqual(
    neutral,
  );
  // The agent may never close stdin.
  const open = matka(home, ["hook", "codex", "Stop"]);
  expect(await open.done).toEqual(neutral);
});

test("a hook that another agent runs says and does nothing", async () => {
  const home = temporaryHome();
  const start = payload("codex", "UserPromptSubmit", A, {
    prompt: "$matka start",
  });
  const run = (env: NodeJS.ProcessEnv, body: object = start) =>
    hook(home, "codex", "UserPromptSubmit", body, env);
  // The same command answers when the agent itself runs it.
  expect((await run({ COPILOT_CLI: "1" })).stdout).not.toBe("");
  const neutral = { code: 0, stdout: "", stderr: "" };
  expect(
    await Promise.all([
      run({ COPILOT_HOOK_DEPTH: "1" }),
      run({ GROK_HOOK_EVENT: "UserPromptSubmit" }),
      run({}, { ...start, cursor_version: "2026.12.15" }),
    ]),
  ).toEqual([neutral, neutral, neutral]);
});

test("a control command without a daemon says so instead of failing silently", async () => {
  const home = temporaryHome();
  const result = await hook(
    home,
    "codex",
    "UserPromptSubmit",
    payload("codex", "UserPromptSubmit", A, { prompt: "$matka start" }),
  );
  expect(result.code).toBe(0);
  expect(JSON.parse(result.stdout)).toEqual({
    decision: "block",
    reason: expect.stringContaining("daemon is not running") as string,
  });
});

test("an internal failure is reported without details", async () => {
  const registry = new SessionRegistry({ newId: randomUUID });
  registry.list = () => {
    throw new Error("SECRET");
  };
  const home = join(temporaryHome(), "m");
  const running = await startDaemon({ home, registry });
  onTestFinished(() => running.close());
  await expect(
    createDaemonClient(home).request("sessions", {}),
  ).rejects.toMatchObject({ code: "internal", message: "internal" });
});
