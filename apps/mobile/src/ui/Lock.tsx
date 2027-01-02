import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AppState, Modal, Text, View } from "react-native";
import {
  authenticateAsync,
  getEnrolledLevelAsync,
  SecurityLevel,
} from "expo-local-authentication";
import * as SecureStore from "expo-secure-store";
import Fingerprint from "lucide-react-native/icons/fingerprint-pattern";
import { Announce, Button, Card, Heading, Muted } from ".";
import { Mark } from "./Mark";

const KEY = "matka.lock";
/** Looking something up in another app should not ask again. */
const AWAY_MS = 60_000;

/** Whoever signed in a moment ago need not prove it again. */
let signedInNow = false;
export const justSignedIn = (value: boolean) => {
  signedInNow = value;
};

/** On unless it was turned off. If that cannot be read, it stays on. */
const turnedOn = () =>
  SecureStore.getItemAsync(KEY).then(
    (value) => value !== "off",
    () => true,
  );
/** Without a screen lock the phone has nothing to ask for. */
const possible = () =>
  getEnrolledLevelAsync().then(
    (level) => level !== SecurityLevel.NONE,
    () => true,
  );
/** Finger or face, and the phone's own PIN if neither works. */
const ask = (promptMessage: string) =>
  authenticateAsync({ promptMessage, cancelLabel: "Cancel" }).then(
    ({ success }) => success,
    () => false,
  );

/**
 * Shows nothing until the phone knows its owner. Later it covers the screens
 * and keeps them, so that an answer half written is not lost.
 */
export function Lock({ children }: { children: ReactNode }) {
  const [started, setStarted] = useState(signedInNow);
  const [locked, setLocked] = useState(!signedInNow);
  const [failed, setFailed] = useState(false);
  const asking = useRef(false);
  const unlock = useCallback(async () => {
    if (asking.current) return;
    asking.current = true;
    setFailed(false);
    try {
      const needed = (await turnedOn()) && (await possible());
      if (!needed || (await ask("Unlock Matka"))) {
        setStarted(true);
        setLocked(false);
      } else setFailed(true);
    } finally {
      asking.current = false;
    }
  }, []);
  useEffect(() => {
    if (signedInNow) signedInNow = false;
    else void unlock();
  }, [unlock]);
  useEffect(() => {
    let left: number | undefined;
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "background") left ??= Date.now();
      if (state !== "active" || left === undefined) return;
      const away = Date.now() - left;
      left = undefined;
      // A clock that was set back counts as long away.
      if (asking.current || (away >= 0 && away < AWAY_MS)) return;
      setLocked(true);
      void unlock();
    });
    return () => {
      listener.remove();
    };
  }, [unlock]);
  const cover = (
    <View className="flex-1 items-center justify-center gap-4 bg-background p-6">
      <Mark size={72} />
      <Text
        accessibilityRole="header"
        className="text-center font-display text-heading text-foreground"
      >
        Matka is locked
      </Text>
      {failed ? (
        <>
          <Muted className="text-center">
            Use your finger, your face or the phone's own screen lock.
          </Muted>
          <Button
            title="Unlock"
            look="primary"
            icon={Fingerprint}
            onPress={() => void unlock()}
          />
        </>
      ) : null}
    </View>
  );
  if (!started) return cover;
  return (
    <>
      {children}
      <Modal
        visible={locked}
        animationType="none"
        onRequestClose={() => undefined}
      >
        {cover}
      </Modal>
    </>
  );
}

/** Turning it on or off asks for the owner too. */
export function LockSetting() {
  const [state, setState] = useState<"on" | "off" | "impossible">();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let shown = true;
    void Promise.all([possible(), turnedOn()]).then(([can, on]) => {
      if (shown) setState(can ? (on ? "on" : "off") : "impossible");
    });
    return () => {
      shown = false;
    };
  }, []);
  async function change(next: "on" | "off") {
    setBusy(true);
    setError("");
    try {
      if (!(await ask(next === "on" ? "Turn on unlock" : "Turn off unlock"))) {
        setError("Nothing was changed, because the phone did not confirm you.");
        return;
      }
      await SecureStore.setItemAsync(KEY, next);
      setState(next);
    } catch {
      setError("The choice could not be saved. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card className="gap-3">
      <Heading>Fingerprint unlock</Heading>
      <Muted>
        {state === "impossible"
          ? "This phone has no screen lock. Set up a fingerprint or a PIN in the phone's settings, and Matka asks for it from then on."
          : state === "off"
            ? "Off. Anyone who holds this phone unlocked can read and answer your agents."
            : "Matka asks for your finger, face or PIN when it starts, and after a minute in the background."}
      </Muted>
      {state === "on" || state === "off" ? (
        <Button
          title={state === "on" ? "Turn off" : "Turn on"}
          accessibilityLabel={`Turn ${state === "on" ? "off" : "on"} fingerprint unlock`}
          icon={Fingerprint}
          busy={busy}
          className="self-start"
          onPress={() => void change(state === "on" ? "off" : "on")}
        />
      ) : null}
      <Announce urgent text={error} />
    </Card>
  );
}
