// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import type { Api } from "@matka/client";
import type { DecideInput, SessionSummary } from "@matka/protocol";
import { Steer } from "./sessions/[id]/Steer";

vi.mock("./Live", () => ({
  useResource: () => ({ data: undefined, error: "", refresh: vi.fn() }),
}));
afterEach(cleanup);

const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const session: SessionSummary = {
  ...{ id: id(1), agent: "codex", agentSessionId: id(2) },
  machine: { id: id(3), name: "workstation", revoked: false },
  ...{ machineConnected: true, status: "idle", tracking: "active" },
  ...{ stale: false, startedAt: "2026-12-29T10:00:00.000Z" },
  ...{ lastEventAt: "2026-12-29T10:00:00.000Z", endedAt: null },
  ...{ endReason: null, waiting: 0, lastEvent: null },
  ...{ promptInputId: id(7), commands: ["compact", "review"] },
};
function show(changes: Partial<SessionSummary> = {}) {
  const decide = vi.fn<(input: DecideInput) => Promise<{ status: string }>>(
    () => Promise.resolve({ status: "recorded" }),
  );
  const api = {
    interventions: { decide: { mutate: decide } },
  } as unknown as Api;
  render(
    <Steer
      api={api}
      session={{ ...session, ...changes }}
      onSent={() => undefined}
    />,
  );
  const field = screen.queryByRole<HTMLTextAreaElement>("combobox");
  return {
    decide,
    field: field as HTMLTextAreaElement,
    type: (value: string) =>
      fireEvent.change(field as HTMLTextAreaElement, { target: { value } }),
    key: (key: string) =>
      fireEvent.keyDown(field as HTMLTextAreaElement, { key }),
  };
}
const press = (name: string) => {
  fireEvent.click(screen.getByRole("button", { name }));
};
const shown = () =>
  screen
    .queryAllByRole("option")
    .map((one) => /^\/[a-z-]+/u.exec(one.textContent)?.[0]);

test("a command is searched, confirmed and sent as itself", async () => {
  const { decide, field, type, key } = show();
  type("please look at /tmp/a and and/or b");
  expect(shown()).toEqual([]);
  type("/");
  expect(shown()).toContain("/side");
  type("/re");
  expect(shown().slice(0, 2)).toEqual(["/review", "/resume"]);
  key("ArrowDown");
  expect(field.getAttribute("aria-activedescendant")).toMatch(/-1$/u);
  // It runs only in the terminal, so nothing happens.
  key("Enter");
  expect(screen.queryByRole("button", { name: /^Run/u })).toBeNull();
  key("ArrowUp");
  key("Enter");
  expect(decide).not.toHaveBeenCalled();
  expect(
    screen.getByRole("group", { name: "Run /review" }).textContent,
  ).toMatch(/Run \/review in Codex 00000002 on workstation\?/u);
  press("Cancel");
  type("/compact");
  key("Enter");
  expect(screen.getByText(/cannot be undone/u)).toBeDefined();
  press("Run /compact");
  await screen.findByText("Saved.");
  expect(decide.mock.calls).toEqual([
    [
      {
        ...{ id: id(7), sessionId: session.id },
        decision: { kind: "command", command: "compact" },
      },
    ],
  ]);
  expect(field.value).toBe("");
});

test("a lost answer never runs a command twice", async () => {
  const { decide, type, key } = show();
  type("/compact");
  key("Enter");
  decide.mockRejectedValueOnce(new TypeError("Failed to fetch"));
  press("Run /compact");
  await screen.findByText(/It can never run twice/u);
  press("Run /compact");
  await screen.findByText("Saved.");
  expect(decide.mock.calls[0]).toEqual(decide.mock.calls[1]);
});

test("a side question is explained and never imitated", () => {
  const { decide, type, key } = show();
  type("/btw what is this");
  const [option] = screen.getAllByRole("option");
  expect(option?.textContent).toMatch(/^\/side.*also \/btw.*does not imitate/u);
  expect(option?.getAttribute("aria-disabled")).toBe("true");
  key("Enter");
  fireEvent.click(option as HTMLElement);
  expect(decide).not.toHaveBeenCalled();
  expect(screen.queryByRole("group")).toBeNull();
});

test("an unknown command is sent only as text, and only on purpose", async () => {
  const { decide, type, key } = show();
  type("/deploy now");
  expect(screen.getByText(/Nothing is run/u)).toBeDefined();
  expect(screen.queryByRole("button", { name: "Send message" })).toBeNull();
  key("Enter");
  expect(decide).not.toHaveBeenCalled();
  expect(screen.getByText(/gets this as plain text/u)).toBeDefined();
  press("Send as plain text");
  await screen.findByText("Saved.");
  expect(decide.mock.calls[0]?.[0].decision).toEqual({
    ...{ kind: "prompt", text: "/deploy now" },
  });
});

test.each([
  [{ commands: [] }, /matka-cli remote <session> --prompts --commands/u],
  [{ status: "working" }, /needs an idle session/u],
  [{ machineConnected: false }, /The machine is not connected\./u],
] as const)("a command that cannot run now says why: %j", (changes, why) => {
  const { decide, type, key } = show(changes as Partial<SessionSummary>);
  type("/compact");
  expect(screen.getAllByRole("option")[0]?.textContent).toMatch(why);
  key("Enter");
  expect(screen.queryByRole("group")).toBeNull();
  expect(decide).not.toHaveBeenCalled();
});

test("commands can be looked up where nothing can be sent", () => {
  show({ agent: "grok", promptInputId: null, commands: [] });
  expect(screen.getByText("Commands of Grok Build")).toBeDefined();
  expect(screen.getByText("/btw")).toBeDefined();
  expect(screen.queryByRole("button", { name: /Send|Run/u })).toBeNull();
  cleanup();
  // Without a source only Matka's own are claimed.
  show({ agent: "cursor", promptInputId: null, commands: [] });
  expect(
    screen
      .getAllByRole("listitem")
      .map((one) => /^\/[a-z]+/u.exec(one.textContent)?.[0]),
  ).toEqual(["/model", "/effort"]);
});
