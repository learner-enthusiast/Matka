import { AppState, FlatList } from "react-native";
import {
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor,
} from "@testing-library/react-native";
import { useRouter } from "expo-router";
import { createClient } from "@matka/trpc/client";
import { Account } from "../src/screens/Account";
import { Connections } from "../src/screens/Connections";
import { Dashboard } from "../src/screens/Dashboard";
import { Devices } from "../src/screens/Devices";
import { Inbox } from "../src/screens/Inbox";
import { QuestionScreen } from "../src/screens/Question";
import { ActivityScreen } from "../src/screens/Activity";
import { OutputScreen } from "../src/screens/Output";
import { SessionScreen } from "../src/screens/Session";
import { Sessions } from "../src/screens/Sessions";
import {
  event,
  fakeApi,
  fakeStream,
  question,
  session,
  show,
  uuid,
  wrap,
} from "./helpers";

/** The error that the real client makes of a refusal. */
async function refused(code: string): Promise<Error> {
  const body = { error: { message: "", code: -32004, data: { code } } };
  const client = createClient("https://matka.example/trpc", undefined, {
    fetch: () => Promise.resolve(Response.json(body, { status: 404 })),
  });
  return client.devices.list.query().then(
    () => new Error("Not refused"),
    (error: unknown) => error as Error,
  );
}
const press = (name: string | RegExp) =>
  fireEvent.press(screen.getByRole("button", { name }));
/** What the first call was given. */
const sent = (mock: jest.Mock) => (mock.mock.calls as unknown[][])[0]?.[0];
const router = useRouter() as unknown as { push: jest.Mock };

let stream: ReturnType<typeof fakeStream>;
let appState: (state: string) => void;
beforeEach(() => {
  stream = fakeStream();
  router.push.mockClear();
  jest.spyOn(AppState, "addEventListener").mockImplementation(((
    _type: string,
    listener: (state: string) => void,
  ) => {
    appState = listener;
    return { remove: () => undefined };
  }) as never);
});
afterEach(async () => {
  await cleanup();
  jest.restoreAllMocks();
});

describe("inbox", () => {
  test("shows the oldest blocking question first, and offers apart", async () => {
    const { api } = fakeApi({
      questions: [
        question(3, { request: { kind: "reply" }, agent: "codex" }),
        question(2),
        question(1),
      ],
    });
    await show(api, <Inbox />);
    await screen.findByText("2 questions are waiting for you.");
    const commands = screen.getAllByText(/^rm -r/u);
    expect(commands.map((one) => one.props.children as unknown)).toEqual([
      ...["rm -r build1", "rm -r build2"],
    ]);
    expect(screen.getByText("Idle sessions")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("rm -r build1"));
    expect(router.push).toHaveBeenCalledWith(`/questions/${uuid(101)}`);
  });
  test("a new question appears by itself", async () => {
    const { api, fake } = fakeApi();
    await show(api, <Inbox />);
    await screen.findByText("Nothing is waiting for you.");
    expect(
      screen.getByText(/does not send notifications yet/u),
    ).toBeOnTheScreen();
    fake.questions = [question(1)];
    await stream.say({
      type: "intervention",
      sessionId: uuid(1),
      id: uuid(101),
    });
    await screen.findByText("rm -r build1", {}, { timeout: 4_000 });
  });
  test("a failure is said, and what is shown is called outdated", async () => {
    const { api, fake } = fakeApi({ questions: [question(1)] });
    await show(api, <Inbox />);
    await screen.findByText("rm -r build1");
    fake.failing = new Error("offline");
    await stream.say({
      type: "intervention",
      sessionId: uuid(1),
      id: uuid(101),
    });
    await screen.findByText(
      /Cannot reach the Matka server.*may be outdated/u,
      {},
      { timeout: 4_000 },
    );
    expect(screen.getByText("rm -r build1")).toBeOnTheScreen();
  });
});

