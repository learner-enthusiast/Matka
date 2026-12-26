import { fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { SignInScreen } from "../src/screens/SignIn";

const ok = { error: null };
const signIn = {
  status: "needs_first_factor",
  supportedFirstFactors: [] as { strategy: string }[],
  supportedSecondFactors: [] as { strategy: string }[],
  create: jest.fn(),
  password: jest.fn(),
  finalize: jest.fn(),
  reset: jest.fn(),
  emailCode: { sendCode: jest.fn(), verifyCode: jest.fn() },
  mfa: {
    ...{ sendEmailCode: jest.fn(), verifyEmailCode: jest.fn() },
    ...{ sendPhoneCode: jest.fn(), verifyPhoneCode: jest.fn() },
    verifyTOTP: jest.fn(),
  },
};
const mockSignIn = signIn;
jest.mock("@clerk/expo", () => ({
  useSignIn: () => ({ signIn: mockSignIn }),
}));

const strategies = (...names: string[]) =>
  names.map((strategy) => ({ strategy }));
const press = (name: string) =>
  fireEvent.press(screen.getByRole("button", { name }));
const fill = (label: string, text: string) =>
  fireEvent.changeText(screen.getByLabelText(label), text);
beforeEach(async () => {
  for (const mock of [
    ...[signIn.create, signIn.password, signIn.finalize, signIn.reset],
    ...Object.values(signIn.emailCode),
    ...Object.values(signIn.mfa),
  ])
    mock.mockReset().mockResolvedValue(ok);
  signIn.status = "needs_first_factor";
  signIn.supportedFirstFactors = strategies("password", "email_code");
  signIn.supportedSecondFactors = [];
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
});
async function begin() {
  await fill("Email address", " alice@example.com ");
  await press("Continue");
}

test("a password is enough when Clerk says so", async () => {
  await begin();
  expect(signIn.create).toHaveBeenCalledWith({
    identifier: "alice@example.com",
  });
  signIn.password.mockImplementation(() => {
    signIn.status = "complete";
    return Promise.resolve(ok);
  });
  expect(screen.getByLabelText("Password").props.secureTextEntry).toBe(true);
  await fill("Password", " spaces count ");
  await press("Continue");
  expect(signIn.password).toHaveBeenCalledWith({ password: " spaces count " });
  expect(signIn.finalize).toHaveBeenCalledTimes(1);
});
test("a new phone needs the emailed code as well", async () => {
  await begin();
  signIn.password.mockImplementation(() => {
    signIn.status = "needs_client_trust";
    signIn.supportedSecondFactors = strategies("email_code");
    return Promise.resolve(ok);
  });
  await fill("Password", "secret");
  await press("Continue");
  await screen.findByText(/sent to your email address/u);
  expect(signIn.finalize).not.toHaveBeenCalled();
  signIn.mfa.verifyEmailCode.mockImplementation(() => {
    signIn.status = "complete";
    return Promise.resolve(ok);
  });
  await fill("Code", "424242");
  await press("Continue");
  expect(signIn.mfa.verifyEmailCode).toHaveBeenCalledWith({ code: "424242" });
  expect(signIn.finalize).toHaveBeenCalledTimes(1);
});
test("an account without a password signs in with a code", async () => {
  signIn.supportedFirstFactors = strategies("oauth_google", "email_code");
  await begin();
  await screen.findByText(/sent to your email address/u);
  signIn.emailCode.verifyCode.mockImplementation(() => {
    signIn.status = "complete";
    return Promise.resolve(ok);
  });
  await fill("Code", "424242");
  await press("Continue");
  expect(signIn.finalize).toHaveBeenCalledTimes(1);
});
test("a wrong password is said, and nothing goes on", async () => {
  await begin();
  signIn.password.mockResolvedValue({
    error: { message: "x", longMessage: "Password is incorrect." },
  });
  await fill("Password", "wrong");
  await press("Continue");
  await screen.findByText("Password is incorrect.");
  expect(signIn.finalize).not.toHaveBeenCalled();
});
test("without a connection it says so, and starts over cleanly", async () => {
  signIn.create.mockRejectedValue(new Error("Network request failed"));
  await begin();
  await screen.findByText(/Cannot reach the sign-in service/u);
  signIn.create.mockResolvedValue(ok);
  await press("Continue");
  await fill("Password", "half");
  await press("Use another account");
  expect(signIn.reset).toHaveBeenCalledTimes(1);
  expect(screen.getByLabelText("Email address")).toHaveDisplayValue("");
});
