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
import { Editor } from "../src/ui/editor.ts";
import { shouldLaunch } from "../src/run.ts";

const context: Context = {
  version: "1.2.3",
  machine: "workstation",
  os: "Linux",
  mode: "interactive",
  signal: new AbortController().signal,
};
afterEach(cleanup);

test("registry, argument validation and safe errors are shared across entry points", async () => {
  expect(availableCommands(context).map((item) => item.name)).toEqual([
    "help",
    "version",
    "status",
    "exit",
  ]);
  expect(suggestions("/Ve", context).map((item) => item.name)).toEqual([
    "version",
  ]);
  expect(suggestions("/lo", context)).toEqual([]);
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
  ui.stdin.write("/lo");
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
  await vi.waitFor(() =>
    expect(ui.lastFrame()).toContain("Show local machine"),
  );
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