describe("question", () => {
  test("approving takes two steps and shows only what the server says", async () => {
    const item = question(1);
    const { api, fake } = fakeApi({ questions: [item] });
    fake.decide.mockImplementation(() => {
      const next = {
        ...item,
        ...{ state: "submitted", now: new Date(Date.now() + 1).toISOString() },
        decision: { kind: "permission", action: "approve" },
      } as typeof item;
      fake.questions = [next];
      return Promise.resolve({ status: "recorded", intervention: next });
    });
    await show(api, <QuestionScreen id={item.id} />);
    await screen.findByText("rm -r build1");
    expect(screen.getByText(/workstation/u)).toBeOnTheScreen();
    await press("Approve…");
    expect(fake.decide).not.toHaveBeenCalled();
    expect(screen.getByText(/cannot be undone here/u)).toBeOnTheScreen();
    await press("Go back");
    await press("Approve…");
    await press("Approve");
    expect(sent(fake.decide)).toEqual({
      ...{ id: item.id, sessionId: item.sessionId },
      decision: { kind: "permission", action: "approve" },
    });
    await screen.findByText("Saved. Waiting for the machine to connect.");
    expect(screen.queryByText(/^Passed/u)).toBeNull();
    expect(screen.queryByRole("button", { name: "Deny" })).toBeNull();
    fake.questions = [
      {
        ...item,
        decision: { kind: "permission", action: "approve" },
        state: "handed_off",
        now: new Date(Date.now() + 5_000).toISOString(),
      },
    ];
    await stream.say({
      type: "intervention",
      sessionId: item.sessionId,
      id: item.id,
    });
    await screen.findByText(/^Passed to Claude Code/u, {}, { timeout: 4_000 });
  });
  test("a lost answer is not called saved, and is not sent by itself", async () => {
    const { api, fake } = fakeApi({ questions: [question(1)] });
    fake.decide.mockRejectedValue(new Error("offline"));
    await show(api, <QuestionScreen id={uuid(101)} />);
    await screen.findByText("rm -r build1");
    await press("Deny");
    await screen.findByText(/may not have been saved/u);
    expect(screen.getByRole("button", { name: "Deny" })).toBeEnabled();
    await stream.say({ type: "ready" });
    await act(() => new Promise((done) => setTimeout(done, 1_300)));
    expect(fake.decide).toHaveBeenCalledTimes(1);
  });
  test("a failed answer is forgotten once the outcome is known", async () => {
    const { api, fake } = fakeApi({ questions: [question(1)] });
    fake.decide.mockRejectedValue(new Error("offline"));
    await show(api, <QuestionScreen id={uuid(101)} />);
    await screen.findByText("rm -r build1");
    await press("Deny");
    await screen.findByText(/Cannot reach the Matka server/u);
    fake.questions = [
      question(1, { state: "cancelled", reason: "answered_locally" }),
    ];
    await stream.say({ type: "ready" });
    await screen.findByText(/answered on the machine/u, {}, { timeout: 4_000 });
    expect(screen.queryByText(/Cannot reach|may not have been/u)).toBeNull();
  });
  test("one press sends one answer", async () => {
    const { api, fake } = fakeApi({ questions: [question(1)] });
    fake.decide.mockReturnValue(new Promise(() => undefined));
    await show(api, <QuestionScreen id={uuid(101)} />);
    await screen.findByText("rm -r build1");
    await press("Deny");
    const busy = await screen.findByRole("button", { name: "Denying…" });
    expect(busy).toBeDisabled();
    await fireEvent.press(busy);
    expect(fake.decide).toHaveBeenCalledTimes(1);
  });
  test("without the whole command there is no approval", async () => {
    const { api } = fakeApi({
      questions: [
        question(1, {
          request: {
            ...{ kind: "permission", category: "mcp", allowed: ["deny"] },
          },
        }),
      ],
    });
    await show(api, <QuestionScreen id={uuid(101)} />);
    await screen.findByText(/can only be approved in Claude Code/u);
    expect(screen.queryByRole("button", { name: /Approve/u })).toBeNull();
    expect(screen.getByRole("button", { name: "Deny" })).toBeOnTheScreen();
  });
  test.each([
    ["expired", {}, /Nobody answered in time/u],
    ["cancelled", { reason: "answered_locally" }, /answered on the machine/u],
    ["uncertain", {}, /may or may not have reached/u],
    ["not_delivered", { reason: "session_moved_on" }, /It did not reach/u],
  ] as const)("%s offers no buttons", async (state, more, words) => {
    const { api } = fakeApi({ questions: [question(1, { state, ...more })] });
    await show(api, <QuestionScreen id={uuid(101)} />);
    await screen.findByText(words);
    expect(screen.queryByRole("button", { name: /Deny|Approve/u })).toBeNull();
  });
  test("time that ran out ends the buttons by the server's clock", async () => {
    // This phone is a day behind.
    const day = 86_400_000;
    const now = new Date(Date.now() + day).toISOString();
    const expiresAt = new Date(Date.now() + day + 1_200).toISOString();
    const { api } = fakeApi({ questions: [question(1, { now, expiresAt })] });
    await show(api, <QuestionScreen id={uuid(101)} />);
    await screen.findByRole("button", { name: "Deny" });
    await screen.findByText(/Nobody answered in time/u, {}, { timeout: 4_000 });
    expect(screen.queryByRole("button", { name: "Deny" })).toBeNull();
  });
  test("another person's question looks like a missing one", async () => {
    const { api, fake } = fakeApi();
    fake.failing = await refused("NOT_FOUND");
    await show(api, <QuestionScreen id={uuid(101)} />);
    await screen.findByText(/no longer exists, or belongs to another account/u);
  });

  const ask = (n: number) =>
    question(n, {
      request: {
        kind: "question",
        questions: [
          {
            ...{ text: `Which color for ${String(n)}?`, multiple: false },
            options: [{ label: "red" }, { label: "blue", description: "calm" }],
          },
        ],
      },
    });
  test("a draft stays with its question and its person", async () => {
    const { api } = fakeApi({ questions: [ask(1), ask(2)] });
    const view = await show(api, <QuestionScreen key="1" id={uuid(101)} />);
    const field = () => screen.getByLabelText(/^Your answer/u);
    await screen.findByText("Which color for 1?");
    await fireEvent.changeText(field(), "green");
    await view.rerender(wrap(api, <QuestionScreen key="2" id={uuid(102)} />));
    await screen.findByText("Which color for 2?");
    expect(field()).toHaveDisplayValue("");
    await view.rerender(wrap(api, <QuestionScreen key="1" id={uuid(101)} />));
    await screen.findByText("Which color for 1?");
    expect(field()).toHaveDisplayValue("green");
    await view.rerender(
      wrap(api, <QuestionScreen key="1" id={uuid(101)} />, "bob"),
    );
    await screen.findByText("Which color for 1?");
    expect(field()).toHaveDisplayValue("");
  });
  test("an option or own words answer a question, nothing does not", async () => {
    const { api, fake } = fakeApi({ questions: [ask(1)] });
    fake.decide.mockReturnValue(new Promise(() => undefined));
    await show(api, <QuestionScreen id={uuid(101)} />);
    await screen.findByText("Which color for 1?");
    await press("Send answer");
    await screen.findByText("Write or choose an answer first.");
    expect(fake.decide).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("radio", { name: "blue. calm" }));
    expect(screen.getByRole("radio", { name: "blue. calm" })).toBeChecked();
    await press("Send answer");
    expect(sent(fake.decide)).toMatchObject({
      decision: { kind: "question", answers: ["blue"] },
    });
  });
  test("a message must not be Matka's own command", async () => {
    const { api, fake } = fakeApi({
      questions: [question(1, { agent: "codex", request: { kind: "reply" } })],
    });
    await show(api, <QuestionScreen id={uuid(101)} />);
    const field = await screen.findByLabelText(/^Message\. Codex/u);
    await fireEvent.changeText(field, "$matka untrack");
    await press("Send message");
    await screen.findByText(/work only in the session itself/u);
    expect(fake.decide).not.toHaveBeenCalled();
  });
});

