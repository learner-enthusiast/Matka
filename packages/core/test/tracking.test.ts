import {
  sessionEventSchema,
  sessionViewSchema,
  type LifecycleEvent,
  type Observation,
} from "@matka/protocol";
import { beforeEach, describe, expect, it } from "vitest";
import {
  limits,
  nextStatus,
  SessionRegistry,
  TrackingError,
} from "../src/tracking/index.ts";

const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
let now: number;
let serial: number;
let registry: SessionRegistry;
const newId = () =>
  `00000000-0000-4000-9000-${String(++serial).padStart(12, "0")}`;
beforeEach(() => {
  now = Date.parse("2026-01-01T00:00:00Z");
  serial = 0;
  registry = new SessionRegistry({ now: () => now, newId });
});

const observation = (
  sessionId: string,
  event?: LifecycleEvent,
  extra: Partial<Observation> = {},
): Observation => ({
  agent: "codex",
  sessionId,
  occurredAt: new Date(now).toISOString(),
  ...(event ? { event } : {}),
  ...extra,
});
/** One second passes before each event. */
const send = (
  sessionId: string,
  event?: LifecycleEvent,
  extra: Partial<Observation> = {},
  id = newId(),
) => {
  now += 1_000;
  registry.observe(id, observation(sessionId, event, extra));
};
const started: LifecycleEvent = { type: "session.started", source: "startup" };
const resumed: LifecycleEvent = { type: "session.started", source: "resume" };
const prompt: LifecycleEvent = { type: "prompt.submitted" };
const tool: LifecycleEvent = { type: "tool.started", tool: "Bash" };
const toolDone: LifecycleEvent = { type: "tool.finished", tool: "Bash" };
const stop: LifecycleEvent = { type: "turn.completed" };
const end: LifecycleEvent = { type: "session.ended" };
const view = (sessionId: string) => {
  const found = registry.list().find((item) => item.sessionId === sessionId);
  if (!found) throw new Error("not listed");
  return sessionViewSchema.parse(found);
};
const types = (id: string) =>
  registry.events({ id }, 200).events.map(({ event }) => event.type);
const failure = (action: () => unknown) => {
  try {
    action();
  } catch (error) {
    if (error instanceof TrackingError) return error.code;
    throw error;
  }
  return undefined;
};

describe("agent status", () => {
  it.each([
    ["idle", prompt, "working"],
    [
      "working",
      { type: "permission.requested", tool: "Bash" },
      "waiting_for_input",
    ],
    ["waiting_for_input", toolDone, "working"],
    ["waiting_for_input", { type: "permission.answered" }, "working"],
    ["idle", { type: "permission.answered" }, "idle"],
    ["working", stop, "idle"],
    ["working", { type: "turn.interrupted" }, "interrupted"],
    ["working", { type: "turn.failed" }, "failed"],
    ["interrupted", { type: "turn.failed" }, "interrupted"],
    ["interrupted", toolDone, "interrupted"],
    ["idle", toolDone, "idle"],
    ["idle", { ...tool, subagent: true }, "idle"],
    ["idle", { type: "subagent.finished" }, "idle"],
    ["working", { type: "session.started", source: "compact" }, "working"],
    ["unknown", tool, "working"],
    ["idle", end, "ended"],
  ] as const)("%s + %o = %s", (from, event, to) => {
    expect(nextStatus(from, event)).toBe(to);
  });
});

it("discovers sessions without tracking them", () => {
  send(A, started, { project: "private-folder" });
  send(A, prompt);
  send(A, tool);
  expect(view(A)).toMatchObject({ status: "working", tracking: null });
  expect(JSON.stringify(registry)).not.toContain("private-folder");
  expect(JSON.stringify(registry.list())).not.toContain("Bash");
  expect(failure(() => registry.events({ id: A }, 10))).toBe("not_tracked");
});

