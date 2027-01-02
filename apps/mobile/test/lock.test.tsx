import { AppState, Text } from "react-native";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react-native";
import * as Local from "expo-local-authentication";
import * as SecureStore from "expo-secure-store";
import { justSignedIn, Lock, LockSetting } from "../src/ui/Lock";

const level = jest.mocked(Local.getEnrolledLevelAsync);
const prompt = jest.mocked(Local.authenticateAsync);
const stored = (SecureStore as unknown as { stored: Map<string, string> })
  .stored;
const no = { success: false, error: "user_cancel" } as const;
let appState: (state: string) => Promise<void>;
let now: number;
beforeEach(() => {
  stored.clear();
  justSignedIn(false);
  level.mockReset().mockResolvedValue(Local.SecurityLevel.BIOMETRIC_STRONG);
  prompt.mockReset().mockResolvedValue({ success: true });
  now = 1_000_000;
  jest.spyOn(Date, "now").mockImplementation(() => now);
  jest.spyOn(AppState, "addEventListener").mockImplementation(((
    _type: string,
    listener: (state: string) => void,
  ) => {
    appState = (state) =>
      act(async () => {
        listener(state);
        await Promise.resolve();
      });
    return { remove: () => undefined };
  }) as never);
});
afterEach(async () => {
  await cleanup();
  jest.restoreAllMocks();
});
const open = () =>
  render(
    <Lock>
      <Text>secret</Text>
    </Lock>,
  );

test("nothing is drawn until the phone knows its owner", async () => {
  prompt.mockResolvedValueOnce(no);
  await open();
  await screen.findByText("Matka is locked");
  expect(
    screen.queryByText("secret", { includeHiddenElements: true }),
  ).toBeNull();
  await fireEvent.press(await screen.findByRole("button", { name: "Unlock" }));
  await screen.findByText("secret");
  expect(screen.queryByText("Matka is locked")).toBeNull();
});
test("a prompt that breaks does not open it", async () => {
  prompt.mockRejectedValue(new Error("broken"));
  level.mockRejectedValue(new Error("broken"));
  await open();
  await screen.findByRole("button", { name: "Unlock" });
  expect(screen.queryByText("secret")).toBeNull();
});
test("asks again after a minute away, not after a moment", async () => {
  await open();
  await screen.findByText("secret");
  await appState("background");
  now += 5_000;
  await appState("active");
  expect(prompt).toHaveBeenCalledTimes(1);
  prompt.mockResolvedValue(no);
  await appState("background");
  now += 61_000;
  await appState("active");
  await screen.findByText("Matka is locked");
  expect(prompt).toHaveBeenCalledTimes(2);
});
test("does not ask right after signing in, or without a screen lock", async () => {
  justSignedIn(true);
  const view = await open();
  await screen.findByText("secret");
  expect(prompt).not.toHaveBeenCalled();
  await view.unmount();
  level.mockResolvedValue(Local.SecurityLevel.NONE);
  await open();
  await screen.findByText("secret");
  expect(prompt).not.toHaveBeenCalled();
});
test("only the owner turns it off, and then it does not ask", async () => {
  prompt.mockResolvedValueOnce(no);
  const view = await render(<LockSetting />);
  const off = { name: "Turn off fingerprint unlock" };
  await fireEvent.press(await screen.findByRole("button", off));
  await screen.findByText(/Nothing was changed/u);
  expect(stored.get("matka.lock")).toBeUndefined();
  await fireEvent.press(screen.getByRole("button", off));
  await screen.findByRole("button", { name: "Turn on fingerprint unlock" });
  await view.unmount();
  prompt.mockClear();
  await open();
  await screen.findByText("secret");
  expect(prompt).not.toHaveBeenCalled();
});
