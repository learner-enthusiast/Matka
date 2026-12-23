import { render, screen } from "@testing-library/react-native";
import { Welcome } from "./App";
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