it("keeps folder names only on request", () => {
  registry = new SessionRegistry({
    now: () => now,
    newId,
    keepProjectNames: true,
  });
  send(A, started, { project: "folder" });
  expect(view(A).project).toBe("folder");
});

it("tracks A only, from activation onwards", () => {
  for (const id of [A, B]) send(id, started);
  send(A, prompt);
  const { session, changed } = registry.track({ id: A });
  expect(changed).toBe(true);
  expect(session.tracking).toMatchObject({ active: true, events: 0 });
  expect(session.tracking?.runId).not.toBe(A);
  for (const event of [tool, toolDone, stop]) {
    send(A, event);
    send(B, event);
  }
  const { events } = registry.events({ id: A }, 200);
  expect(events.map(({ seq }) => seq)).toEqual(["1", "2", "3"]);
  for (const event of events) {
    expect(sessionEventSchema.parse(event)).toEqual(event);
    expect(event.runId).toBe(session.tracking?.runId);
  }
  expect(types(A)).toEqual(["tool.started", "tool.finished", "turn.completed"]);
  expect(view(B).tracking).toBeNull();
  expect(registry.counts()).toEqual({ sessions: 2, tracked: 1 });
});

it("makes repeated track and untrack harmless", () => {
  send(A, started);
  const first = registry.track({ id: A });
  const again = registry.track({ id: A });
  expect(again.changed).toBe(false);
  expect(again.session.tracking?.runId).toBe(first.session.tracking?.runId);
  send(A, prompt);
  expect(registry.untrack({ id: A }).changed).toBe(true);
  expect(registry.untrack({ id: A }).changed).toBe(false);
  // The history is gone at once, and later events are not kept.
  expect(failure(() => registry.events({ id: A }, 10))).toBe("not_tracked");
  send(A, stop);
  const next = registry.track({ id: A });
  expect(next.session.tracking?.runId).not.toBe(first.session.tracking?.runId);
  send(A, prompt);
  expect(registry.events({ id: A }, 10).events[0]?.seq).toBe("1");
});

it("activates the session that gave the command, even an unseen one", () => {
  send(B, started);
  const result = registry.control(newId(), "start", observation(A));
  expect(result.session).toMatchObject({ sessionId: A, status: "unknown" });
  expect(view(B).tracking).toBeNull();
  const status = registry.control(newId(), "status", observation(A));
  expect(status).toMatchObject({ changed: false });
  registry.control(newId(), "stop", observation(A));
  expect(view(A).tracking).toBeNull();
});

it("refuses ambiguous, unknown and outdated selections", () => {
  const other = "11111111-0000-4000-8000-00000000000a";
  send(A, started);
  send(other, started);
  send(A, started, { agent: "claude_code" });
  expect(failure(() => registry.track({ id: "0000000a" }))).toBe("ambiguous");
  expect(failure(() => registry.track({ id: A }))).toBe("ambiguous");
  expect(failure(() => registry.track({ id: "deadbeef" }))).toBe("not_found");
  expect(failure(() => registry.track({ id: "00000000" }))).toBe("not_found");
  expect(registry.counts().tracked).toBe(0);
  const chosen = view(other);
  send(other, resumed);
  expect(
    failure(() => registry.track({ id: other, instanceId: chosen.instanceId })),
  ).toBe("not_found");
  const selected = registry.track({ agent: "claude_code", id: "0000000a" });
  expect(selected.session.agent).toBe("claude_code");
});

it("applies repeated deliveries once", () => {
  send(A, started);
  registry.track({ id: A });
  const id = newId();
  send(A, prompt, {}, id);
  send(A, prompt, {}, id);
  send(A, tool, { toolCallId: "call-1" });
  send(A, tool, { toolCallId: "call-1" });
  send(A, toolDone, { toolCallId: "call-1" });
  // A second startup of an open session is a repeat, not a new instance.
  send(A, started);
  expect(types(A)).toEqual([
    "prompt.submitted",
    "tool.started",
    "tool.finished",
    "session.started",
  ]);
  expect(view(A).tracking?.active).toBe(true);
});