describe("sessions", () => {
  test("those that wait come first, once, and a filter can be cleared", async () => {
    const { api, fake } = fakeApi({
      sessions: [
        session(1),
        session(2, { status: "waiting_for_input", waiting: 1 }),
      ],
    });
    await show(api, <Sessions />);
    await screen.findByText("Waiting for input");
    const names = screen
      .getAllByText(/ on workstation$/u)
      .map((one) => (one.props.children as string[])[0]);
    expect(names).toEqual(["Claude Code 00000002", "Claude Code 00000001"]);
    expect(screen.getByText(/1 question needs your answer/u)).toBeOnTheScreen();
    await press("Agent: Any agent");
    fake.sessions = [];
    await fireEvent.press(screen.getByRole("radio", { name: "Codex" }));
    await waitFor(() => {
      expect(fake.list).toHaveBeenCalledWith(
        expect.objectContaining({ agent: "codex" }),
      );
    });
    await screen.findByText(
      "No session matches these filters.",
      {},
      { timeout: 4_000 },
    );
    await press("Clear filters");
    await screen.findByText("No sessions are shared yet");
  });
  test("a silent session is unknown, and an ended one says why", async () => {
    const { api } = fakeApi({
      sessions: [
        session(1, { stale: true }),
        session(2, { tracking: "ended", endReason: "unshared" }),
      ],
    });
    await show(api, <Sessions />);
    await screen.findByText("Unknown. Last known as working");
    screen.getByText(/No longer shared\. Sharing was stopped/u);
  });
  test("a session shows its events, its question and where they came from", async () => {
    const { api } = fakeApi({
      ...{ sessions: [session(1)], events: [event(2), event(1)] },
      questions: [question(1), question(2)],
    });
    await show(api, <SessionScreen id={uuid(1)} />);
    await screen.findByText("That is everything since sharing started.");
    expect(screen.getAllByText("Prompt sent")).toHaveLength(2);
    expect(screen.getAllByText(/, from UserPromptSubmit$/u)).toHaveLength(2);
    screen.getByText("rm -r build1");
    expect(screen.queryByText("rm -r build2")).toBeNull();
    await press("What can be answered here?");
    screen.getByText(/Claude Code offers no supported way to wake/u);
  });
});

