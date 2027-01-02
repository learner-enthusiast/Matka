import { useCallback } from "react";
import { Stack } from "expo-router";
import { useAuth } from "@clerk/expo";
import { AccountProvider } from "../../lib/account";
import { config } from "../../lib/config";
import { Lock } from "../../ui/Lock";
import { LiveStatus } from "../../ui/LiveStatus";
import { stackStyle } from "../_layout";

/** Opened by a link, a screen still has the inbox to go back to. */
export const unstable_settings = { anchor: "(tabs)" };

export default function AccountLayout() {
  const { userId, getToken } = useAuth();
  const token = useCallback(
    (fresh = false) => getToken({ skipCache: fresh }),
    [getToken],
  );
  if (!userId || typeof config === "string") return null;
  // The key drops every draft, stream and answer of the previous person.
  return (
    <AccountProvider key={userId} config={config} getToken={token}>
      <Lock>
        <Stack
          screenOptions={{ ...stackStyle, headerRight: () => <LiveStatus /> }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="sessions/[id]" options={{ title: "Session" }} />
          <Stack.Screen name="questions/[id]" options={{ title: "Question" }} />
          <Stack.Screen name="new-agent" options={{ title: "New agent" }} />
          <Stack.Screen name="output/[id]" options={{ title: "Terminal" }} />
          <Stack.Screen
            name="connections"
            options={{ title: "Connected agents" }}
          />
          <Stack.Screen name="activity/[id]" options={{ title: "Activity" }} />
        </Stack>
      </Lock>
    </AccountProvider>
  );
}
