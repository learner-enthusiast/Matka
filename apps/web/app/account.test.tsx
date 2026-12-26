// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, expect, test, vi } from "vitest";
import type { ListedDevice } from "@matka/protocol";
import { safeReturnTo } from "../lib/return-to";
import type { Api } from "@matka/client";
import { fakeLive } from "@matka/client/testing";
import { Activation } from "./device/activate/ActivateDevice";
import { DeviceList, Devices } from "./devices/Devices";
import { LiveProvider } from "./Live";

// Component behavior only. The API and identity are stubs, so none of this
// shows that a real Clerk sign-in works.
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
function renderLive(children: ReactNode) {
  const live = fakeLive();
  vi.stubGlobal("fetch", live.fetch);
  vi.stubGlobal("WebSocket", live.Socket);
  return render(
    <LiveProvider url="http://x.test" getToken={() => Promise.resolve("t")}>
      {children}
    </LiveProvider>,
  );
}

const session = vi.hoisted(() => ({ userId: undefined as string | undefined }));
vi.mock("@clerk/nextjs", () => ({
  useAuth: () => ({
    userId: session.userId,
    getToken: () => Promise.resolve(session.userId ? "token" : null),
  }),
}));

test("requests wait until Clerk has activated the session", async () => {
  const fetched = vi.fn().mockRejectedValue(new TypeError("offline"));
  vi.stubGlobal("fetch", fetched);
  try {
    const view = render(<Devices />);
    expect(screen.getByRole("status").textContent).toBe("Loading…");
    expect(fetched).not.toHaveBeenCalled();
    session.userId = "user_alice";
    view.rerender(<Devices />);
    await screen.findByRole("alert");
    expect(fetched.mock.calls[0]?.[1]).toMatchObject({
      headers: { Authorization: "Bearer token" },
    });
  } finally {
    vi.unstubAllGlobals();
  }
});

const request = {
  requestId: "6b0c4a52-7a5d-4b0e-9c62-0e8a6f0f5b11",
  machineName: "workstation",
  os: "Darwin",
  cliVersion: "0.1.0",
  machineIdSuffix: "abc123",
  expiresAt: "2030-01-01T00:00:00.000Z",
};
const device: ListedDevice = {
  id: request.requestId,
  machineId: request.requestId,
  name: "workstation",
  os: "Linux",
  cliVersion: "0.1.0",
  lastSeenAt: "2026-01-02T03:04:00.000Z",
  createdAt: "2026-01-01T00:00:00.000Z",
  revokedAt: null,
  connected: true,
};

function stub() {
  const calls = {
    lookup: vi.fn<Api["deviceAuth"]["lookup"]["mutate"]>(),
    approve: vi.fn<Api["deviceAuth"]["approve"]["mutate"]>(),
    deny: vi.fn<Api["deviceAuth"]["deny"]["mutate"]>(),
    list: vi.fn<Api["devices"]["list"]["query"]>(),
    revoke: vi.fn<Api["devices"]["revoke"]["mutate"]>(),
  };
  const api = {
    deviceAuth: {
      lookup: { mutate: calls.lookup },
      approve: { mutate: calls.approve },
      deny: { mutate: calls.deny },
    },
    devices: {
      list: { query: calls.list },
      revoke: { mutate: calls.revoke },
    },
  } as Partial<Api> as Api;
  return { api, calls };
}
const press = (name: string) => {
  fireEvent.click(screen.getByRole("button", { name }));
};
const enter = (value: string) => {
  fireEvent.change(screen.getByRole("textbox"), { target: { value } });
  press("Continue");
};

test("sign-in returns only to known internal pages", () => {
  for (const good of [
    "/device/activate",
    "/devices",
    "/activity",
    "/agents",
    `/sessions/${request.requestId}`,
  ])
    expect(safeReturnTo(good)).toBe(good);
  for (const bad of [
    undefined,
    ["/devices", "/device/activate"],
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "/devices/../../evil",
    "javascript:alert(1)",
    "/sessions/../../evil",
    `/sessions/${request.requestId}?x=1`,
  ])
    expect(safeReturnTo(bad)).toBe("/sessions");
});

