import type { LifecycleEvent, SessionEvent } from "@matka/protocol";
import { runEventSchema } from "@matka/protocol";
import { expect, it } from "vitest";
import {
  limits,
  SessionRegistry,
  toRunEvent,
  type RunListener,
} from "../src/tracking/index.ts";

const uuid = (count: number) =>
  `00000000-0000-4000-8000-${String(count).padStart(12, "0")}`;

function world() {
  let ids = 0;
  let clock = Date.UTC(2026, 0, 1);
  const log: string[] = [];
  const listener: RunListener = {
    event: ({ event, seq }, status, hook) =>
      log.push([seq, event.type, status, hook].join(" ")),
    ended: (_runId, reason) => log.push("ended " + reason),
  };
  const newId = () => uuid(++ids);
  const registry = new SessionRegistry({ newId, now: () => clock, listener });
  const observe = (sessionId: string, event: LifecycleEvent) => {
    clock += 1;
    registry.observe(newId(), {
      ...{ agent: "codex", sessionId, event, hook: "Stop" },
      occurredAt: new Date(clock).toISOString(),
    });
  };
  return {
    ...{ registry, log, observe },
    wait: (ms: number) => (clock += ms),
  };
}
const opened: LifecycleEvent = { type: "session.started", source: "startup" };
const done: LifecycleEvent = { type: "turn.completed" };

it("reports events of tracked runs only, then their end", () => {
  const { registry, log, observe } = world();
  observe("session-a", opened);
  observe("session-b", opened);
  registry.track({ id: "session-a" });
  observe("session-a", { type: "prompt.submitted" });
  observe("session-b", done);
  observe("session-a", { type: "session.ended" });
  observe("session-a", done);
  expect(log).toEqual([
    "1 prompt.submitted working Stop",
    "2 session.ended ended Stop",
    "ended session_ended",
    // Activity after the end belongs to a new, untracked instance.
    "ended resumed",
  ]);
});

it("reports untracking, resuming and expiry, and nothing without a run", () => {
  const { registry, log, observe, wait } = world();
  observe("session-a", opened);
  registry.untrack({ id: "session-a" });
  expect(log).toEqual([]);
  registry.track({ id: "session-a" });
  registry.untrack({ id: "session-a" });
  registry.track({ id: "session-a" });
  observe("session-a", { type: "session.started", source: "resume" });
  registry.track({ id: "session-a" });
  wait(limits.trackedMs + 1);
  registry.list();
  expect(log).toEqual(["ended untracked", "ended resumed", "ended expired"]);
});

it("turns every local event into a valid one without the tool's name", () => {
  const convert = (event: LifecycleEvent) => {
    const entry: SessionEvent = {
      ...{ v: 1, id: uuid(1), runId: uuid(2), seq: "9" },
      ...{ occurredAt: "2026-01-01T00:00:00.000Z", event },
    };
    const converted = toRunEvent(entry, "working", "PreToolUse");
    return runEventSchema.parse({ ...converted, seq: "2" }).event;
  };
  const category = (tool: string) =>
    convert({ type: "tool.started", tool, subagent: true, by: "a1" });
  expect(category("Bash")).toEqual({
    ...{ type: "tool.started", category: "shell", subagent: true, by: "a1" },
  });
  expect(category("apply_patch")).toMatchObject({ category: "edit" });
  expect(category("mcp")).toMatchObject({ category: "mcp" });
  // One command and one change of a file, in the words of each agent.
  for (const [shell, edit] of [
    ["Bash", "Edit"],
    ["run_terminal_command", "search_replace"],
    ["Shell", "Write"],
    ["bash", "create"],
    ["run_shell_command", "replace"],
    ["run_command", "replace_file_content"],
  ] as const) {
    expect(category(shell), shell).toMatchObject({ category: "shell" });
    expect(category(edit), edit).toMatchObject({ category: "edit" });
  }
  for (const name of ["AcmePayroll", "constructor", "__proto__", "toString"])
    expect(category(name)).toMatchObject({ category: "other" });
  const plain: LifecycleEvent[] = [
    opened,
    done,
    { type: "turn.failed" },
    { type: "turn.interrupted" },
    { type: "subagent.started" },
    { type: "subagent.finished" },
    { type: "subagent.started", id: "a1", kind: "Explore", parent: "root" },
    { type: "subagent.finished", id: "a1", helper: true },
    { type: "prompt.submitted" },
  ];
  for (const event of plain) expect(convert(event)).toEqual(event);
});
