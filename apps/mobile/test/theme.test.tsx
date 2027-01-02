import { render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { Appearance } from "react-native";
import { nativeColors as colors } from "@matka/design-tokens";
import { SignInScreen } from "../src/screens/SignIn";
import config from "../app.json";

jest.mock("@clerk/expo", () => ({
  useSignIn: () => ({ signIn: { supportedFirstFactors: [] } }),
}));

test("dark launch configuration stays fixed under light system appearance", async () => {
  const preference = jest
    .spyOn(Appearance, "getColorScheme")
    .mockReturnValue("light");
  try {
    await render(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 390, height: 844 },
          insets: { top: 0, left: 0, right: 0, bottom: 0 },
        }}
      >
        <SignInScreen />
      </SafeAreaProvider>,
    );
    expect(config.expo.userInterfaceStyle).toBe("dark");
    expect(config.expo.backgroundColor).toBe(colors.background);
    expect(config.expo.plugins).toContainEqual([
      "expo-splash-screen",
      expect.objectContaining({ backgroundColor: colors.background }),
    ]);
    expect(screen.queryByRole("switch")).toBeNull();
    expect(screen.getByTestId("sign-in-panel")).toHaveStyle({
      backgroundColor: colors.card.toLowerCase(),
      padding: 24,
      maxWidth: 400,
      borderRadius: 16,
    });
    expect(screen.getByRole("header")).toHaveStyle({ fontSize: 20 });
  } finally {
    preference.mockRestore();
  }
});
test("the app asks for no permission beyond the network and is not backed up", () => {
  expect(config.expo.android.allowBackup).toBe(false);
  expect(config.expo).not.toHaveProperty("android.permissions");
  expect(config.expo.scheme).toBe("matka");
});