describe("messages that no agent asked for", () => {
  test("a lost answer is sent again to the same place", async () => {
    const { api, fake } = fakeApi({
      sessions: [session(1, { promptInputId: uuid(700) })],
    });
    fake.decide.mockRejectedValueOnce(new TypeError("Network request failed"));
    fake.decide.mockResolvedValueOnce({ status: "recorded" });
    await show(api, <SessionScreen id={uuid(1)} />);
    const field = await screen.findByLabelText(/did not ask for this/u);
    await fireEvent.changeText(field, "use the other file");
    await press("Send message");
    await screen.findByText(/Your message is still here/u);
    await press("Send message");
    fake.questions = [
      question(1, {
        ...{ id: uuid(700), state: "handed_off", request: { kind: "prompt" } },
      }),
    ];
    // What the server says about it, and nothing more.
    await stream.say({
      ...{ type: "intervention", id: uuid(700), sessionId: uuid(1) },
    });
    await screen.findByText(/^Passed to Claude Code\./u, undefined, {
      timeout: 3_000,
    });
    const sent = {
      ...{ id: uuid(700), sessionId: uuid(1) },
      decision: { kind: "prompt", text: "use the other file" },
    };
    expect(fake.decide).toHaveBeenCalledTimes(2);
    expect(fake.decide).toHaveBeenNthCalledWith(1, sent);
    expect(fake.decide).toHaveBeenNthCalledWith(2, sent);
  });
  test("without its owner's consent there is no field", async () => {
    const { api } = fakeApi({ sessions: [session(1)] });
    await show(api, <SessionScreen id={uuid(1)} />);
    await screen.findByText("That is everything since sharing started.");
    screen.getByText(/^This session takes no messages/u);
    expect(screen.queryByRole("button", { name: "Send message" })).toBeNull();
  });
});

