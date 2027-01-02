// @vitest-environment jsdom
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { expect, test, afterEach, vi } from "vitest";
import Home from "./page";

// Nobody wants motion here, so GSAP changes nothing. It asks when it is loaded.
vi.hoisted(() => {
  window.matchMedia = (media) => ({
    ...{ media, matches: false, onchange: null },
    ...{ addListener: vi.fn(), removeListener: vi.fn() },
    ...{ addEventListener: vi.fn(), removeEventListener: vi.fn() },
    dispatchEvent: () => false,
  });
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("explains Matka and offers to log in, without claiming a connection", () => {
  render(<Home />);
  expect(screen.getByRole("main").classList.contains("bg-background")).toBe(
    true,
  );
  expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  const target = (name: string) =>
    screen.getByRole("link", { name }).getAttribute("href");
  expect(target("Log in")).toBe("/sign-in");
  expect(target("Sign up")).toBe("/sign-up");
  expect(target("Sessions")).toBe("/sessions");
  expect(screen.queryByText(/connected$|online|offline/i)).toBeNull();
});

test("shows how an answer gets back to the agent", () => {
  render(<Home />);
  fireEvent.click(screen.getByRole("button", { name: "Approve" }));
  expect(screen.getByText("Approved from the browser")).toBeDefined();
  fireEvent.click(screen.getByRole("button", { name: "Ask again" }));
  fireEvent.click(screen.getByRole("button", { name: "Decline" }));
  expect(screen.getByText("Declined from the browser")).toBeDefined();
});

test("only contacts the server on request and reports an outage", async () => {
  const request = vi.fn().mockRejectedValue(new TypeError("offline"));
  vi.stubGlobal("fetch", request);
  render(<Home />);
  expect(request).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Check server" }));
  expect(await screen.findByText(/may be offline/)).toBeDefined();
  expect(request).toHaveBeenCalledOnce();
});
