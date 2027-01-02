import { useRef, useState } from "react";
import { KeyboardAvoidingView, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSignIn } from "@clerk/expo";
import { Button, Muted } from "../ui";
import { Field, type Input } from "../ui/Field";
import { Mark } from "../ui/Mark";

type Outcome = {
  error: { message: string; longMessage?: string | undefined } | null;
};
type Step =
  | { name: "email" }
  | { name: "password" }
  /** `first`: instead of a password. Otherwise in addition to it. */
  | { name: "code"; first: boolean; from: "email" | "phone" | "app" };

const words = (error: NonNullable<Outcome["error"]>) =>
  /network|fetch|offline/iu.test(error.message)
    ? "Cannot reach the sign-in service. Check your connection, then try again."
    : (error.longMessage ?? error.message);
const codeWords = {
  email: "Enter the code we sent to your email address.",
  phone: "Enter the code we sent to your phone.",
  app: "Enter the code from your authenticator app.",
};

/** Accounts are created on the web, where terms and other methods are shown. */
export function SignInScreen() {
  const { signIn } = useSignIn();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<Step>({ name: "email" });
  const [text, setText] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const field = useRef<Input>(null);

  function show(next: Step) {
    setStep(next);
    setText("");
    setError("");
  }
  async function attempt(action: () => Promise<string>) {
    setBusy(true);
    setError("");
    try {
      setError(await action());
    } catch (cause) {
      setError(
        words({ message: cause instanceof Error ? cause.message : "network" }),
      );
    } finally {
      setBusy(false);
    }
  }
  const failed = ({ error: found }: Outcome) => (found ? words(found) : "");
  const canUse = (strategy: string) =>
    signIn.supportedFirstFactors.some((one) => one.strategy === strategy);

  async function sendFirstCode() {
    const problem = failed(await signIn.emailCode.sendCode());
    if (!problem) show({ name: "code", first: true, from: "email" });
    return problem;
  }
  async function begin() {
    const identifier = text.trim();
    if (!identifier) return "Enter your email address first.";
    const problem = failed(await signIn.create({ identifier }));
    if (problem) return problem;
    setEmail(identifier);
    if (canUse("password")) show({ name: "password" });
    else if (canUse("email_code")) return sendFirstCode();
    else return "This account signs in another way. Use the web dashboard.";
    return "";
  }
  /** After any proof: done, or one more is needed. */
  async function advance(): Promise<string> {
    // Clerk changes this object while it goes on.
    const { status, mfa, supportedSecondFactors } = signIn;
    if (status === "complete") return failed(await signIn.finalize());
    const extra = supportedSecondFactors.map(({ strategy }) => strategy);
    const send = {
      ...{ email: mfa.sendEmailCode, phone: mfa.sendPhoneCode, app: undefined },
    };
    const from = extra.includes("totp")
      ? "app"
      : extra.includes("email_code")
        ? "email"
        : extra.includes("phone_code")
          ? "phone"
          : undefined;
    if (!from) return "This account needs a step that only the web offers.";
    const problem = send[from] ? failed(await send[from]()) : "";
    if (!problem) show({ name: "code", first: false, from });
    return problem;
  }
  async function submit(): Promise<string> {
    if (step.name === "email") return begin();
    if (!text) return "Fill this in first.";
    const code = text.trim();
    const { mfa } = signIn;
    const outcome =
      step.name === "password"
        ? await signIn.password({ password: text })
        : step.first
          ? await signIn.emailCode.verifyCode({ code })
          : step.from === "app"
            ? await mfa.verifyTOTP({ code })
            : step.from === "email"
              ? await mfa.verifyEmailCode({ code })
              : await mfa.verifyPhoneCode({ code });
    return failed(outcome) || advance();
  }
  const go = () => {
    void attempt(async () => {
      const problem = await submit();
      if (problem) field.current?.focus();
      return problem;
    });
  };
  const shared = {
    ...{ ref: field, value: text, onChangeText: setText, error },
    ...{
      onSubmitEditing: go,
      autoCapitalize: "none" as const,
      autoCorrect: false,
    },
  } as const;

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        className="flex-1 bg-background"
        contentContainerStyle={{
          ...{ flexGrow: 1, justifyContent: "center", alignItems: "center" },
          padding: 16,
          paddingTop: 16 + insets.top,
          paddingBottom: 16 + insets.bottom,
        }}
      >
        <View
          testID="sign-in-panel"
          className="w-full max-w-panel gap-4 rounded-panel border border-border bg-card p-6"
        >
          <Mark size={56} />
          <Text
            accessibilityRole="header"
            className="font-display text-heading text-foreground"
          >
            Sign in to Matka
          </Text>
          {step.name === "email" ? (
            <>
              <Muted>Use the same account as in the web dashboard.</Muted>
              <Field
                key="email"
                label="Email address"
                autoComplete="email"
                textContentType="username"
                keyboardType="email-address"
                {...shared}
              />
            </>
          ) : (
            <>
              <Muted>Signing in as {email}</Muted>
              {step.name === "password" ? (
                <Field
                  key="password"
                  label="Password"
                  secureTextEntry
                  autoFocus
                  autoComplete="current-password"
                  textContentType="password"
                  {...shared}
                />
              ) : (
                <>
                  <Muted>{codeWords[step.from]}</Muted>
                  <Field
                    key="code"
                    label="Code"
                    autoFocus
                    autoComplete="one-time-code"
                    textContentType="oneTimeCode"
                    keyboardType="number-pad"
                    {...shared}
                  />
                </>
              )}
            </>
          )}
          <Button
            title={busy ? "Please wait…" : "Continue"}
            look="primary"
            busy={busy}
            onPress={go}
          />
          {step.name === "password" && canUse("email_code") ? (
            <Button
              title="Email me a code instead"
              busy={busy}
              onPress={() => void attempt(sendFirstCode)}
            />
          ) : null}
          {step.name === "email" ? (
            <Muted>
              No account yet? Create one in the web dashboard. If you signed up
              with Google or GitHub, enter the email address of that account.
            </Muted>
          ) : (
            <Button
              title="Use another account"
              busy={busy}
              onPress={() => {
                void attempt(async () => {
                  const problem = failed(await signIn.reset());
                  if (!problem) show({ name: "email" });
                  return problem;
                });
              }}
            />
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
