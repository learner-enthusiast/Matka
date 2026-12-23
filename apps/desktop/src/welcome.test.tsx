// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import Welcome from "@matka/welcome";
import { colors } from "@matka/design-tokens";
import config from "../src-tauri/tauri.conf.json";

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

test("window and webview request a dark canvas before mount", () => {
  expect(config.app.windows[0]).toMatchObject({
    theme: "Dark",
    backgroundColor: colors.background,
  });
});
