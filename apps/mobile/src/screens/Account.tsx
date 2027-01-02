import { useState, type ReactNode } from "react";
import { Platform, ScrollView, Text, View } from "react-native";
import Constants from "expo-constants";
import { useRouter } from "expo-router";
import Plug from "lucide-react-native/icons/plug";
import { clock } from "@matka/client";
import { useAccount } from "../lib/account";
import { useLive } from "../lib/live";
import { Announce, Button, Card, Heading, Muted } from "../ui";
import { LockSetting } from "../ui/Lock";
import { liveWords } from "../ui/LiveStatus";

const Info = ({ name, children }: { name: string; children: ReactNode }) => (
  <View accessible>
    <Muted>{name}</Muted>
    <Text selectable className="text-body text-foreground">
      {children}
    </Text>
  </View>
);

export function Account({
  email,
  origin,
  signOut,
  erase,
}: {
  email: string;
  origin: string;
  /** Ends the session with Clerk, which needs a connection. */
  signOut: () => Promise<void>;
  /** Removes everything from this phone, with or without a connection. */
  erase: () => Promise<void>;
}) {
  const router = useRouter();
  const { state } = useLive();
  const { questions } = useAccount();
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const attempt = (action: () => Promise<void>, failed: string) => {
    setBusy(true);
    setError("");
    action()
      .catch(() => {
        setError(failed);
      })
      .finally(() => {
        setBusy(false);
      });
  };
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
      <Card className="gap-3">
        <Info name="Signed in as">{email}</Info>
        <Button
          title={busy ? "Please wait…" : "Sign out"}
          busy={busy}
          className="self-start"
          onPress={() => {
            attempt(
              signOut,
              "Signing out needs a connection. Try again, or clear this phone below.",
            );
          }}
        />
        <Announce urgent text={error} />
      </Card>
      <Card className="gap-3">
        <Heading>Connected agents</Heading>
        <Muted>
          Agents that follow or steer your sessions through MCP. See what each
          one may do, and revoke it.
        </Muted>
        <Button
          title="Show connected agents"
          icon={Plug}
          className="self-start"
          onPress={() => {
            router.push("/connections");
          }}
        />
      </Card>
      <LockSetting />
      <Card className="gap-3">
        <Heading>Notifications</Heading>
        <Muted>
          Matka does not alert you in the background yet. Questions appear while
          the app is open.
        </Muted>
      </Card>
      <Card className="gap-3">
        <Heading>Connection</Heading>
        <Info name="Server">{origin}</Info>
        <Info name="Live updates">{liveWords[state]}</Info>
        <Info name="Last read">
          {questions.readAt ? clock(questions.readAt) : "Not yet"}
        </Info>
        <Info name="App">
          {`${Constants.expoConfig?.version ?? "Unknown version"} on ${Platform.OS} ${String(Platform.Version)}`}
        </Info>
      </Card>
      <Card className="gap-3">
        <Heading>Data on this phone</Heading>
        <Muted>
          Matka keeps only your sign-in here, encrypted. Sessions, questions and
          unsent answers are never written to storage.
        </Muted>
        {confirming ? (
          <>
            <Text className="text-body text-foreground">
              Clear this phone? You are signed out and unsent answers are lost.
              Without a connection, the old session is only removed from this
              phone and ends by itself later.
            </Text>
            <View className="flex-row flex-wrap gap-3">
              <Button
                title="Keep data"
                busy={busy}
                className="grow"
                onPress={() => {
                  setConfirming(false);
                }}
              />
              <Button
                title={busy ? "Clearing…" : "Clear this phone"}
                look="danger"
                busy={busy}
                className="grow"
                onPress={() => {
                  attempt(erase, "The data could not be cleared. Try again.");
                }}
              />
            </View>
          </>
        ) : (
          <Button
            title="Clear data…"
            busy={busy}
            className="self-start"
            onPress={() => {
              setConfirming(true);
            }}
          />
        )}
      </Card>
    </ScrollView>
  );
}
