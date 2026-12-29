import { cleanup, render } from "ink-testing-library";
import { afterEach, expect, test, vi } from "vitest";
import { App } from "../src/ui/App.tsx";
import {
  availableCommands,
  execute,
  parseLine,
  suggestions,
  type Context,
  type Result,
} from "../src/commands/registry.ts";
import { DaemonError } from "../src/local/client.ts";
import { Editor } from "../src/ui/editor.ts";
import { shouldLaunch } from "../src/run.ts";

const context: Context = {
  version: "1.2.3",
  machine: "workstation",
  os: "Linux",
  mode: "interactive",
  signal: new AbortController().signal,
  auth: {
    login: () => Promise.resolve({ code: 0, message: "Paired." }),
    status: () => Promise.resolve({ code: 0, message: "Not paired." }),
    logout: () => Promise.resolve({ code: 0, message: "Logged out." }),
  },
  // Never the developer's own daemon.
  daemon: {
    request: () => Promise.reject(new DaemonError("not_running")),
  },
};
afterEach(cleanup);

test("registry, argument validation and safe errors are shared across entry points", async () => {
  expect(availableCommands(context).map((item) => item.name)).toEqual([
    "help",
    "version",
    "login",
    "status",
    "logout",
    ...[
      "daemon",
      "transport",
      "detach",
      "run",
      "resume",
      "attach",
      "stop",
      "launch",
      "logs",
    ],
    "sessions",
    "track",
    "untrack",
    "events",
    "share",
    "unshare",
    "remote",
    "unremote",
    "messages",
    "setup",
    "uninstall",
    "doctor",
    "exit",
  ]);
  expect(suggestions("/Ve", context).map((item) => item.name)).toEqual([
    "version",
  ]);
  expect(suggestions("/lo", context).map((item) => item.name)).toEqual([
    "login",
    "logout",
    "logs",
  ]);
  const direct = { ...context, mode: "direct" } as const;
  expect(await execute(parseLine(" /STATUS "), context)).toEqual(
    await execute(["status"], direct),
  );
  expect(await execute(["--version"], direct)).toEqual({
    code: 0,
    message: context.version,
  });
  expect((await execute(["exit"], direct)).code).toBe(1);
  expect(await execute(parseLine("/version private-value"), context)).toEqual({
    code: 1,
    message: "Usage: version",
  });
  expect((await execute(["private-value"], context)).message).not.toContain(
    "private-value",
  );
});

test("editor works in graphemes and restores a draft after history navigation", () => {
  const editor = new Editor();
  editor.replace("山👩‍💻a", 2);
  editor.edit("", "backspace");
  expect(editor.line).toBe("山a");
  editor.edit("", "delete");
  editor.edit("e\u0301", "insert");
  expect(editor.cursor).toBe(2);
  editor.reset("/help");
  editor.replace("draft");
  editor.recall(-1);
  expect(editor.line).toBe("/help");
  editor.recall(1);
  expect(editor.line).toBe("draft");
});

test("interactive launch requires a plain invocation with two capable terminals", () => {
  const stdin = { isTTY: true, setRawMode: () => undefined };
  const stdout = { isTTY: true };
  expect(shouldLaunch([], stdin, stdout, {})).toBe(true);
  for (const arg of ["hook", "daemon", "--help", "--version"])
    expect(shouldLaunch([arg], stdin, stdout, {})).toBe(false);
  expect(shouldLaunch([], stdin, { isTTY: false }, {})).toBe(false);
  expect(shouldLaunch([], { isTTY: false }, stdout, {})).toBe(false);
  expect(shouldLaunch([], { isTTY: true }, stdout, {})).toBe(false);
  expect(shouldLaunch([], stdin, stdout, { CI: "true" })).toBe(false);
  expect(shouldLaunch([], stdin, stdout, { TERM: "dumb" })).toBe(false);
});

test("welcome, discovery, completion, submission, history and clearing activity", async () => {
  const ui = render(<App context={context} />);
  const shows = (fragment: string) =>
    vi.waitFor(() => expect(ui.lastFrame()).toContain(fragment));
  await shows("Matka v1.2.3");
  await shows("workstation · Linux");
  expect(ui.lastFrame()).not.toMatch(/daemon|auth|session/i);
  ui.stdin.write("/");
  await shows("Show available commands");
  ui.stdin.write("\x1b[B");
  await shows("› /version Print version");
  ui.stdin.write("\t");
  await shows("↑↓ history");
  ui.stdin.write("\r");
  await shows("Result  1.2.3");
  ui.stdin.write("\x1b[A");
  await shows("› /version");
  ui.stdin.write("\x03");
  await vi.waitFor(() => expect(ui.lastFrame()).not.toContain("/version"));
  ui.stdin.write("\x0c");
  await vi.waitFor(() => expect(ui.lastFrame()).not.toContain("Result"));
  ui.stdin.write("/lz");
  await shows("No matching commands");
  ui.stdin.write("\r");
  await shows("Error  Unknown command");
});

