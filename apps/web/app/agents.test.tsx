// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  mcpScopes,
  readScopes,
  type ConnectionView,
  type CreateConnectionInput,
  type MessageView,
  type UpdateConnectionInput,
} from "@matka/protocol";
import type { Api } from "@matka/client";
import { createClient } from "@matka/trpc/client";
import { AgentsView } from "./agents/Agents";
import { LiveProvider } from "./Live";
import { Messages } from "./sessions/[id]/Messages";

// Component behavior only. The API is a stub.
const id = (n: number) =>
  `6b0c4a52-7a5d-4b0e-9c62-${String(n).padStart(12, "0")}`;
const at = "2026-01-02T03:04:00.000Z";
const connection = (changes: Partial<ConnectionView> = {}): ConnectionView => ({
  ...{ id: id(1), name: "Helper", clientKind: "codex", state: "active" },
  ...{ oauthClientId: "client123", scopes: [...readScopes] },
  access: { allDevices: false, devices: [], sessionIds: [] },
  ...{ createdAt: at, expiresAt: at, lastUsedAt: null, revokedAt: null },
  ...changes,
});
/** The error that the real client makes of a server's refusal. */
const refused = (code: string, message: string) =>
  createClient("http://x.test", undefined, {
    fetch: () =>
      Promise.resolve(
        Response.json(
          { error: { code: -32000, message, data: { code } } },
          { status: 500 },
        ),
      ),
  }).health.query();
const query = <T,>(value: T) => ({
  query: vi.fn(() => Promise.resolve(value)),
});

function setup(
  items: ConnectionView[] = [],
  resource: string | null = "https://mcp.test/mcp",
) {
  const state = { items };
  const calls = {
    list: vi.fn(() => Promise.resolve({ resource, items: state.items })),
    create: vi.fn((input: CreateConnectionInput) => {
      const made = connection({ ...input, id: id(2) });
      state.items = [made, ...state.items];
      return Promise.resolve(made);
    }),
    update: vi.fn<(input: UpdateConnectionInput) => Promise<unknown>>(() =>
      Promise.resolve(connection()),
    ),
    revoke: vi.fn<(input: { connectionId: string }) => Promise<unknown>>(() => {
      state.items = state.items.map((one) => ({
        ...{ ...one, state: "revoked", revokedAt: at },
      }));
      return Promise.resolve({ status: "revoked", provider: "removed" });
    }),
  };
  const device = { id: id(10), name: "workstation", revokedAt: null };
  const session = {
    ...{ id: id(20), agent: "codex", agentSessionId: "thread-12345678" },
    machine: { id: id(10), name: "workstation", revoked: false },
  };
  const api = {
    connections: {
      list: { query: calls.list },
      create: { mutate: calls.create },
      update: { mutate: calls.update },
      revoke: { mutate: calls.revoke },
      audit: query({ items: [], nextCursor: null }),
    },
    devices: { list: query([device]) },
    sessions: { list: query({ items: [session], nextCursor: null }) },
  } as unknown as Api;
  render(<AgentsView api={api} />);
  return { calls, state };
}
const press = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole("button", { name }));
const box = (name: string | RegExp) =>
  screen.getByRole<HTMLInputElement>("checkbox", { name });
afterEach(cleanup);

test("a new connection may only look, and at nothing, until someone chooses", async () => {
  const { calls } = setup();
  fireEvent.click(
    await screen.findByRole("button", { name: "Connect an agent" }),
  );
  press("Create connection");
  await screen.findByText(/Enter a name/u);
  expect(calls.create).not.toHaveBeenCalled();
  const name = screen.getByRole("textbox", { name: "Name" });
  expect(document.activeElement).toBe(name);
  fireEvent.change(name, { target: { value: "Laptop" } });
  for (const [scope, words] of Object.entries(mcpScopes))
    if (scope !== "matka:connection:read")
      expect([scope, box(words).checked]).toEqual([
        scope,
        (readScopes as readonly string[]).includes(scope),
      ]);
  press("Create connection");
  await screen.findByText("Laptop");
  expect(calls.create.mock.calls[0]?.[0]).toEqual({
    ...{ name: "Laptop", clientKind: "claude_code", expiresInDays: 90 },
    scopes: [...readScopes],
    access: { allDevices: false, devices: [], sessionIds: [] },
  });
  // What to do next is open already, and names exactly the chosen scopes.
  const step = await screen.findByText(/^claude mcp add-json/u);
  expect(step.closest("details")?.open).toBe(true);
  expect(step.textContent).toContain(`"scopes":"${readScopes.join(" ")}"`);
  expect(step.textContent).not.toContain("approve");
  await waitFor(() => {
    expect(document.activeElement?.textContent).toBe("Laptop");
  });
});

