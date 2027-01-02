// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within as inside,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { ActivityEntry, AuditEntry } from "@matka/protocol";
import type { Api } from "@matka/client";
import { fakeLive } from "@matka/client/testing";
import { LiveProvider } from "../Live";
import { DashboardView } from "./Dashboard";
import {
  duration,
  exampleFacts,
  median,
  toAsks,
  toBuckets,
  toSpeeds,
  toSteps,
  toWeek,
} from "@matka/client";
import { readView } from "./view";

const id = (n: number) =>
  `6b0c4a52-7a5d-4b0e-9c62-${String(n).padStart(12, "0")}`;
const machine = { id: id(900), name: "workstation", revoked: false };
const ago = (minutes: number) =>
  new Date(Date.now() - minutes * 60_000).toISOString();
const step = (
  n: number,
  event: ActivityEntry["event"],
  minutes = 5,
): ActivityEntry => ({
  ...{ id: id(n), seq: String(n), event, status: "working", source: "matka" },
  ...{ occurredAt: ago(minutes), receivedAt: ago(minutes), machine },
  ...{ sessionId: id(500), agent: "codex", agentSessionId: "thread-12345678" },
});
const entry = (
  n: number,
  question: number,
  changes: Partial<AuditEntry>,
): AuditEntry => ({
  ...{ id: id(n), at: ago(5), action: "requested", actor: "device", machine },
  ...{ interventionId: id(question), sessionId: id(500), kind: "permission" },
  ...{ agent: "codex", outcome: null, command: null, reason: null },
  ...changes,
});

beforeEach(() => {
  const live = fakeLive();
  vi.stubGlobal("fetch", live.fetch);
  vi.stubGlobal("WebSocket", live.Socket);
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {
        return undefined;
      }
      unobserve() {
        return undefined;
      }
      disconnect() {
        return undefined;
      }
    },
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("a tool counts once, and a question with its answer", () => {
  const steps = toSteps([
    step(1, { type: "tool.started", category: "search" }),
    step(2, { type: "tool.finished", category: "search" }),
    step(3, { type: "permission.requested", category: "shell" }),
    step(4, null),
  ]);
  expect(steps.map(({ kind }) => kind)).toEqual(["read", null, "ask", null]);
  const asks = toAsks([
    entry(1, 1, { action: "answered", at: ago(4), outcome: "deny" }),
    entry(2, 1, {}),
    entry(3, 2, { action: "expired" }),
    entry(4, 2, {}),
    entry(5, 3, {}),
    entry(6, 4, { kind: "reply" }),
    // Asked before what was read, so how long it took is not known.
    entry(7, 5, { action: "answered", kind: "question" }),
  ]);
  expect(asks.map(({ end }) => end)).toEqual([
    ...["denied", "missed", null, "written"],
  ]);
  expect(Math.round(asks[0]?.seconds ?? 0)).toBe(60);
  expect(asks[3]?.seconds).toBeNull();
});

test("every step is in one period, one hour and no step is lost", () => {
  const now = Date.now();
  const { steps, asks } = exampleFacts(now);
  for (const range of ["day", "week", "month"] as const) {
    const buckets = toBuckets([], range, now);
    const from = buckets[0]?.at ?? 0;
    const counted = steps.filter(({ at }) => at >= from);
    const sum = toBuckets(counted, range, now)
      .flatMap(({ read, edit, run, ask }) => [read, edit, run, ask])
      .reduce((a, b) => a + b, 0);
    expect(sum).toBe(counted.length);
    expect(
      buckets.every(({ at }, n) => buckets[n - 1]?.until !== at || n),
    ).toBe(true);
  }
  expect(
    toWeek(steps)
      .flat()
      .reduce((a, b) => a + b),
  ).toBe(steps.length);
  expect(toSpeeds(asks).reduce((sum, { count }) => sum + count, 0)).toBe(
    asks.filter(({ seconds }) => seconds !== null).length,
  );
  expect(median([])).toBeNull();
  expect([null, 59.6, 119.7, 150, 5400].map(duration)).toEqual([
    ...["None yet", "1 min", "2 min", "2 min 30 s", "1.5 h"],
  ]);
  expect(median([3, 1, 2, 10])).toBe(2.5);
});

test("the address only holds a known view", () => {
  expect(readView({ range: "year", agent: "x", machine: "<b>" })).toEqual({
    ...{ range: "week", agent: "", machine: "" },
  });
  expect(readView({ range: "day", agent: "codex" }).agent).toBe("codex");
});

const show = (items: ActivityEntry[], audit: AuditEntry[] = []) => {
  const page = <T,>(list: T[]) => ({
    query: () => Promise.resolve({ items: list, nextCursor: null }),
  });
  const api = {
    sessions: { activity: page(items) },
    interventions: { audit: page(audit), list: page([]) },
  };
  return render(
    <LiveProvider
      url="https://api.test"
      getToken={() => Promise.resolve("token")}
    >
      <DashboardView
        // @ts-expect-error Only what this page reads.
        api={api satisfies Partial<Record<keyof Api, unknown>>}
        start={readView({})}
      />
    </LiveProvider>,
  );
};
const tile = (name: string) =>
  screen.getByText(name).parentElement?.textContent ?? "";

test("invented numbers are only shown as such", async () => {
  show([]);
  await screen.findByText("These numbers are invented.");
  expect(screen.getAllByText("Example").length).toBeGreaterThan(5);
  fireEvent.click(screen.getByRole("button", { name: "Your sessions" }));
  expect(screen.queryByText("These numbers are invented.")).toBeNull();
  expect(tile("Steps by agents")).toContain("0");
  screen.getByText(/Nothing happened in this period\. Choose/u);
});

test("own numbers come first, and a bar chooses an agent", async () => {
  show([
    step(1, { type: "tool.started", category: "edit" }),
    step(2, { type: "tool.started", category: "shell" }),
    { ...step(3, { type: "tool.started", category: "read" }), agent: "grok" },
  ]);
  const agents = await screen.findByRole("region", { name: "By agent" });
  expect(screen.queryByText("These numbers are invented.")).toBeNull();
  expect(tile("Steps by agents")).toContain("3");
  fireEvent.click(inside(agents).getByRole("button", { name: /Codex/u }));
  expect(tile("Steps by agents")).toContain("2");
  expect(window.location.search).toBe("?agent=codex");
});