describe("terminal output", () => {
  const page = (cursor: string, text: string, reset = false) => ({
    ...{ type: "terminal", sessionId: uuid(1), reset, cursor },
    page: {
      ...{ more: reset, collecting: true },
      items: text
        ? [
            {
              ...{ cursor, streamId: uuid(7), generation: 1, removed: false },
              receivedAt: new Date().toISOString(),
              records: [
                {
                  ...{ kind: "output", seq: 1, offset: 0, text },
                  at: new Date().toISOString(),
                },
              ],
            },
          ]
        : [],
    },
  });
  test("follows, pauses, and goes on where it stopped", async () => {
    const { api, fake } = fakeApi();
    await show(api, <OutputScreen id={uuid(1)} />);
    const watch = { type: "watch", sessionId: uuid(1) };
    await waitFor(() => {
      expect(stream.last().sent).toEqual([watch]);
    });
    await stream.say(page("a", "", true));
    await screen.findByText(/^Nothing was sent yet/u);
    await stream.say(
      page("b", "\u001b[31mred\u001b[0m\r\n<b>plain</b>\r\n", true),
    );
    const red = await screen.findByText("red");
    expect(red.props.style).toMatchObject({ color: "#ff7b72" });
    screen.getByText("<b>plain</b>");
    await press("Pause");
    expect(stream.last().sent.at(-1)).toEqual({ ...watch, type: "unwatch" });
    await press("Follow");
    expect(stream.last().sent.at(-1)).toEqual({ ...watch, after: "b" });
    fake.terminal.mockResolvedValue({
      ...page("0", "earlier\r\n").page,
      more: false,
    });
    await press("Show earlier output");
    await screen.findByText("earlier");
    expect(sent(fake.terminal)).toMatchObject({ before: "b" });
    // Out of sight nothing is sent any more.
    await act(() => {
      appState("background");
    });
    expect(stream.live()).toBe(0);
    await act(() => {
      appState("active");
    });
    await waitFor(() => {
      expect(stream.last().sent).toEqual([{ ...watch, after: "b" }]);
    });
  });
});

describe("following terminal output", () => {
  const scroll = (y: number, height: number) =>
    fireEvent.scroll(screen.getByTestId("output"), {
      nativeEvent: {
        contentOffset: { x: 0, y },
        contentSize: { width: 300, height },
        layoutMeasurement: { width: 300, height: 600 },
      },
    });
  const grow = (height: number) =>
    fireEvent(screen.getByTestId("output"), "contentSizeChange", 300, height);
  test("stays at the end until the person scrolls up", async () => {
    const toEnd = jest
      .spyOn(FlatList.prototype, "scrollToEnd")
      .mockImplementation(() => undefined);
    const { api } = fakeApi();
    await show(api, <OutputScreen id={uuid(1)} />);
    await waitFor(() => {
      expect(stream.last().sent).toHaveLength(1);
    });
    const at = new Date().toISOString();
    const text = "line\r\n";
    const record = { kind: "output", seq: 1, offset: 0, at, text };
    await stream.say({
      ...{ type: "terminal", sessionId: uuid(1), reset: true, cursor: "a" },
      page: {
        ...{ more: false, collecting: true },
        items: [
          {
            ...{ cursor: "a", streamId: uuid(7), generation: 1 },
            ...{ removed: false, receivedAt: at, records: [record] },
          },
        ],
      },
    });
    await screen.findByText("line");
    const later = () => act(() => new Promise((done) => setTimeout(done, 200)));
    await scroll(400, 1_000);
    toEnd.mockClear();
    await grow(1_500);
    expect(toEnd).toHaveBeenCalledTimes(1);
    // Android did not have the new height yet, and stopped at the old end.
    await later();
    expect(toEnd.mock.calls.length).toBeGreaterThan(1);
    await scroll(900, 1_500);
    toEnd.mockClear();
    await later();
    expect(toEnd).not.toHaveBeenCalled();
    // The person looks at something further up.
    await scroll(500, 1_500);
    await grow(1_800);
    await later();
    expect(toEnd).not.toHaveBeenCalled();
    // Back at the end, it goes on.
    await scroll(1_200, 1_800);
    await grow(2_000);
    expect(toEnd).toHaveBeenCalled();
    toEnd.mockRestore();
  });
});

