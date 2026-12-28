import { spawnSync } from "node:child_process";
import { expect, test } from "vitest";
import type { TerminalPage, TerminalRecord } from "@matka/protocol";
import { Output } from "../src/terminal.ts";

const at = "2026-01-01T00:00:00.000Z";
let n = 0;
const item = (
  records: (string | Record<string, unknown>)[],
  streamId = "one",
): TerminalPage["items"][number] => ({
  ...{ cursor: `c${String(++n)}`, streamId, generation: 1, receivedAt: at },
  removed: false,
  records: records.map((record) => ({
    ...{ seq: 1, offset: 0, at },
    ...(typeof record === "string" ? { kind: "output", text: record } : record),
  })) as TerminalRecord[],
});
const page = (items: TerminalPage["items"], more = false): TerminalPage => ({
  items,
  more,
  collecting: true,
});
const output = () => new Output(() => undefined);
const text = (from: Output, stream = -1) =>
  from
    .streams()
    .at(stream)
    ?.lines.map((line) => line.text);

test("draws colors as text and never as markup", async () => {
  const out = output();
  const hostile = '<img src=x onerror="alert(1)"> javascript:alert(1)';
  await out.add({
    reset: true,
    page: page([
      item([`\u001b[31;1mred\u001b[0m ${hostile}\r\n`]),
      item(["\u001b[38;5;196ma\u001b[38;2;1;2;3mb\u001b[7mc\u001b[0m 漢字 é"]),
    ]),
  });
  const [first, second] = out.streams()[0]?.lines ?? [];
  expect(first?.spans).toEqual([
    { text: "red", color: "#ff7b72", bold: true },
    { text: ` ${hostile}` },
  ]);
  expect(second?.text).toBe("abc 漢字 é");
  expect(second?.spans.slice(0, 3)).toEqual([
    { text: "a", color: "#ff0000" },
    { text: "b", color: "#010203" },
    { text: "c", color: "#17171b", background: "#010203" },
  ]);
});
test("shows the screen, not every step of drawing it", async () => {
  const out = output();
  await out.add({ reset: true, page: page([item(["10%\r20%\r30%\r\n"])]) });
  await out.add({
    reset: false,
    page: page([item(["wait\u001b[1A\u001b[2K\rdone\r\n"])]),
  });
  expect(text(out)).toEqual(["done", "wait"]);
});
test("a line that did not change stays the same object", async () => {
  const out = output();
  await out.add({ reset: true, page: page([item(["a\r\nb"])]) });
  const before = out.streams()[0]?.lines ?? [];
  await out.add({ reset: false, page: page([item(["c"])]) });
  const after = out.streams()[0]?.lines ?? [];
  expect(after[0]).toBe(before[0]);
  expect(after[1]).not.toBe(before[1]);
});
test("keeps streams apart, says what is missing, and ends", async () => {
  const out = output();
  await out.add({
    reset: true,
    page: page([
      item(["first run"], "one"),
      item([{ kind: "gap", reason: "too_fast", bytes: 5 }], "one"),
      item(["second run", { kind: "end" }], "two"),
    ]),
  });
  expect(text(out, 0)).toEqual([
    "first run",
    "[Output is missing here, because it came too fast]",
  ]);
  expect(text(out, 1)).toEqual(["second run"]);
  expect(out.streams().map(({ ended }) => ended)).toEqual([false, true]);
  // Old ones make room.
  for (const id of ["3", "4", "5", "6", "7"])
    await out.add({ reset: false, page: page([item(["x"], id)]) });
  expect(out.streams().map(({ id }) => id)).toEqual(["3", "4", "5", "6", "7"]);
});
test("older output goes in front, and a fresh start drops everything", async () => {
  const out = output();
  const newest = item(["three\r\n"]);
  const earlier = [item(["one\r\n"]), item(["two\r\n"])];
  await out.add({ reset: true, page: page([newest], true) });
  expect(out.first).toBe(newest.cursor);
  // Drawn after each other, whatever the order of the answers.
  await Promise.all([
    out.prepend(page(earlier)),
    out.add({ reset: false, page: page([item(["four"])]) }),
  ]);
  expect(text(out)).toEqual(["one", "two", "three", "four"]);
  expect(out.first).toBeUndefined();
  await out.add({ reset: true, page: page([]) });
  expect(out.streams()).toEqual([]);
  expect(out.known).toBe(true);
});
test("memory stays bounded", async () => {
  const out = output();
  for (let round = 0; round < 30; round++)
    await out.add({
      reset: round === 0,
      page: page(
        Array.from({ length: 10 }, (_, index) =>
          item(["line\r\n".repeat(50) + `${String(round * 10 + index)}\r\n`]),
        ),
      ),
    });
  const lines = text(out) ?? [];
  expect(lines.length).toBeLessThanOrEqual(500);
  expect(lines.at(-1)).toBe("299");
  // The page has all it takes, and older output is not offered.
  expect(out.older).toBe(true);
  expect(out.first).toBeUndefined();
});

test("loads where nobody says which browser it is, as in React Native", () => {
  // In a process of its own, because a module loads only once.
  const file = new URL("../src/terminal.ts", import.meta.url).href;
  const script = `
    const { exit } = process;
    const { log } = console;
    Object.defineProperty(globalThis, "navigator", {
      value: { product: "ReactNative" }, configurable: true,
    });
    globalThis.window = globalThis;
    delete process.title;
    import(${JSON.stringify(file)}).then(
      ({ Output }) => { log(typeof Output); },
      (error) => { log(String(error)); exit(1); },
    );`;
  const { stdout, status } = spawnSync(process.execPath, ["-e", script], {
    encoding: "utf8",
  });
  expect([stdout.trim(), status]).toEqual(["function", 0]);
});