it("does not let a late event change the status or reopen a session", () => {
  send(A, started);
  registry.track({ id: A });
  const late = new Date(now).toISOString();
  send(A, prompt);
  send(A, stop);
  send(A, tool, { occurredAt: late });
  expect(view(A).status).toBe("idle");
  send(A, end);
  send(A, tool, { occurredAt: late });
  expect(view(A)).toMatchObject({
    status: "ended",
    tracking: { active: false },
  });
  expect(types(A)).toEqual([
    "prompt.submitted",
    "turn.completed",
    "tool.started",
    "session.ended",
  ]);
  expect(failure(() => registry.untrack({ id: A }))).toBeUndefined();
  expect(failure(() => registry.track({ id: A }))).toBe("not_live");
});

it("ends once, however often the agent says so", () => {
  send(A, started);
  registry.track({ id: A });
  for (let time = 0; time < 3; time++) send(A, end);
  expect(view(A)).toMatchObject({
    ...{ status: "ended", tracking: { active: false } },
  });
  expect(types(A)).toEqual(["session.ended"]);
  // A prompt still shows that it was opened again.
  send(A, prompt);
  expect(view(A)).toMatchObject({ status: "working", tracking: null });
});

it("starts a resumed conversation untracked, with or without its end", () => {
  for (const ended of [true, false]) {
    send(A, started);
    registry.track({ id: A });
    const before = view(A);
    if (ended) send(A, end);
    send(A, resumed);
    const after = view(A);
    expect(after).toMatchObject({ status: "idle", tracking: null });
    expect(after.instanceId).not.toBe(before.instanceId);
  }
  // The daemon may also miss the start of the new instance.
  registry.track({ id: A });
  send(A, end);
  send(A, prompt);
  expect(view(A)).toMatchObject({ status: "working", tracking: null });
});

it("marks silence as stale, and never as ended", () => {
  send(A, started);
  send(B, started);
  registry.track({ id: A });
  now += limits.staleMs + 1;
  expect(view(A)).toMatchObject({
    status: "idle",
    stale: true,
    tracking: { active: true },
  });
  expect(failure(() => registry.track({ id: B }))).toBe("not_live");
  send(B, prompt);
  expect(registry.track({ id: B }).changed).toBe(true);
  now += limits.untrackedMs + 1;
  expect(registry.list()).toHaveLength(2);
  now += limits.trackedMs;
  expect(registry.list()).toHaveLength(0);
});

it("stays within its limits", () => {
  send(A, started);
  registry.track({ id: A });
  for (let index = 0; index < limits.eventsPerRun + 5; index++) send(A, prompt);
  const { events, session } = registry.events({ id: A }, 200);
  expect(session.tracking?.events).toBe(limits.eventsPerRun);
  expect(events).toHaveLength(200);
  expect(events.at(-1)?.seq).toBe(String(limits.eventsPerRun + 5));
  for (let index = 0; index < limits.sessions + 5; index++)
    send(`session-${String(index).padStart(8, "0")}`, started);
  expect(registry.list()).toHaveLength(limits.sessions);
  expect(view(A).tracking?.active).toBe(true);
  for (const { sessionId, tracking } of registry.list())
    if (!tracking && registry.counts().tracked < limits.tracked)
      registry.track({ id: sessionId });
  const spare = registry.list().find(({ tracking }) => !tracking);
  expect(failure(() => registry.track({ id: spare?.sessionId ?? "" }))).toBe(
    "limit_reached",
  );
});

it("forgets everything on restart", () => {
  send(A, started);
  registry.track({ id: A });
  registry = new SessionRegistry({ now: () => now, newId });
  send(A, stop);
  expect(view(A)).toMatchObject({ status: "idle", tracking: null });
});
