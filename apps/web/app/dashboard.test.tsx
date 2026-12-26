// @vitest-environment jsdom
import {
  act,
  cleanup,
  configure,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type {
  AuditEntry,
  DecideInput,
  DecideOutput,
  InterventionRequest,
  InterventionView,
  SessionListInput,
  SessionSummary,
  Signal,
} from "@matka/protocol";
import {
  type Api,
  auditText,
  eventData,
  listen,
  type LiveState,
} from "@matka/client";
import { LiveProvider } from "./Live";
import { SessionView } from "./sessions/[id]/Session";
import { SessionsView } from "./sessions/Sessions";

// Component behavior only. The API and the stream are stubs.
// Readings after a signal are up to 3 seconds apart.
configure({ asyncUtilTimeout: 5_000 });
vi.setConfig({ testTimeout: 20_000 });
const id = (n: number) =>
  `6b0c4a52-7a5d-4b0e-9c62-${String(n).padStart(12, "0")}`;
const machine = { id: id(900), name: "workstation", revoked: false };
const now = new Date().toISOString();
const item = (
  n: number,
  request: InterventionRequest,
  changes: Partial<InterventionView> = {},
): InterventionView => ({
  ...{ id: id(n), sessionId: id(100 + n), agent: "claude_code" },
  ...{ agentSessionId: `agent-${String(n)}`.padStart(8), machine, request },
  ...{ state: "waiting", reason: null, decision: null, createdAt: now, now },
  expiresAt: new Date(Date.now() + 300_000).toISOString(),
  answeredAt: null,
  ...changes,
});
const shell: InterventionRequest = {
  kind: "permission",
  category: "shell",
  detail: "rm made.txt",
  allowed: ["approve", "deny"],
};
const ask: InterventionRequest = {
  kind: "question",
  questions: [
    { text: "Which color?", options: [{ label: "Red" }], multiple: false },
  ],
};
/** Nobody left a message, and nobody may. */
const noMessages = {
  consent: { query: () => Promise.resolve({ enabled: false }) },
  list: { query: () => Promise.resolve({ items: [], nextCursor: null }) },
};
const summary: SessionSummary = {
  ...{ id: id(500), agent: "codex", agentSessionId: "thread-12345678" },
  ...{ machine, status: "working", tracking: "active", stale: true },
  ...{ startedAt: now, lastEventAt: now, endedAt: null, endReason: null },
  ...{ waiting: 0, lastEvent: { type: "turn.completed" } },
};

let emit: (signal: Signal) => void;
let closeStream: () => void;
const fetched = vi.fn<typeof fetch>();
beforeEach(() => {
  window.history.replaceState(null, "", "/sessions");
  fetched.mockImplementation((_url, init) => {
    const encoder = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        emit = (signal) => {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(signal)}\n\n`),
          );
        };
        closeStream = () => {
          controller.close();
        };
        init?.signal?.addEventListener("abort", () => {
          try {
            controller.error(new Error("aborted"));
          } catch {
            // It was closed before.
          }
        });
        emit({ type: "ready" });
      },
    });
    return Promise.resolve(new Response(body, { status: 200 }));
  });
  vi.stubGlobal("fetch", fetched);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  fetched.mockReset();
});

function setup(items: InterventionView[] = [], sessions = [summary]) {
  const state = { items, sessions };
  const calls = {
    sessions: vi.fn<(input: SessionListInput) => Promise<unknown>>(() =>
      Promise.resolve({ items: state.sessions, nextCursor: null }),
    ),
    open: vi.fn(() =>
      Promise.resolve({ items: state.items, nextCursor: null }),
    ),
    get: vi.fn<(input: { id: string }) => Promise<InterventionView>>(),
    decide: vi.fn((input: DecideInput): Promise<DecideOutput> => {
      const found = state.items.find((one) => one.id === input.id);
      if (!found) throw new Error("unknown");
      state.items = state.items.filter((one) => one !== found);
      return Promise.resolve({
        status: "recorded",
        intervention: {
          ...found,
          state: "submitted",
          decision: input.decision,
        },
      });
    }),
  };
  const api = {
    devices: { list: { query: () => Promise.resolve([]) } },
    sessions: { list: { query: calls.sessions } },
    interventions: {
      list: { query: calls.open },
      get: { query: calls.get },
      decide: { mutate: calls.decide },
    },
  } as unknown as Api;
  const view = (account: string) => (
    <LiveProvider
      key={account}
      url="http://127.0.0.1:4000/v1/stream"
      getToken={() => Promise.resolve(`token-${account}`)}
    >
      <SessionsView api={api} />
    </LiveProvider>
  );
  return { state, calls, view, ...render(view("alice")) };
}
const press = (name: string | RegExp) => {
  fireEvent.click(screen.getByRole("button", { name }));
};

test("approving takes a second, deliberate click, and denying does not", async () => {
  const { calls } = setup([item(1, shell), item(2, shell)]);
  const cards = await screen.findAllByRole("article");
  const [first, second] = cards.map((card) => within(card));
  expect(first?.getByText("rm made.txt")).toBeDefined();
  if (!first || !second) throw new Error("cards are missing");
  fireEvent.click(first.getByRole("button", { name: "Approve…" }));
  // The safe choice has the focus, so Enter cannot approve by accident.
  expect(document.activeElement?.textContent).toBe("Go back");
  expect(calls.decide).not.toHaveBeenCalled();
  fireEvent.click(first.getByRole("button", { name: "Approve" }));
  // Oldest first, so the first card is the last of the list.
  await waitFor(() => {
    expect(calls.decide.mock.calls[0]?.[0]).toEqual({
      ...{ id: id(2), sessionId: id(102) },
      decision: { kind: "permission", action: "approve" },
    });
  });
  // It says what is known, and does not claim that anything ran.
  expect(
    await screen.findByText("Saved. Waiting for the machine to connect."),
  ).toBeDefined();
  expect(document.activeElement?.textContent).toContain("Saved.");
  fireEvent.click(second.getByRole("button", { name: "Deny" }));
  await waitFor(() => {
    expect(calls.decide.mock.calls[1]?.[0]).toMatchObject({ id: id(1) });
  });
});

test("only shows approval when the whole request is visible", async () => {
  setup([item(1, { kind: "permission", category: "mcp", allowed: ["deny"] })]);
  expect(await screen.findByRole("button", { name: "Deny" })).toBeDefined();
  expect(screen.queryByRole("button", { name: /Approve/ })).toBeNull();
  expect(screen.getByText(/can only be approved in/)).toBeDefined();
});

test("sends text unchanged, and follows what became of it", async () => {
  const { calls } = setup([item(1, ask)]);
  await screen.findByText("Which color?");
  press("Send answer");
  expect(calls.decide).not.toHaveBeenCalled();
  const area = screen.getByRole("textbox");
  expect(area.getAttribute("aria-invalid")).toBe("true");
  expect(document.activeElement).toBe(area);
  const text = '  blåé "x"\nline 2 ';
  fireEvent.change(area, { target: { value: text } });
  press("Send answer");
  await screen.findByText(/^Saved/);
  const [sent] = calls.decide.mock.calls[0] ?? [];
  expect(sent?.decision).toEqual({ kind: "question", answers: [text] });
  calls.get.mockResolvedValue(
    item(1, ask, { state: "uncertain", decision: sent?.decision ?? null }),
  );
  act(() => {
    emit({ type: "intervention", id: id(1), sessionId: id(101) });
  });
  expect(
    await screen.findByText(/It may or may not have reached/),
  ).toBeDefined();
});

test("a failed answer keeps the text and can be sent again", async () => {
  const { calls } = setup([item(1, ask)]);
  fireEvent.click(await screen.findByRole("radio", { name: "Red" }));
  calls.decide.mockRejectedValueOnce(new TypeError("offline"));
  press("Send answer");
  expect(await screen.findByText(/Cannot reach|try again/i)).toBeDefined();
  const area = screen.getByRole<HTMLTextAreaElement>("textbox");
  expect(area.value).toBe("Red");
  press("Send answer");
  await screen.findByText(/^Saved/);
  expect(calls.decide).toHaveBeenCalledTimes(2);
});

test("a time that ran out takes the controls away", async () => {
  setup([item(1, shell, { expiresAt: now })]);
  expect(await screen.findByText(/Nobody answered in time/)).toBeDefined();
  expect(screen.queryByRole("button", { name: "Deny" })).toBeNull();
});

test("a silent session is unknown, not working", async () => {
  setup();
  expect(
    await screen.findByText(/Unknown. Last known as working/),
  ).toBeDefined();
});

test("shows an empty state with the next step, and keeps filters in the address", async () => {
  const { calls } = setup([], []);
  expect(await screen.findByText("No sessions are shared yet")).toBeDefined();
  fireEvent.change(screen.getByLabelText("Status"), {
    target: { value: "idle" },
  });
  expect(await screen.findByText(/No session matches/)).toBeDefined();
  expect(window.location.search).toBe("?status=idle");
  expect(calls.sessions.mock.lastCall?.[0]).toMatchObject({ status: ["idle"] });
  press("Clear filters");
  expect(await screen.findByText("No sessions are shared yet")).toBeDefined();
  expect(window.location.search).toBe("");
});

test("reads again on a signal, on every new stream, and never overlaps", async () => {
  const { calls, state } = setup();
  await screen.findByText("Live");
  await waitFor(() => {
    expect(calls.open.mock.calls.length).toBeGreaterThan(0);
  });
  const answers: (() => void)[] = [];
  let running = 0;
  let most = 0;
  calls.open.mockImplementation(async () => {
    most = Math.max(most, ++running);
    // What the server knows when it is asked.
    const items = state.items;
    await new Promise<void>((resolve) => answers.push(resolve));
    running--;
    return { items, nextCursor: null };
  });
  const signal = () => {
    emit({ type: "intervention", id: id(1), sessionId: id(101) });
  };
  act(signal);
  await waitFor(() => {
    expect(answers).toHaveLength(1);
  });
  // Changes while the older request is on its way.
  state.items = [item(1, shell)];
  act(() => {
    signal();
    signal();
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 10));
    answers[0]?.();
  });
  await waitFor(() => {
    expect(answers).toHaveLength(2);
  });
  act(() => {
    answers[1]?.();
  });
  expect(await screen.findByText("rm made.txt")).toBeDefined();
  expect(most).toBe(1);
  const streams = fetched.mock.calls.length;
  act(() => {
    closeStream();
  });
  await waitFor(() => {
    expect(fetched.mock.calls.length).toBe(streams + 1);
  });
  await waitFor(() => {
    expect(answers).toHaveLength(3);
  });
});

test("another account sees no draft, no list and no stream of the last one", async () => {
  const { rerender, view, unmount } = setup([item(1, ask)]);
  await screen.findByText("Which color?");
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "private" },
  });
  const old = fetched.mock.calls[0]?.[1]?.signal;
  rerender(view("bob"));
  expect(old?.aborted).toBe(true);
  expect(screen.queryByText("Which color?")).toBeNull();
  await screen.findByText("Which color?");
  expect(screen.getByRole<HTMLTextAreaElement>("textbox").value).toBe("");
  const [url, init] = fetched.mock.lastCall ?? [];
  expect(init?.headers).toEqual({ Authorization: "Bearer token-bob" });
  expect(url).not.toContain("token");
  unmount();
  expect(init?.signal?.aborted).toBe(true);
});

test("the stream stops when access ends, and backs off when offline", async () => {
  vi.useFakeTimers();
  try {
    const states: LiveState[] = [];
    const run = (answers: (Response | Error)[]) => {
      states.length = 0;
      const abort = new AbortController();
      const request = vi.fn<typeof fetch>(() => {
        const next = answers.shift();
        if (!next) abort.abort();
        return next instanceof Response
          ? Promise.resolve(next)
          : Promise.reject(next ?? new Error("done"));
      });
      const done = listen({
        ...{ url: "http://x/", signal: abort.signal, request },
        getToken: () => Promise.resolve("t"),
        onSignal: () => undefined,
        onState: (state) => states.push(state),
        random: () => 1,
      });
      return { done, request };
    };
    const refused = run([1, 2, 3].map(() => new Response("", { status: 401 })));
    await vi.runAllTimersAsync();
    await refused.done;
    expect(refused.request).toHaveBeenCalledTimes(2);
    expect(states.at(-1)).toBe("ended");
    const started = Date.now();
    const offline = run([1, 2, 3, 4, 5, 6].map(() => new Error("offline")));
    await vi.runAllTimersAsync();
    await offline.done;
    expect(Date.now() - started).toBe(1000 * (1 + 2 + 4 + 8 + 16 + 30));
  } finally {
    vi.useRealTimers();
  }
});

test("event data survives any split of the bytes", async () => {
  const bytes = new TextEncoder().encode(
    ": hi\r\n\r\ndata: é🟦\n\ndata: b\n\n",
  );
  for (let cut = 0; cut <= bytes.length; cut++) {
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes.slice(0, cut));
        controller.enqueue(bytes.slice(cut));
        controller.close();
      },
    });
    const found = [];
    for await (const data of eventData(body)) found.push(data);
    expect(found).toEqual(["é🟦", "b"]);
  }
});

test("what could not be read is read again without a new signal", async () => {
  const { calls } = setup([item(1, shell)]);
  const view = item(1, shell);
  await screen.findByText("rm made.txt");
  const lost = () => Promise.reject(new TypeError("Failed to fetch"));
  calls.sessions.mockImplementationOnce(lost);
  calls.get.mockImplementationOnce(lost).mockResolvedValue({
    ...{ ...view, state: "handed_off" },
    decision: { kind: "permission", action: "deny" },
  });
  act(() => {
    emit({ type: "session", sessionId: id(500) });
  });
  await screen.findByText(/Cannot reach the Matka server/u);
  fireEvent.click(screen.getByRole("button", { name: "Deny" }));
  await screen.findByText(/^Passed to Claude Code/u);
  await waitFor(() => {
    expect(screen.queryByText(/Cannot reach the Matka/u)).toBeNull();
  });
  expect(calls.get).toHaveBeenCalledTimes(2);
});

test("a burst of signals causes few readings, and the last state is shown", async () => {
  const { calls, state } = setup([item(1, shell)]);
  await screen.findByText("rm made.txt");
  const before = [calls.open, calls.sessions].map(
    ({ mock }) => mock.calls.length,
  );
  for (let n = 0; n < 60; n++) {
    if (n === 59) state.items = [item(2, { ...shell, detail: "rm last.txt" })];
    act(() => {
      emit({ type: "intervention", sessionId: id(101), id: id(1) });
    });
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  await screen.findByText("rm last.txt");
  const after = [calls.open, calls.sessions].map(
    ({ mock }) => mock.calls.length,
  );
  // Each signal caused a reading of each part before, which was 120.
  expect((after[0] ?? 0) - (before[0] ?? 0)).toBeLessThanOrEqual(3);
  expect((after[1] ?? 0) - (before[1] ?? 0)).toBeLessThanOrEqual(2);
});

test("offers that nobody used are not listed as questions", async () => {
  const reply: InterventionRequest = { kind: "reply" };
  const items = [
    item(1, reply, { state: "cancelled", reason: "answered_locally" }),
    item(2, reply, {
      state: "handed_off",
      decision: { kind: "reply", text: "go on" },
    }),
  ];
  const query = <T,>(value: T) => ({ query: () => Promise.resolve(value) });
  const api = {
    sessions: {
      get: query(summary),
      events: query({ items: [], nextCursor: null }),
    },
    interventions: { list: query({ items, nextCursor: null }) },
    messages: noMessages,
  } as unknown as Api;
  render(
    <LiveProvider
      url="http://127.0.0.1:4000/v1/stream"
      getToken={() => Promise.resolve("token")}
    >
      <SessionView api={api} id={summary.id} />
    </LiveProvider>,
  );
  const past = await screen.findByRole("region", { name: "Earlier questions" });
  expect(within(past).getAllByRole("listitem")).toHaveLength(1);
  const entry = { kind: "reply", action: "requested" } as AuditEntry;
  expect(auditText(entry)).not.toContain("Asked");
  expect(auditText({ ...entry, kind: "permission" })).toBe("Asked");
});

test("an outage is said once on a session's page, and what was read stays", async () => {
  const lost = () => Promise.reject(new TypeError("Failed to fetch"));
  const page = { items: [], nextCursor: null };
  const get = vi.fn(() => Promise.resolve(summary));
  const list = vi.fn(() => Promise.resolve(page));
  const events = vi.fn(() =>
    Promise.resolve({
      items: [{ id: "1", seq: "1", occurredAt: now, event: summary.lastEvent }],
      nextCursor: null,
    }),
  );
  const api = {
    sessions: { get: { query: get }, events: { query: events } },
    interventions: { list: { query: list } },
    messages: noMessages,
  } as unknown as Api;
  render(
    <LiveProvider
      url="http://127.0.0.1:4000/v1/stream"
      getToken={() => Promise.resolve("token")}
    >
      <SessionView api={api} id={summary.id} />
    </LiveProvider>,
  );
  const row = () => screen.getByText("Finished its turn").closest("li");
  await screen.findByText("Finished its turn");
  const entry = row();
  // Rows keep their real height, so the page does not jump.
  expect(entry?.className).not.toContain("content-visibility");
  for (const call of [get, list, events]) call.mockImplementation(lost);
  act(() => {
    emit({ type: "ready" });
  });
  await screen.findByText(/Cannot reach the Matka server/u);
  await waitFor(() => {
    expect(events.mock.calls.length).toBeGreaterThan(1);
  });
  expect(screen.getAllByText(/Cannot reach the Matka server/u)).toHaveLength(1);
  expect(row()).toBe(entry);
});
