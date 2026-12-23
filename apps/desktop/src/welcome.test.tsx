// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import Welcome from "./Welcome";
test("explains pairing without claiming a connection", () => {
  render(<Welcome />);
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