test("Escape cancels pending work, ignores its late result and accepts new input", async () => {
  let finish: ((result: Result) => void) | undefined;
  const dispatch = vi.fn<typeof execute>(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const ui = render(<App context={context} dispatch={dispatch} />);
  ui.stdin.write("/status");
  await vi.waitFor(() => expect(ui.lastFrame()).toContain("Show this machine"));
  ui.stdin.write("\r");
  await vi.waitFor(() => expect(ui.lastFrame()).toContain("Working  /status"));
  ui.stdin.write("\x1b");
  await vi.waitFor(() => expect(ui.lastFrame()).toContain("Cancelled."));
  expect(dispatch.mock.calls[0]?.[1].signal.aborted).toBe(true);
  finish?.({ code: 0, message: "late" });
  ui.stdin.write("/");
  await vi.waitFor(() =>
    expect(ui.lastFrame()).toContain("Show available commands"),
  );
  expect(ui.lastFrame()).not.toContain("late");
});

test("pasted arguments are masked and excluded from results and command history", async () => {
  const ui = render(<App context={context} />);
  ui.stdin.write("\x1b[200~/status sensitive-example\x1b[201~");
  await vi.waitFor(() => expect(ui.lastFrame()).toContain("/status •"));
  ui.stdin.write("\r");
  await vi.waitFor(() => expect(ui.lastFrame()).toContain("Usage: status"));
  ui.stdin.write("\x1b[A");
  expect(ui.frames.join("\n")).not.toContain("sensitive-example");
  expect(ui.lastFrame()).not.toContain("› /status");
});

test("/login shows the code, reports success and cancels cleanly", async () => {
  let finish: ((result: Result) => void) | undefined;
  const signals: AbortSignal[] = [];
  const login = vi.fn<NonNullable<Context["auth"]>["login"]>((options) => {
    signals.push(options.signal);
    options.onPairing?.({
      userCode: "BCDF-GHJK",
      verificationUri: "https://matka.example/device/activate",
      deadline: Date.now() + 600_000,
      phase: "waiting",
    });
    return new Promise((resolve) => {
      finish = resolve;
    });
  });
  const auth = context.auth;
  if (!auth) throw new Error("missing auth stub");
  const ui = render(<App context={{ ...context, auth: { ...auth, login } }} />);
  const shows = (fragment: string) =>
    vi.waitFor(() => expect(ui.lastFrame()).toContain(fragment));
  const submit = async () => {
    ui.stdin.write("/login");
    await shows("Pair this machine with");
    ui.stdin.write("\r");
  };

  await submit();
  await shows("BCDF-GHJK");
  await shows("https://matka.example/device/activate");
  await shows("Waiting for approval");
  await shows("Esc or Ctrl+C cancel");
  ui.stdin.write("\x1b");
  await shows("Notice  Cancelled.");
  expect(ui.lastFrame()).not.toContain("BCDF-GHJK");
  expect(signals[0]?.aborted).toBe(true);
  finish?.({ code: 0, message: "late" });

  await submit();
  await shows("BCDF-GHJK");
  finish?.({ code: 0, message: "Paired.", kind: "success" });
  await shows("Done  Paired.");
  expect(ui.lastFrame()).not.toContain("BCDF-GHJK");

  await submit();
  await shows("BCDF-GHJK");
  ui.unmount();
  expect(signals[2]?.aborted).toBe(true);
});

test("login arguments are validated once for both entry points", async () => {
  for (const args of [["--server"], ["extra"], ["--open", "--open"]])
    expect(await execute(["login", ...args], context)).toEqual({
      code: 1,
      message: "Usage: login [--server URL] [--open]",
    });
  expect(
    (await execute(["login", "--server", "https://a.example"], context)).code,
  ).toBe(0);
});

test("shows what the daemon reports, also in a narrow terminal", async () => {
  const at = "2026-01-02T03:04:05.000Z";
  const base = { agent: "codex", sessionId: "s-0000000a", at } as const;
  const daemon = {
    request: (type: string) =>
      Promise.resolve(
        type === "status"
          ? {
              ...{ startedAt: at, mode: "detached", sessions: 2, tracked: 1 },
              sync: { state: "off", shared: 0, blocked: 0, queued: 0 },
              remote: { state: "off", sessions: 0, waiting: 0 },
              logs: { state: "absent", streams: 0, blocked: 0 },
              link: { state: "waiting", server: null, reason: "tls" },
            }
          : {
              entries: [
                {
                  ...{ ...base, n: 1, status: "idle" },
                  what: { kind: "discovered" },
                },
                {
                  ...{ ...base, n: 2, status: "working" },
                  what: {
                    ...{ kind: "event", type: "tool.started", seq: 7 },
                    hook: "PreToolUse",
                  },
                },
                ...(
                  [
                    { request: "permission", step: "asked" },
                    { request: "prompt", step: "received" },
                    { request: "prompt", step: "passed" },
                    {
                      ...{ request: "question", step: "closed" },
                      reason: "timed_out",
                    },
                  ] as const
                ).map((what, index) => ({
                  ...{ ...base, n: index + 3, status: "working" },
                  what: { kind: "remote", ...what },
                })),
              ],
            },
      ),
  } as unknown as NonNullable<Context["daemon"]>;
  const ui = render(<App context={{ ...context, daemon }} machine />);
  await vi.waitFor(() => {
    expect(ui.lastFrame()).toMatch(/in the background\. 2 seen, 1\s+tracked/u);
  });
  expect(ui.lastFrame()).toContain("certificate is not trusted");
  expect(ui.lastFrame()).toContain("03:04:05  Codex 0000000a  session seen");
  expect(ui.lastFrame()).toContain("tool.started  #7  PreToolUse");
  for (const line of [
    "asks for permission, on the dashboard too",
    "message arrived from your account",
    "message passed to the agent",
    "answer not passed: timed out",
  ])
    expect(ui.lastFrame()).toContain(line);
  ui.unmount();

  const silent = render(<App context={context} machine />);
  await vi.waitFor(() => {
    expect(silent.lastFrame()).toContain("nothing is monitored");
  });
});
