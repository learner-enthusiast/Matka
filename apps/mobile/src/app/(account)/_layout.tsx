import { Stack } from "expo-router";
import { useAuth } from "@clerk/expo";
import { AccountProvider } from "../../lib/account";
import { config } from "../../lib/config";
import { LiveStatus } from "../../ui/LiveStatus";
import { stackStyle } from "../_layout";

/** Opened by a link, a screen still has the inbox to go back to. */
export const unstable_settings = { anchor: "(tabs)" };

export default function AccountLayout() {
  const { userId, getToken } = useAuth();
  if (!userId || typeof config === "string") return null;
  // The key drops every draft, stream and answer of the previous person.
  return (
    <AccountProvider key={userId} config={config} getToken={getToken}>
      <Stack
        screenOptions={{ ...stackStyle, headerRight: () => <LiveStatus /> }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="sessions/[id]" options={{ title: "Session" }} />
        <Stack.Screen name="questions/[id]" options={{ title: "Question" }} />
      </Stack>
    </AccountProvider>
  );
}