describe("life of the app", () => {
  test("in the background nothing is open or read", async () => {
    const { api, fake } = fakeApi({ sessions: [session(1)] });
    await show(api, <Sessions />);
    await screen.findByText(/on workstation/u);
    await waitFor(() => {
      expect(stream.live()).toBe(1);
    });
    await act(() => {
      appState("background");
    });
    expect(stream.live()).toBe(0);
    fake.list.mockClear();
    await act(() => new Promise((done) => setTimeout(done, 500)));
    expect(fake.list).not.toHaveBeenCalled();
    await act(() => {
      appState("active");
    });
    await waitFor(() => {
      expect(stream.live()).toBe(1);
      expect(fake.list).toHaveBeenCalled();
    });
  });
  test("another person gets another stream", async () => {
    const { api } = fakeApi();
    const view = await show(api, <Inbox />);
    await screen.findByText("Nothing is waiting for you.");
    await view.rerender(wrap(api, <Inbox />, "bob"));
    await waitFor(() => {
      expect(stream.sockets).toHaveLength(2);
    });
    expect(stream.live()).toBe(1);
    expect(stream.tokens).toEqual(["Bearer token", "Bearer token"]);
  });
});

describe("devices", () => {
  const device = {
    ...{ id: uuid(900), name: "workstation", os: "Linux", cliVersion: "0.1.0" },
    ...{ lastSeenAt: new Date().toISOString(), revokedAt: null },
    connected: true,
  };
  test("shows its connection, and leads to what it did", async () => {
    const { api } = fakeApi({
      devices: [device],
      activity: [
        {
          ...{ ...event(1), sessionId: uuid(1), agent: "codex" },
          ...{ agentSessionId: "thread-12345678", machine: device },
        },
      ],
    });
    const view = await show(api, <Devices />);
    await screen.findByText(/^Last seen/u);
    await press("Activity of workstation");
    expect(router.push).toHaveBeenLastCalledWith(`/activity/${uuid(900)}`);
    await view.rerender(wrap(api, <ActivityScreen deviceId={uuid(900)} />));
    await screen.findByText(/Codex 12345678/u);
    await press(/Codex 12345678/u);
    expect(router.push).toHaveBeenLastCalledWith(`/sessions/${uuid(1)}`);
  });
  test("revoking asks first", async () => {
    const { api, fake } = fakeApi({ devices: [device] });
    fake.revoke.mockResolvedValue({ status: "revoked" });
    await show(api, <Devices />);
    await screen.findByText("workstation");
    await press("Revoke workstation");
    expect(fake.revoke).not.toHaveBeenCalled();
    await press("Keep device");
    await press("Revoke workstation");
    fake.devices = [{ ...device, revokedAt: new Date().toISOString() }];
    await press("Revoke access");
    expect(sent(fake.revoke)).toEqual({ deviceId: uuid(900) });
    await screen.findByText(/^Access revoked/u);
    expect(screen.queryByRole("button", { name: /Revoke/u })).toBeNull();
  });
});

