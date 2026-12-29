import { AppState } from "react-native";
import { cleanup, fireEvent, screen } from "@testing-library/react-native";
import { useRouter } from "expo-router";
import { promptHelp } from "@matka/client";
import type {
  LaunchAgent,
  LaunchOffer,
  LaunchView,
  Subagent,
} from "@matka/protocol";
import { newKey } from "../src/lib/new-key";
import { Devices } from "../src/screens/Devices";
import { NewAgent } from "../src/screens/NewAgent";
import { SessionScreen } from "../src/screens/Session";
import { fakeApi, fakeStream, session, show, uuid } from "./helpers";

const press = (name: string | RegExp) =>
  fireEvent.press(screen.getByRole("button", { name }));
const pick = (name: string | RegExp) =>
  fireEvent.press(screen.getByRole("radio", { name }));
const calls = (mock: jest.Mock) =>
  (mock.mock.calls as unknown[][]).map(([first]) => first);
const router = useRouter() as unknown as { push: jest.Mock };
const machine = { id: uuid(900), name: "workstation", revoked: false };
const agent = (more: Partial<LaunchAgent> = {}): LaunchAgent => ({
  ...{ agent: "claude_code", runtime: "0123456789abcdef", version: "2.1.358" },
  ...{
    state: "ready",
    modes: ["plan"],
    models: null,
    efforts: [],
    savesModel: false,
  },
  needsPrompt: { start: false, resume: false },
  ...more,
});
const offer = (agents = [agent()]) => ({
  ...{ policy: uuid(700), agents, answers: false, limit: 4, running: [] },
  using: [] as LaunchOffer["using"],
  conversations: null as LaunchOffer["conversations"],
  projects: [{ id: uuid(701), name: "app" }],
});
const launch = (more: Partial<LaunchView> = {}): LaunchView => ({
  ...{ id: uuid(800), kind: "start", state: "requested", reason: null },
  ...{ byConnection: false, machine, machineConnected: true },
  ...{ agent: "claude_code", project: "app", sessionId: null, prompt: "none" },
  ...{ createdAt: "2026-12-29T10:00:00.000Z", finishedAt: null },
  expiresAt: "2026-12-29T10:01:00.000Z",
  ...more,
});

beforeEach(() => {
  fakeStream();
  router.push.mockClear();
  jest
    .spyOn(AppState, "addEventListener")
    .mockImplementation(() => ({ remove: () => undefined }));
});
afterEach(async () => {
  await cleanup();
  jest.restoreAllMocks();
});

