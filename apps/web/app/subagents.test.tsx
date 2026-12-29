// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import type { Api } from "@matka/client";
import type { SessionSummary, Subagent, SubagentList } from "@matka/protocol";
import { Subagents } from "./sessions/[id]/Subagents";

let list: SubagentList | undefined;
let error = "";
vi.mock("./Live", () => ({
  useResource: () => ({ data: list, error, refresh: vi.fn() }),
}));
afterEach(() => {
  cleanup();
  error = "";
});

const at = "2026-12-29T10:00:00.000Z";
const one = (id: string, changes: Partial<Subagent> = {}): Subagent => ({
  ...{ id, kind: "general-purpose", parent: "root", state: "finished" },
  ...{ startedAt: at, finishedAt: at, lastEventAt: at, starts: 1, tools: [] },
  ...changes,
});
function show(changes: Partial<SubagentList>, agent = "claude_code") {
  list = {
    ...{ coverage: "nested", items: [], helpers: 0, unclear: 0, more: false },
    ...changes,
  };
  const session = { id: "s", agent } as SessionSummary;
  return render(<Subagents api={{} as Api} session={session} quiet={false} />);
}

test("a child stands below the one that started it", () => {
  show({
    items: [
      one("a", { tools: [{ category: "agent", count: 1 }] }),
      one("b", { parent: { id: "a" }, state: "working", finishedAt: null }),
      one("c", { parent: null, kind: null, state: "unknown" }),
    ],
    helpers: 2,
    unclear: 1,
  });
  const own = screen.getByRole("list", { name: "Started by the session" });
  const below = within(own).getByRole("list", {
    name: "Started by subagent 1",
  });
  expect(within(below).getByText(/^Subagent 2/u).textContent).toBe(
    "Subagent 2 (general-purpose) · Working",
  );
  const loose = screen.getByRole("list", {
    name: "Not known who started them",
  });
  expect(within(loose).getByText(/^Subagent 3/u).textContent).toBe(
    "Subagent 3 · End not reported",
  );
  expect(screen.getByText("1 subagent")).toBeDefined();
  expect(screen.getByText(/2 helpers of the agent itself also/u)).toBeDefined();
  expect(screen.getByText(/1 more end was reported without/u)).toBeDefined();
  // Nothing here can be sent to one of them.
  expect(screen.queryByRole("button")).toBeNull();
  expect(screen.queryByRole("textbox")).toBeNull();
});

test("nothing reported is not the same as nothing there", () => {
  show({ coverage: "none" }, "cursor");
  expect(screen.getByText(/cannot say whether there are any/u)).toBeDefined();
  expect(screen.queryByText("None were reported.")).toBeNull();
  cleanup();
  show({ coverage: "flat" }, "codex");
  expect(screen.getByText("None were reported.")).toBeDefined();
});

test("a failure is shown, but not twice", () => {
  list = undefined;
  error = "Cannot reach the Matka server.";
  const session = { id: "s", agent: "codex" } as SessionSummary;
  const { rerender, container } = render(
    <Subagents api={{} as Api} session={session} quiet={false} />,
  );
  expect(screen.getByText(/Cannot reach/u)).toBeDefined();
  rerender(<Subagents api={{} as Api} session={session} quiet />);
  expect(container.textContent).toBe("");
});