describe("connected agents", () => {
  const connection = {
    ...{ id: uuid(800), name: "Helper", clientKind: "codex", state: "active" },
    ...{ scopes: ["matka:connection:read", "matka:sessions:read"] },
    ...{ lastUsedAt: null, revokedAt: null, createdAt: "2027-01-02T10:00:00Z" },
    expiresAt: "2027-01-09T10:00:00Z",
  };
  test("says what each may do, and revoking asks first", async () => {
    const { api, fake } = fakeApi({ connections: [connection] });
    fake.disconnect.mockResolvedValue({ status: "revoked" });
    await show(api, <Connections />);
    await screen.findByText("Helper");
    await press("What it may do");
    await screen.findByText(/See assigned sessions/u);
    await press("Revoke Helper");
    expect(fake.disconnect).not.toHaveBeenCalled();
    fake.connections = [
      { ...connection, state: "revoked", revokedAt: "2027-01-03T10:00:00Z" },
    ];
    await press("Revoke access");
    expect(sent(fake.disconnect)).toEqual({ connectionId: uuid(800) });
    await screen.findByText("Revoked");
    expect(screen.queryByRole("button", { name: /Revoke/u })).toBeNull();
  });
  test("a failure is said, and nobody is called connected", async () => {
    const { api } = fakeApi({ failing: new Error("offline") });
    await show(api, <Connections />);
    await screen.findByRole("alert");
    expect(screen.queryByText("No agent is connected")).toBeNull();
  });
});

describe("dashboard", () => {
  const machine = { id: uuid(900), name: "workstation", revoked: false };
  const step = (n: number, agent: string) => ({
    ...{ ...event(900 + n), sessionId: uuid(n), agent, machine },
    agentSessionId: `thread-${String(n)}`,
    event: { type: "tool.started", category: "edit" },
  });
  test("counts real steps, and one agent can be chosen", async () => {
    const { api } = fakeApi({
      activity: [step(1, "codex"), step(2, "codex"), step(3, "claude_code")],
    });
    await show(api, <Dashboard />);
    await screen.findByText("Steps by agents");
    expect(screen.getByRole("button", { name: "Codex: 2" })).toBeTruthy();
    await press("Codex: 2");
    await screen.findByRole("button", { name: /Only Codex/u });
    expect(screen.queryByText(/invented/u)).toBeNull();
  });
  test("without anything to count it offers an example, and says so", async () => {
    const { api } = fakeApi();
    await show(api, <Dashboard />);
    await screen.findByText(/Nothing to count yet/u);
    expect(screen.queryByText("What they did")).toBeNull();
    await press("Show an example");
    await screen.findByText(/These numbers are invented/u);
    expect(screen.getAllByText("Example").length).toBeGreaterThan(3);
  });
});

describe("account", () => {
  const props = () => ({
    ...{ email: "alice@example.com", origin: "https://matka.example" },
    signOut: jest.fn(() => Promise.resolve()),
    erase: jest.fn(() => Promise.resolve()),
  });
  test("a failed sign-out is said, and clearing asks first", async () => {
    const { api } = fakeApi();
    const given = props();
    given.signOut.mockRejectedValue(new Error("offline"));
    await show(api, <Account {...given} />);
    await press("Sign out");
    await screen.findByText(/Signing out needs a connection/u);
    await press("Clear data…");
    expect(given.erase).not.toHaveBeenCalled();
    await press("Clear this phone");
    expect(given.erase).toHaveBeenCalledTimes(1);
  });
  test("shows how it is connected without anything secret", async () => {
    const { api } = fakeApi();
    await show(api, <Account {...props()} />);
    await screen.findByText("Live");
    screen.getByText("https://matka.example");
    screen.getByText(/does not alert you in the background yet/u);
    expect(JSON.stringify(screen.toJSON())).not.toMatch(/pk_test|token"/u);
  });
});