describe("new agent", () => {
  test("names the machine and the folder, and shows only what is stored", async () => {
    const { api, fake } = fakeApi({ targets: [{ machine, offer: offer() }] });
    fake.launch.mockImplementation(() => {
      fake.launches = [launch({ state: "running", sessionId: uuid(1) })];
      return Promise.resolve({ status: "recorded", launch: fake.launches[0] });
    });
    await show(api, <NewAgent />);
    await screen.findByText(/runs on workstation in app/u);
    await press("Start Claude Code");
    expect(calls(fake.launch)).toEqual([
      {
        deviceId: machine.id,
        idempotencyKey: expect.stringMatching(/^[\da-f-]{36}$/u) as string,
        request: {
          ...{ type: "start", projectId: uuid(701), agent: "claude_code" },
          ...{ policy: uuid(700), runtime: "0123456789abcdef" },
        },
      },
    ]);
    await screen.findByText("Claude Code started its session.");
    await press("Open the session");
    expect(router.push).toHaveBeenCalledWith(`/sessions/${uuid(1)}`);
  });

  test("a request without an answer is repeated with the same key", async () => {
    const { api, fake } = fakeApi({ targets: [{ machine, offer: offer() }] });
    fake.launch.mockRejectedValue(new Error("offline"));
    await show(api, <NewAgent />);
    await screen.findByText(/runs on workstation/u);
    await press("Start Claude Code");
    await screen.findByText(/Cannot reach the Matka server/u);
    await press("Start Claude Code");
    const keys = (calls(fake.launch) as { idempotencyKey: string }[]).map(
      ({ idempotencyKey }) => idempotencyKey,
    );
    expect(keys).toHaveLength(2);
    expect(new Set(keys).size).toBe(1);
  });

  test("goes on with an earlier conversation, with a chosen model", async () => {
    const models: LaunchAgent["models"] = {
      ...{ source: "account", items: [{ id: "opus", name: "Opus 5.6" }] },
    };
    const conversations: LaunchOffer["conversations"] = [
      {
        ...{ agent: "claude_code", agentSessionId: uuid(41) },
        ...{ projectId: uuid(701), at: "2026-12-28T10:00:00.000Z" },
      },
    ];
    const { api, fake } = fakeApi({
      targets: [
        { machine, offer: { ...offer([agent({ models })]), conversations } },
      ],
    });
    fake.launch.mockImplementation(() => {
      fake.launches = [launch({ kind: "resume" })];
      return Promise.resolve({ status: "recorded", launch: fake.launches[0] });
    });
    await show(api, <NewAgent machine={machine.id} />);
    await screen.findByText(/runs on workstation/u);
    await press(/^What to do/u);
    await pick("Go on with an earlier one");
    await press("Resume Claude Code");
    await screen.findByText("Choose a session.");
    expect(fake.launch).not.toHaveBeenCalled();
    await press(/^Earlier session/u);
    await pick(/^app, .*\(00000000\)$/u);
    await press(/^Model, if you want/u);
    await pick("Opus 5.6");
    await press("Resume Claude Code");
    expect(calls(fake.launch)).toMatchObject([
      {
        deviceId: machine.id,
        request: {
          ...{ type: "resume_native", agentSessionId: uuid(41) },
          model: "opus",
        },
      },
    ]);
  });

  test("a full ID does where nothing is listed", async () => {
    const { api, fake } = fakeApi({ targets: [{ machine, offer: offer() }] });
    fake.launch.mockRejectedValue(new Error("offline"));
    await show(api, <NewAgent machine={uuid(901)} />);
    await screen.findByText(/The machine that you came from/u);
    await press(/^What to do/u);
    await pick("Go on with an earlier one");
    const field = screen.getByLabelText("Session ID");
    await fireEvent.changeText(field, "short");
    await press("Resume Claude Code");
    await screen.findByText("Enter the agent's own full ID.");
    await fireEvent.changeText(field, uuid(42));
    await press("Resume Claude Code");
    expect(calls(fake.launch)).toMatchObject([
      { request: { type: "resume_native", agentSessionId: uuid(42) } },
    ]);
  });

  test("a machine leads to a new agent on it, if it is there", async () => {
    const device = (n: number, connected: boolean) => ({
      ...{ id: uuid(n), name: `machine${String(n)}`, os: "linux" },
      ...{ cliVersion: "0.1.0", connected, revokedAt: null, lastSeenAt: null },
    });
    const { api } = fakeApi({
      devices: [device(900, true), device(901, false)],
    });
    await show(api, <Devices />);
    await screen.findByText("machine900");
    expect(
      screen.queryByRole("button", { name: "New agent on machine901" }),
    ).toBeNull();
    await press("New agent on machine900");
    expect(router.push).toHaveBeenCalledWith(`/new-agent?machine=${uuid(900)}`);
    await cleanup();
  });

  test("nothing can be started where nothing is allowed or ready", async () => {
    const { api, fake } = fakeApi();
    await show(api, <NewAgent />);
    await screen.findByText("No connected machine allows starting agents");
    await cleanup();
    fake.targets = [
      { machine, offer: offer([agent({ state: "not_set_up" })]) },
    ];
    await show(api, <NewAgent />);
    await screen.findByText(/hooks for Claude Code are missing/u);
    await press("Start Claude Code");
    expect(fake.launch).not.toHaveBeenCalled();
  });
  test("keys are valid and differ", () => {
    const keys = Array.from({ length: 200 }, newKey);
    expect(new Set(keys).size).toBe(200);
    for (const key of keys)
      expect(key).toMatch(
        /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/u,
      );
  });
});

