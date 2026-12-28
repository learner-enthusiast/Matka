import type { HookFile } from "@matka/adapters";
import { describe, expect, test } from "vitest";
import {
  countInstalled,
  editHooks,
  parseSettings,
} from "../src/setup/settings.ts";

/** The shapes in the documentation of agents that are not supported yet. */
const shapes: Record<string, HookFile> = {
  // Claude Code, Codex, Gemini CLI and Grok Build
  groups: {
    ...{ file: "x.json", layout: { key: "hooks", events: "groups" } },
    handler: () => ({}),
  },
  // Copilot CLI and Cursor
  entries: {
    ...{ file: "x.json", layout: { key: "hooks", events: "entries" } },
    base: { version: 1 },
    handler: () => ({}),
  },
  // Antigravity CLI: a group with Matka's name next to those of others
  named: {
    ...{ file: "x.json", layout: { key: "matka", events: "entries" } },
    handler: () => ({}),
  },
};
const ours = ["sessionStart", "stop"].map((event) => ({
  event,
  handler: { type: "command", command: `/x/main.js hook codex ${event}` },
}));
const own = { command: "my-own", extra: { deep: [1] } };
const parse = (text: string | undefined) =>
  JSON.parse(text ?? "null") as Record<string, unknown>;

describe.each(Object.entries(shapes))("hooks as %s", (name, shape) => {
  const { key, events } = shape.layout;
  const edit = (
    text: string | undefined,
    remove: typeof ours,
    add: typeof ours,
    created = false,
  ) => editHooks(text, "x.json", remove, add, created, shape);
  const listed = (entry: object) =>
    events === "groups" ? { hooks: [entry] } : entry;

  test("a new file is written, repeated without effect and deleted", () => {
    const first = edit(undefined, [], ours);
    expect(parse(first.text)).toEqual({
      ...shape.base,
      [key]: Object.fromEntries(
        ours.map(({ event, handler }) => [event, [listed(handler)]]),
      ),
    });
    const { hooks } = parseSettings(first.text, "x.json", shape.layout);
    expect(countInstalled(hooks, ours)).toBe(2);
    expect(edit(first.text, ours, ours)).toMatchObject({
      ...{ text: first.text, added: 0, removed: 0 },
    });
    expect(edit(first.text, ours, [], true).text).toBeUndefined();
  });

  test("everything that somebody else wrote stays as it was", () => {
    const before = {
      theirs: { stop: [own] },
      ...(name === "entries" ? { version: 1 } : {}),
      [key]: { stop: [listed(own)], other: [listed(own)] },
      last: true,
    };
    const text = JSON.stringify(before, null, 4) + "\n";
    const added = edit(text, [], ours);
    expect(Object.keys(parse(added.text))).toEqual(Object.keys(before));
    expect(parse(added.text)).toMatchObject({
      ...{ theirs: before.theirs, last: true },
      [key]: { other: [listed(own)] },
    });
    expect(edit(added.text, ours, []).text).toBe(text);
  });

  test("an edited hook of ours is left alone", () => {
    const [first] = ours;
    const changed = { ...first?.handler, timeout: 99 };
    const text = JSON.stringify({ [key]: { sessionStart: [listed(changed)] } });
    expect(edit(text, ours, ours)).toMatchObject({ added: 1, edited: 1 });
  });

  test("a shape that is not known is refused", () => {
    for (const wrong of [[], { stop: {} }, { stop: ["x"] }])
      expect(() => edit(JSON.stringify({ [key]: wrong }), [], ours)).toThrow(
        "unknown format",
      );
  });
});