test("later sessions are a choice of their own, and approving comes with a warning", async () => {
  const { calls } = setup([connection()]);
  fireEvent.click(
    await screen.findByRole("button", { name: "Change access of Helper" }),
  );
  expect(screen.queryByText(/without asking you/u)).toBeNull();
  fireEvent.click(box(mcpScopes["matka:inputs:approve"]));
  await screen.findByText(/without asking you/u);
  expect(screen.queryByRole("checkbox", { name: /share later/u })).toBeNull();
  fireEvent.click(box(/shared so far on workstation/u));
  expect(box(/share later on workstation/u).checked).toBe(false);
  fireEvent.click(box(/Codex 12345678/u));
  press("Save access");
  await screen.findByText(/connect it again/u);
  expect(calls.update.mock.calls[0]?.[0]).toEqual({
    connectionId: id(1),
    scopes: [...readScopes, "matka:inputs:approve"],
    access: {
      allDevices: false,
      devices: [{ deviceId: id(10), futureRuns: false }],
      sessionIds: [id(20)],
    },
  });
});

test("revoking needs a second step and starts on the safe button", async () => {
  const { calls } = setup([connection()]);
  fireEvent.click(await screen.findByRole("button", { name: "Revoke Helper" }));
  expect(document.activeElement?.textContent).toBe("Keep connection");
  expect(calls.revoke).not.toHaveBeenCalled();
  press("Revoke access");
  await screen.findByText("1 earlier connection");
  expect(calls.revoke).toHaveBeenCalledOnce();
  expect(screen.queryByRole("button", { name: "Revoke Helper" })).toBeNull();
});

test("a stale page shows why a change failed and what is true now", async () => {
  const { calls, state } = setup([connection()]);
  fireEvent.click(
    await screen.findByRole("button", { name: "Change access of Helper" }),
  );
  calls.update.mockImplementationOnce(() =>
    refused("SERVICE_UNAVAILABLE", "The sign-in provider did not accept this"),
  );
  press("Save access");
  await screen.findByText("The sign-in provider did not accept this.");
  // Revoked in another tab.
  state.items = [connection({ state: "revoked", revokedAt: at })];
  calls.update.mockImplementationOnce(() => refused("NOT_FOUND", "Not found"));
  press("Save access");
  await screen.findByText("1 earlier connection");
});

test("a server without MCP says so and offers nothing", async () => {
  setup([], null);
  await screen.findByText(/does not offer MCP/u);
  expect(screen.queryByRole("button")).toBeNull();
});

test("a failure to load can be tried again", async () => {
  const { calls } = setup([connection()]);
  await screen.findByText("Helper");
  calls.list.mockRejectedValueOnce(new TypeError("offline"));
  document.dispatchEvent(new Event("visibilitychange"));
  await screen.findByText(/Cannot reach the Matka server/u);
  // What was read before stays.
  screen.getByText("Helper");
  press("Try again");
  await waitFor(() => {
    expect(screen.queryByText(/Cannot reach/u)).toBeNull();
  });
});

const message: MessageView = {
  ...{ id: id(30), sessionId: id(20), status: "queued" },
  from: { connectionId: id(1), name: "Helper" },
  ...{ text: "<b>Run</b>\nthe tests", createdAt: at, expiresAt: at },
  retrievedAt: null,
};
beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => new Promise(() => undefined)),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
});
test("a session takes messages only after its owner allowed them", async () => {
  let enabled = false;
  const setConsent = vi.fn((input: { enabled: boolean }) => {
    enabled = input.enabled;
    return Promise.resolve(input);
  });
  const api = {
    messages: {
      consent: { query: () => Promise.resolve({ enabled }) },
      list: query({ items: [message], nextCursor: null }),
      setConsent: { mutate: setConsent },
    },
  } as unknown as Api;
  render(
    <LiveProvider url="http://x.test" getToken={() => Promise.resolve("t")}>
      <Messages api={api} id={id(20)} open quiet={false} />
    </LiveProvider>,
  );
  const region = await screen.findByRole("region", {
    name: "Messages from connected agents",
  });
  await within(region).findByText(/^Not allowed/u);
  // As text, exactly as it was written.
  expect(within(region).getByText(/<b>Run<\/b>/u).textContent).toBe(
    message.text,
  );
  within(region).getByText(/Nobody has read it/u);
  press("Allow messages");
  await within(region).findByText(/^Allowed for this session/u);
  press("Stop messages");
  await within(region).findByText(/^Not allowed/u);
  expect(setConsent).toHaveBeenCalledTimes(2);
});