test("approval needs a review and a deliberate click", async () => {
  const { api, calls } = stub();
  calls.lookup.mockResolvedValue({ status: "pending", request });
  calls.approve.mockResolvedValue({
    status: "approved",
    machineName: "workstation",
  });
  render(<Activation api={api} />);
  enter("bcdf ghjk");
  expect(await screen.findByText("macOS")).toBeDefined();
  expect(screen.getByText("…abc123")).toBeDefined();
  expect(screen.getByText(/does not turn on remote approvals/)).toBeDefined();
  expect(calls.approve).not.toHaveBeenCalled();
  press("Approve");
  expect(await screen.findByText(/Return to your terminal/)).toBeDefined();
  expect(calls.approve.mock.calls[0]?.[0]).toEqual({
    requestId: request.requestId,
    userCode: "BCDFGHJK",
  });
  expect(calls.deny).not.toHaveBeenCalled();
});

test("denial is confirmed and a lost race is explained", async () => {
  const { api, calls } = stub();
  calls.lookup.mockResolvedValue({ status: "pending", request });
  calls.deny
    .mockResolvedValueOnce({ status: "already_decided" })
    .mockResolvedValueOnce({ status: "denied", machineName: "workstation" });
  render(<Activation api={api} />);
  enter("BCDF-GHJK");
  await screen.findByRole("button", { name: "Deny" });
  press("Deny");
  expect(await screen.findByText(/already been used/)).toBeDefined();
  enter("BCDF-GHJK");
  await screen.findByRole("button", { name: "Deny" });
  press("Deny");
  expect(await screen.findByText(/was not given access/)).toBeDefined();
});

test("invalid, expired and offline lookups give a next step", async () => {
  const { api, calls } = stub();
  render(<Activation api={api} />);
  const says = (text: RegExp) =>
    waitFor(() => {
      expect(screen.getByRole("alert").textContent).toMatch(text);
    });
  enter("nope");
  await says(/8-character code/);
  expect(calls.lookup).not.toHaveBeenCalled();
  calls.lookup.mockResolvedValueOnce({ status: "invalid" });
  enter("BCDF-GHJK");
  await says(/No pairing request matches/);
  calls.lookup.mockResolvedValueOnce({ status: "expired" });
  press("Continue");
  await says(/expired/);
  calls.lookup.mockRejectedValueOnce(new TypeError("offline"));
  press("Continue");
  await says(/Cannot reach/);
});

test("devices show their connection and activity", async () => {
  const { api, calls } = stub();
  calls.list
    .mockResolvedValueOnce([device])
    .mockResolvedValueOnce([
      { ...device, revokedAt: "2026-01-03T00:00:00.000Z" },
    ]);
  calls.revoke.mockResolvedValue({ status: "revoked" });
  renderLive(<DeviceList api={api} />);
  expect(await screen.findByText(/Last seen/)).toBeDefined();
  // It is the machine's connection. Nothing is said about its agents.
  expect(screen.getByText(/Connected · Last seen/)).toBeDefined();

  press("Revoke workstation");
  expect(calls.revoke).not.toHaveBeenCalled();
  press("Keep device");
  press("Revoke workstation");
  press("Revoke access");
  expect(await screen.findByText(/^Revoked/)).toBeDefined();
  expect(calls.revoke).toHaveBeenCalledOnce();
  expect(screen.queryByRole("button")).toBeNull();
});

test("devices cover empty and failed states", async () => {
  const { api, calls } = stub();
  calls.list
    .mockRejectedValueOnce(new TypeError("offline"))
    .mockResolvedValueOnce([]);
  renderLive(<DeviceList api={api} />);
  await screen.findByText(/Cannot reach/);
  expect(screen.getByRole("alert").textContent).toMatch(/Cannot reach/);
  press("Try again");
  expect(await screen.findByText(/No machines are paired/)).toBeDefined();
  expect(screen.getByRole("alert").textContent.trim()).toBe("");
});