describe("one session", () => {
  test("stopping takes two steps, and resuming goes on in the same one", async () => {
    const { api, fake } = fakeApi({
      sessions: [session(1)],
      controls: { stop: uuid(800), resume: null, change: null },
    });
    fake.launch.mockImplementation(() => {
      fake.launches = [launch({ kind: "stop", state: "stopped" })];
      return Promise.resolve({ status: "recorded", launch: fake.launches[0] });
    });
    await show(api, <SessionScreen id={uuid(1)} />);
    await screen.findByText("Agent on the machine");
    await press("Stop Claude Code…");
    expect(fake.launch).not.toHaveBeenCalled();
    await press("Stop agent");
    expect(calls(fake.launch)).toMatchObject([
      { request: { type: "stop", launchId: uuid(800) } },
    ]);
    await screen.findByText("Claude Code was stopped.");
    await cleanup();

    fake.controls = {
      stop: null,
      resume: { ...agent(), policy: uuid(700) },
      change: null,
    };
    await show(api, <SessionScreen id={uuid(1)} />);
    await screen.findByText("Go on with this session");
    await press("Resume");
    expect(calls(fake.launch)[1]).toMatchObject({
      deviceId: machine.id,
      request: { type: "resume", sessionId: uuid(1), policy: uuid(700) },
    });
  });

  test("/model and /effort are the same as on the dashboard", async () => {
    const models: LaunchAgent["models"] = {
      source: "account",
      items: [
        { id: "opus", name: "Opus 5.6", efforts: ["low", "high"] },
        { id: "haiku", name: "Haiku 5.5", efforts: ["low"] },
      ],
    };
    const { api, fake } = fakeApi({
      sessions: [session(1, { promptInputId: uuid(7) })],
      controls: {
        ...{ stop: uuid(800), resume: null },
        change: {
          ...agent({ models, efforts: ["low", "high"] }),
          ...{ policy: uuid(700), using: { model: "opus", effort: "high" } },
        },
      },
    });
    fake.launch.mockRejectedValue(new Error("offline"));
    await show(api, <SessionScreen id={uuid(1)} />);
    await screen.findByText("Started with Opus 5.6 and high effort.");
    expect(screen.getByRole("button", { name: "/effort" })).toBeOnTheScreen();
    await press("/model");
    await press("Apply");
    await screen.findByText(/It runs with that already/u);
    expect(fake.launch).not.toHaveBeenCalled();
    await press(/^Model/u);
    await pick("Haiku 5.5");
    await press("Apply");
    await press("/model");
    // Typed as a message, it is still not one.
    const [shown] = fake.sessions;
    const field = screen.getByLabelText(shown ? promptHelp(shown) : "");
    await fireEvent.changeText(field, "/effort low");
    await press(/^\/effort \[level\]/u);
    await screen.findByRole("button", { name: "Cancel" });
    await press("Apply");
    expect(fake.decide).not.toHaveBeenCalled();
    const request = {
      ...{ type: "resume", sessionId: uuid(1), replaces: uuid(800) },
      ...{ policy: uuid(700), runtime: "0123456789abcdef" },
    };
    expect(calls(fake.launch)).toMatchObject([
      { request: { ...request, model: "haiku" } },
      { request: { ...request, model: "opus", effort: "low" } },
    ]);
  });

  test("a command is chosen and confirmed, and text stays text", async () => {
    const { api, fake } = fakeApi({
      sessions: [
        session(1, {
          ...{ agent: "codex", status: "idle", promptInputId: uuid(7) },
          commands: ["compact", "review"],
        }),
      ],
    });
    fake.decide.mockResolvedValue({ status: "recorded" });
    await show(api, <SessionScreen id={uuid(1)} />);
    const [shown] = fake.sessions;
    const field = await screen.findByLabelText(shown ? promptHelp(shown) : "");
    await fireEvent.changeText(field, "/");
    // A side question exists only in the terminal.
    expect(screen.getByRole("button", { name: /^\/side/u })).toBeDisabled();
    await press(/^\/compact/u);
    expect(fake.decide).not.toHaveBeenCalled();
    expect(screen.getByText(/cannot be undone/u)).toBeOnTheScreen();
    await press("Run /compact");
    await fireEvent.changeText(field, "/compact");
    await press("Send as plain text");
    expect(calls(fake.decide)).toMatchObject([
      { id: uuid(7), decision: { kind: "command", command: "compact" } },
      { id: uuid(7), decision: { kind: "prompt", text: "/compact" } },
    ]);
  });

  test("subagents stand below the one that started them", async () => {
    const at = "2026-12-29T10:00:00.000Z";
    const one = (id: string, more: Partial<Subagent> = {}): Subagent => ({
      ...{ id, kind: "general-purpose", parent: "root", state: "finished" },
      ...{ startedAt: at, finishedAt: at, lastEventAt: at },
      ...{ starts: 1, tools: [], ...more },
    });
    const { api } = fakeApi({
      sessions: [session(1)],
      subagents: {
        ...{ coverage: "nested", helpers: 1, unclear: 0, more: false },
        items: [
          one("a"),
          one("b", {
            ...{ parent: { id: "a" }, state: "working", finishedAt: null },
            tools: [{ category: "shell", count: 2 }],
          }),
        ],
      },
    });
    await show(api, <SessionScreen id={uuid(1)} />);
    await screen.findByRole("button", {
      name: "Subagent 1 (general-purpose), ended, started by the session",
    });
    await press("Subagent 2 (general-purpose), working, started by subagent 1");
    expect(screen.getByText("Tools: 2 commands")).toBeOnTheScreen();
    expect(screen.getByText(/1 helper of the agent itself/u)).toBeOnTheScreen();
  });
});
