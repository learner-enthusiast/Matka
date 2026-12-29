import type { RunEventBody } from "@matka/protocol";
import { MAX_SUBAGENTS } from "@matka/protocol";
import { describe, expect, it } from "vitest";
import { subagentsOf } from "../src/tracking/subagents.ts";

const start = (id: string, more = {}): RunEventBody => ({
  ...{ type: "subagent.started", id, ...more },
});
const end = (id: string, more = {}): RunEventBody => ({
  ...{ type: "subagent.finished", id, ...more },
});
/** A call that started `started`, made by `by` or by the session itself. */
const call = (started: string, by?: string): RunEventBody => ({
  ...{ type: "tool.finished", category: "agent", started },
  ...(by ? { subagent: true, by } : {}),
});
const uses = (by: string): RunEventBody => ({
  ...{ type: "tool.started", category: "shell", subagent: true, by },
});
const of = (events: RunEventBody[], isLive = true) =>
  subagentsOf(
    events.map((event, n) => ({
      event,
      at: new Date(Date.UTC(2026, 0, 1, 0, 0, n)).toISOString(),
    })),
    isLive,
  );
const parents = (events: RunEventBody[]) =>
  Object.fromEntries(of(events).items.map(({ id, parent }) => [id, parent]));
const states = (events: RunEventBody[], isLive = true) =>
  of(events, isLive).items.map(({ state }) => state);

describe("subagents of a session", () => {
  it("connects them only by what a call answered", () => {
    // In the order that the live lab saw in Claude Code.
    const events = [
      ...[call("a"), start("a"), start("b"), call("b"), start("c")],
      ...[uses("b"), uses("c"), end("c"), end("b"), call("c", "a"), end("a")],
    ];
    expect(parents(events)).toEqual({ a: "root", b: "root", c: { id: "a" } });
    expect(states(events)).toEqual(["finished", "finished", "finished"]);
    expect(of(events).items[1]).toMatchObject({
      tools: [{ category: "shell", count: 1 }],
      starts: 1,
    });
  });

  it("does not guess from order, nesting in time or kind", () => {
    const events = [start("a"), uses("a"), start("b"), end("b"), end("a")];
    expect(parents(events)).toEqual({ a: null, b: null });
    // Someone called, but nobody knows who.
    const unnamed: RunEventBody = {
      ...{ type: "tool.finished", category: "agent" },
      ...{ subagent: true, started: "a" },
    };
    expect(parents([start("a"), unnamed])).toEqual({ a: null });
  });

  it("believes no circle, no self and no two parents", () => {
    expect(parents([call("a", "a")])).toEqual({ a: null });
    expect(parents([call("a", "b"), call("b", "a")])).toEqual({
      a: null,
      b: null,
    });
    // What hangs below a circle has no known way to the session either.
    expect(
      parents([call("a", "b"), call("b", "a"), call("c", "a")]),
    ).toMatchObject({ c: null });
    expect(parents([call("a"), call("b"), call("b", "a")])).toEqual({
      a: "root",
      b: null,
    });
  });

  it("keeps the agent's own helpers apart", () => {
    const helper = end("h", { helper: true });
    expect(of([start("a"), helper, end("x"), end("a")])).toMatchObject({
      ...{ helpers: 1, unclear: 1, items: [{ id: "a" }] },
    });
    // Its start was missed, but it used a tool, so it is a subagent.
    expect(of([uses("a"), end("a")])).toMatchObject({
      ...{ unclear: 0, items: [{ startedAt: null, state: "finished" }] },
    });
  });

  it("says that one works only while that can be true", () => {
    expect(states([start("a")])).toEqual(["working"]);
    expect(states([start("a")], false)).toEqual(["unknown"]);
    const source = "resume" as const;
    const again: RunEventBody = { type: "session.started", source };
    expect(states([start("a"), again])).toEqual(["unknown"]);
    expect(states([start("a"), again, start("a")])).toEqual(["working"]);
    const compact: RunEventBody = { ...again, source: "compact" };
    expect(states([start("a"), compact])).toEqual(["working"]);
    const gap: RunEventBody = {
      ...{ type: "tracking.resumed", since: "2026-01-01T00:00:00.000Z" },
      after: "daemon_stopped",
    };
    expect(states([start("a"), gap])).toEqual(["unknown"]);
  });

  it("goes on with one that is started again, in any order", () => {
    const twice = [start("a"), end("a"), start("a")];
    expect(states(twice)).toEqual(["working"]);
    expect(of(twice).items[0]).toMatchObject({ starts: 2, finishedAt: null });
    expect(states([...twice, end("a")])).toEqual(["finished"]);
    // Each report is a process of its own, and the end can overtake.
    expect(states([end("a"), start("a")])).toEqual(["finished"]);
  });

  it("is bounded, and ignores events that name nobody", () => {
    const many = Array.from({ length: MAX_SUBAGENTS + 5 }, (_, n) =>
      start(`a${String(n)}`),
    );
    const result = of(many);
    expect(result.items).toHaveLength(MAX_SUBAGENTS);
    expect(result.more).toBe(true);
    expect(
      of([{ type: "subagent.started" }, { type: "subagent.finished" }]),
    ).toEqual({ items: [], helpers: 0, unclear: 0, more: false });
  });
});
