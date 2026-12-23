// @vitest-environment jsdom
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { expect, test, afterEach, vi } from "vitest";
import Welcome from "./page";
test("explains pairing without claiming a connection", () => {
  render(<Welcome />);
  expect(screen.getByRole("main").classList.contains("bg-background")).toBe(
    true,
  );
  expect(screen.queryByRole("switch")).toBeNull();
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
    "Welcome to Matka",
  );
  expect(
    screen.getByText(
      /After pairing your computer, your tracked sessions will appear here/,
    ),
  ).toBeDefined();
  expect(screen.queryByText(/connected|online|offline/i)).toBeNull();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
test("only contacts the server on request and reports an outage", async () => {
  const request = vi.fn().mockRejectedValue(new TypeError("offline"));
  vi.stubGlobal("fetch", request);
  render(<Welcome />);
  expect(screen.getByRole("button").classList.contains("bg-primary")).toBe(
    true,
  );
  expect(request).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Check server" }));
  expect(await screen.findByText(/may be offline/)).toBeDefined();
  expect(request).toHaveBeenCalledOnce();
});
