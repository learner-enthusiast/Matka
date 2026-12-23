import { render, screen } from "@testing-library/react-native";
import { Welcome } from "./App";
import { Appearance } from "react-native";
import { colors } from "@matka/design-tokens";
import config from "./app.json";

test("explains pairing without claiming a connection", () => {
  render(<Welcome />);
  expect(
    screen.getByRole("header", { name: "Welcome to Matka" }),
  ).toBeDefined();
  expect(
    screen.getByText(
      /After pairing your computer, your tracked sessions will appear here/,
    ),
  ).toBeDefined();
  expect(screen.queryByText(/connected|online|offline/i)).toBeNull();
});

test("dark launch configuration stays fixed under light system appearance", () => {
  const preference = jest
    .spyOn(Appearance, "getColorScheme")
    .mockReturnValue("light");
  try {
    render(<Welcome />);
    expect(config.expo.userInterfaceStyle).toBe("dark");
    expect(config.expo.backgroundColor).toBe(colors.background);
    expect(config.expo.plugins).toContainEqual([
      "expo-splash-screen",
      { backgroundColor: colors.background },
    ]);
    expect(screen.queryByRole("switch")).toBeNull();
    expect(screen.getByTestId("welcome-panel")).toHaveStyle({
      backgroundColor: colors.card.toLowerCase(),
      padding: 24,
      maxWidth: 400,
      borderRadius: 12,
    });
    expect(screen.getByRole("header")).toHaveStyle({ fontSize: 20 });
  } finally {
    preference.mockRestore();
  }
});
