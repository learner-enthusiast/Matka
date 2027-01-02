// @vitest-environment jsdom
import {
  cleanup,
  configure,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type {
  LaunchAgent,
  LaunchControls as Controls,
  LaunchInput,
  LaunchTarget,
  LaunchView,
  SessionSummary,
} from "@matka/protocol";
import type { Api } from "@matka/client";
import { fakeLive, type FakeLive } from "@matka/client/testing";
import { LiveProvider } from "./Live";
import { LaunchControls } from "./sessions/Launch";
import { NewAgentView } from "./sessions/new/NewAgent";
import { Steer } from "./sessions/[id]/Steer";

// Component behavior only. The API and the stream are stubs.
configure({ asyncUtilTimeout: 5_000 });
vi.setConfig({ testTimeout: 20_000 });
const id = (n: number) =>
  `6b0c4a52-7a5d-4b0e-9c62-${String(n).padStart(12, "0")}`;
const now = new Date().toISOString();
const machine = { id: id(900), name: "workstation", revoked: false };
const agent = (
  kind: LaunchAgent["agent"],
  changes: Partial<LaunchAgent> = {},
): LaunchAgent => ({
  ...{ agent: kind, runtime: "0123456789abcdef", version: "1.0.0" },
  ...{
    state: "ready",
    modes: ["plan"],
    models: null,
    efforts: [],
    savesModel: false,
  },
  needsPrompt: { start: false, resume: false },
  ...changes,
});
const target = (
  changes: Partial<LaunchTarget["offer"]> = {},
): LaunchTarget => ({
  machine,
  offer: {
    policy: id(800),
    agents: [
      agent("claude_code"),
      agent("codex", { needsPrompt: { start: true, resume: true }, modes: [] }),
      agent("gemini", { state: "missing" }),
    ],
    projects: [
      { id: id(701), name: "app" },
      { id: id(702), name: "site" },
    ],
    ...{ answers: false, conversations: null, limit: 2, running: [] },
    using: [],
    ...changes,
  },
});
const view = (changes: Partial<LaunchView> = {}): LaunchView => ({
  ...{ id: id(1), kind: "start", state: "requested", reason: null },
  ...{ byConnection: false, machine, machineConnected: true },
  ...{ agent: "claude_code", project: "app", sessionId: null, prompt: "none" },
  ...{ createdAt: now, expiresAt: now, finishedAt: null },
  ...changes,
});

let live: FakeLive;
beforeEach(() => {
  window.history.replaceState(null, "", "/sessions/new");
  live = fakeLive();
  vi.stubGlobal("fetch", live.fetch);
  vi.stubGlobal("WebSocket", live.Socket);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
function setup(targets = [target()], first = view()) {
  const state = {
    targets,
    launch: first,
    controls: { stop: null, resume: null, change: null } as Controls,
  };
  const calls = {
    request: vi.fn<(input: LaunchInput) => Promise<unknown>>(() =>
      Promise.resolve({ status: "recorded", launch: state.launch }),
    ),
    cancel: vi.fn(() => {
      state.launch = { ...state.launch, state: "cancelled" };
      return Promise.resolve(state.launch);
    }),
  };
  const api = {
    launches: {
      targets: { query: () => Promise.resolve({ items: state.targets }) },
      controls: { query: () => Promise.resolve(state.controls) },
      list: { query: () => Promise.resolve({ items: [], nextCursor: null }) },
      get: { query: () => Promise.resolve(state.launch) },
      request: { mutate: calls.request },
      cancel: { mutate: calls.cancel },
    },
  } as unknown as Api;
  const show = (children: React.ReactNode) =>
    render(
      <LiveProvider
        url="http://127.0.0.1:4000/v1/live"
        getToken={() => Promise.resolve("token")}
      >
        {children}
      </LiveProvider>,
    );
  const become = (changes: Partial<LaunchView>) => {
    state.launch = { ...state.launch, ...changes };
    live.last().say({ type: "launch", id: state.launch.id });
  };
  return { api, calls, state, show, become };
}
const press = (name: string | RegExp) => {
  fireEvent.click(screen.getByRole("button", { name }));
};
const choose = (label: string, value: string) => {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
};

test("starts what was chosen, once, and follows it to its session", async () => {
  const { api, calls, show, become } = setup();
  show(<NewAgentView api={api} />);
  await screen.findByRole("button", { name: "Start Claude Code" });
  choose("Folder", id(702));
  choose("Mode", "plan");
  choose("First message, if you want", "fix the tests");
  press("Start Claude Code");
  press(/Start Claude Code|Sending/);
  await screen.findByText("Sent. Waiting for the machine to take it.");
  expect(calls.request).toHaveBeenCalledTimes(1);
  expect(calls.request.mock.calls[0]?.[0]).toEqual({
    deviceId: machine.id,
    idempotencyKey: expect.stringMatching(/^[\da-f-]{36}$/u) as string,
    request: {
      ...{ type: "start", agent: "claude_code", projectId: id(702) },
      ...{ policy: id(800), runtime: "0123456789abcdef" },
      ...{ mode: "plan", prompt: "fix the tests" },
    },
  });
  expect(window.location.search).toBe(`?request=${id(1)}`);
  expect(screen.queryByRole("link", { name: "Open the session" })).toBeNull();
  become({ state: "running", sessionId: id(500), prompt: "applied" });
  const link = await screen.findByRole("link", { name: "Open the session" });
  expect(link.getAttribute("href")).toBe(`/sessions/${id(500)}`);
  expect(screen.getByText(/It has your message/)).toBeDefined();
});

test("repeats a request that got no answer as the same request", async () => {
  const { api, calls, show } = setup();
  calls.request.mockRejectedValueOnce(new Error("lost"));
  show(<NewAgentView api={api} />);
  await screen.findByRole("button", { name: "Start Claude Code" });
  press("Start Claude Code");
  await screen.findByText(/Cannot reach the Matka server/);
  press("Start Claude Code");
  await screen.findByText(/Waiting for the machine/);
  const keys = calls.request.mock.calls.map(([one]) => one.idempotencyKey);
  expect(keys).toHaveLength(2);
  expect(new Set(keys).size).toBe(1);
});

test("shows the request again after a reload, and can withdraw it", async () => {
  window.history.replaceState(null, "", `/sessions/new?request=${id(1)}`);
  const { api, calls, show } = setup();
  show(<NewAgentView api={api} />);
  await screen.findByText("Sent. Waiting for the machine to take it.");
  press("Withdraw");
  await screen.findByText(/Withdrawn before the machine took it/);
  expect(calls.cancel).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("button", { name: "Withdraw" })).toBeNull();
  press("Start another");
  await screen.findByRole("button", { name: "Start Claude Code" });
  expect(window.location.search).toBe("");
});

test("says why nothing can be started", async () => {
  const none = setup([]);
  none.show(<NewAgentView api={none.api} />);
  await screen.findByText("No connected machine allows starting agents");
  expect(screen.getByText(/matka-cli launch allow/)).toBeDefined();
  cleanup();
  const { api, calls, show } = setup();
  show(<NewAgentView api={api} />);
  await screen.findByLabelText("Agent");
  choose("Agent", "gemini");
  expect(screen.getByText(/Gemini CLI was not found/)).toBeDefined();
  expect(
    screen
      .getByRole("button", { name: "Start Gemini CLI" })
      .hasAttribute("disabled"),
  ).toBe(true);
  // Codex names its session only with a message, and has no such mode.
  choose("Agent", "codex");
  expect(screen.queryByLabelText("Mode")).toBeNull();
  press("Start Codex");
  await screen.findByText(/only with a first message/);
  choose("First message", "/clear");
  press("Start Codex");
  await screen.findByText(/cannot begin with/);
  expect(calls.request).not.toHaveBeenCalled();
  cleanup();
  const full = setup([target({ limit: 1, running: [id(5)] })]);
  full.show(<NewAgentView api={full.api} />);
  await screen.findByText(/As many agents run there/);
});

test("resumes a conversation by its full ID only", async () => {
  const { api, calls, show } = setup();
  show(<NewAgentView api={api} />);
  fireEvent.click(await screen.findByLabelText("Go on with an earlier one"));
  press("Resume Claude Code");
  await screen.findByText("Enter the agent's own full ID.");
  expect(calls.request).not.toHaveBeenCalled();
  choose("Session ID", id(42));
  press("Resume Claude Code");
  await waitFor(() => {
    expect(calls.request.mock.calls[0]?.[0].request).toEqual({
      ...{ type: "resume_native", agent: "claude_code" },
      ...{ agentSessionId: id(42), policy: id(800) },
      runtime: "0123456789abcdef",
    });
  });
});

test("lists earlier conversations and never chooses one by itself", async () => {
  const kept = (n: number, agent: LaunchAgent["agent"]) => ({
    ...{ agent, agentSessionId: id(n), projectId: id(701), at: now },
  });
  const { api, calls, show } = setup([
    target({ conversations: [kept(41, "claude_code"), kept(43, "codex")] }),
  ]);
  show(<NewAgentView api={api} />);
  fireEvent.click(await screen.findByLabelText("Go on with an earlier one"));
  const list = screen.getByLabelText<HTMLSelectElement>("Earlier session");
  expect([...list.options].map(({ value }) => value)).toEqual([
    ...["", id(41), "by-id"],
  ]);
  press("Resume Claude Code");
  await screen.findByText("Choose a session.");
  expect(calls.request).not.toHaveBeenCalled();
  choose("Earlier session", "by-id");
  expect(screen.getByLabelText("Session ID")).toBeDefined();
  choose("Earlier session", id(41));
  press("Resume Claude Code");
  await waitFor(() => {
    expect(calls.request.mock.calls[0]?.[0].request).toMatchObject({
      ...{ type: "resume_native", agentSessionId: id(41) },
    });
  });
});

const models: LaunchAgent["models"] = {
  ...{ source: "account", items: [{ id: "opus", name: "Opus 5.6" }] },
};
test("offers the models of that machine's plan, or any by name", async () => {
  const { api, calls, show } = setup([
    target({
      agents: [
        agent("claude_code", { models }),
        agent("gemini", { models: { ...models, source: "version" } }),
        agent("cursor", { savesModel: true }),
      ],
    }),
  ]);
  show(<NewAgentView api={api} />);
  const field = await screen.findByLabelText("Model, if you want");
  expect(field.textContent).toContain("As Claude Code is set up there");
  expect(screen.getByText(/with its sign-in on that machine/)).toBeDefined();
  choose("Model, if you want", "opus");
  // It is not the model of another agent, which may not have it.
  choose("Agent", "cursor");
  expect(
    screen.getByText(/has not listed them.*keeps what you choose/),
  ).toBeDefined();
  choose("Agent", "gemini");
  expect(screen.getByText(/may not include all/)).toBeDefined();
  choose("Agent", "claude_code");
  choose("Model, if you want", "?");
  choose("Name of the model", "--yolo");
  press("Start Claude Code");
  await screen.findByText(/cannot be the name of a model/);
  expect(calls.request).not.toHaveBeenCalled();
  choose("Name of the model", " claude-opus-5[1m] ");
  press("Start Claude Code");
  await waitFor(() => {
    expect(calls.request.mock.calls[0]?.[0].request).toMatchObject({
      ...{ type: "start", model: "claude-opus-5[1m]" },
    });
  });
});

test("says so when the machine that one came from is not there", async () => {
  window.history.replaceState(null, "", `/sessions/new?machine=${id(901)}`);
  const { api, show } = setup();
  show(<NewAgentView api={api} />);
  await screen.findByText(/The machine that you came from/);
});

test("never claims to know what it does not", async () => {
  const { api, show, become } = setup();
  window.history.replaceState(null, "", `/sessions/new?request=${id(1)}`);
  show(<NewAgentView api={api} />);
  await screen.findByText(/Waiting for the machine/);
  for (const [changes, words] of [
    [{ state: "unconfirmed" }, /has not named its session yet/],
    [{ state: "running", prompt: "unknown" }, /Nothing shows that it got/],
    [{ state: "uncertain" }, /what happened is not known/],
    [{ state: "failed", reason: "ended_early" }, /ended before it named/],
    [{ state: "refused", reason: "folder_changed" }, /leads somewhere else/],
  ] as const) {
    become(changes);
    await screen.findByText(words);
  }
});

const session: SessionSummary = {
  ...{ id: id(500), agent: "claude_code", agentSessionId: "native-1" },
  ...{ machine, status: "working", tracking: "active", stale: false },
  machineConnected: true,
  ...{ startedAt: now, lastEventAt: now, endedAt: null, endReason: null },
  ...{ waiting: 0, promptInputId: null, commands: [], lastEvent: null },
};
test("stops an agent only after a second, deliberate click", async () => {
  const { api, calls, state, show } = setup(
    [],
    view({ kind: "stop", sessionId: id(500) }),
  );
  state.controls = { stop: id(7), resume: null, change: null };
  show(<LaunchControls api={api} session={session} />);
  fireEvent.click(await screen.findByRole("button", { name: /Stop Claude/ }));
  expect(document.activeElement?.textContent).toBe("Let it run");
  expect(calls.request).not.toHaveBeenCalled();
  press("Stop agent");
  await screen.findByText(/Waiting for the machine/);
  expect(calls.request.mock.calls[0]?.[0]).toMatchObject({
    deviceId: machine.id,
    request: { type: "stop", launchId: id(7) },
  });
});

const levels: LaunchAgent["models"] = {
  source: "account",
  items: [
    { id: "opus", name: "Opus 5.6", efforts: ["low", "high", "max"] },
    { id: "haiku", name: "Haiku 5.5", efforts: ["low", "high"] },
    { id: "old", name: "Old", efforts: [] },
  ],
};
const running = (using: { model: string | null; effort: string | null }) =>
  ({
    ...{ stop: id(7), resume: null },
    change: {
      ...agent("claude_code", { models: levels, efforts: ["low", "high"] }),
      ...{ policy: id(800), using },
    },
  }) satisfies Controls;
test("/model and /effort change a session that runs", async () => {
  const { api, calls, state, show } = setup();
  state.controls = running({ model: "opus", effort: "max" });
  show(<LaunchControls api={api} session={session} />);
  await screen.findByText("Started with Opus 5.6 and max effort.");
  fireEvent.click(screen.getByRole("button", { name: "/model" }));
  expect(screen.getByText(/right now is cut off/)).toBeDefined();
  press("Apply");
  await screen.findByText(/It runs with that already/);
  expect(calls.request).not.toHaveBeenCalled();
  choose("Model", "old");
  expect(screen.queryByLabelText("Effort")).toBeNull();
  expect(screen.getByText("This model has no levels of effort.")).toBeDefined();
  choose("Model", "haiku");
  // It does not have the level from before, so none is chosen for it.
  expect(screen.getByLabelText<HTMLSelectElement>("Effort").value).toBe("");
  choose("Effort", "high");
  press("Apply");
  await waitFor(() => {
    expect(calls.request.mock.calls[0]?.[0].request).toEqual({
      ...{ type: "resume", sessionId: id(500), policy: id(800) },
      ...{ replaces: id(7), runtime: "0123456789abcdef" },
      ...{ model: "haiku", effort: "high" },
    });
  });
});

test("the same words work as a message, and are never sent as one", async () => {
  const { api, calls, state, show } = setup();
  state.controls = running({ model: "opus", effort: null });
  const open = { ...session, promptInputId: id(9) };
  const steer = () => {
    show(<Steer api={api} session={open} onSent={() => undefined} />);
    return screen.getByRole("combobox");
  };
  const type = (value: string) => {
    const field = screen.getByRole("combobox");
    fireEvent.change(field, { target: { value } });
    fireEvent.keyDown(field, { key: "Enter" });
  };
  steer();
  type("/effort Extra High");
  await screen.findByLabelText("Effort");
  press("Apply");
  await screen.findByText(/no effort “xhigh” for this model/);
  press("Cancel");
  type("/model haiku 5.5");
  const model = await screen.findByLabelText<HTMLSelectElement>("Model");
  expect(model.value).toBe("haiku");
  press("Cancel");
  type("/effort high");
  await screen.findByLabelText("Effort");
  press("Apply");
  await screen.findByText(/Waiting for the machine/);
  expect(calls.request.mock.calls.map(([one]) => one.request)).toEqual([
    {
      ...{ type: "resume", sessionId: id(500), policy: id(800) },
      ...{ replaces: id(7), runtime: "0123456789abcdef" },
      ...{ model: "opus", effort: "high" },
    },
  ]);
  cleanup();
  // Started by hand in a terminal, where nobody may stop it from here.
  state.controls = { stop: null, resume: null, change: null };
  steer();
  type("/model opus");
  await screen.findByText(/started or resumed from here/);
  expect(screen.queryByRole("button", { name: "Apply" })).toBeNull();
});

test("a level that belongs to the model has to be chosen with it", async () => {
  const { api, calls, show } = setup([
    target({
      agents: [
        agent("cursor", {
          models: {
            source: "account",
            items: [
              {
                ...{ id: "grok-4.7", name: "Grok 4.7", needsEffort: true },
                efforts: ["low", "xhigh"],
              },
            ],
          },
        }),
      ],
    }),
  ]);
  show(<NewAgentView api={api} />);
  await screen.findByText(/Choose a model first/);
  choose("Model, if you want", "grok-4.7");
  press("Start Cursor CLI");
  await screen.findByText(/offered only with one/);
  expect(calls.request).not.toHaveBeenCalled();
  choose("Effort, if you want", "xhigh");
  choose("First message, if you want", "/effort high");
  press("Start Cursor CLI");
  await screen.findByText(/in their own fields/);
  choose("First message, if you want", "");
  press("Start Cursor CLI");
  await waitFor(() => {
    expect(calls.request.mock.calls[0]?.[0].request).toMatchObject({
      ...{ type: "start", model: "grok-4.7", effort: "xhigh" },
    });
  });
});

test("resumes a session in place, and shows nothing where it cannot", async () => {
  const { api, calls, state, show } = setup();
  const { container } = show(<LaunchControls api={api} session={session} />);
  await waitFor(() => {
    expect(container.textContent).toBe("");
  });
  cleanup();
  state.controls = {
    stop: null,
    resume: { ...agent("claude_code"), policy: id(800) },
    change: null,
  };
  show(<LaunchControls api={api} session={session} />);
  await screen.findByRole("button", { name: "Resume" });
  press("Resume");
  await waitFor(() => {
    expect(calls.request.mock.calls[0]?.[0].request).toEqual({
      ...{ type: "resume", sessionId: id(500), policy: id(800) },
      runtime: "0123456789abcdef",
    });
  });
});
