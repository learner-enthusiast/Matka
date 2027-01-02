import { useEffect, useState, type ReactNode } from "react";
import { StatusBar, Text, View } from "react-native";
import { Stack } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ClerkProvider, useAuth } from "@clerk/expo";
import { reloadAppAsync } from "expo";
import { useFonts } from "expo-font";
import { AnekLatin_700Bold } from "@expo-google-fonts/anek-latin/700Bold";
import { nativeColors as colors, nativeTheme } from "@matka/design-tokens";
import { config } from "../lib/config";
import { tokenCache } from "../lib/token-cache";
import { Button, Muted } from "../ui";
import { justSignedIn } from "../ui/Lock";
import { Mark } from "../ui/Mark";

export const stackStyle = {
  headerStyle: { backgroundColor: colors.background },
  headerTintColor: colors.foreground,
  headerTitleStyle: {
    fontFamily: nativeTheme.fontFamily.display[0],
    fontSize: 20,
  },
  headerShadowVisible: false,
  contentStyle: { backgroundColor: colors.background },
} as const;

const Notice = ({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) => (
  <View className="flex-1 items-center justify-center gap-4 bg-background p-6">
    <Mark size={72} />
    <Text
      accessibilityRole="header"
      className="text-center font-display text-heading text-foreground"
    >
      {title}
    </Text>
    {children}
  </View>
);

export default function RootLayout() {
  const [ready, failed] = useFonts({
    [nativeTheme.fontFamily.display[0]]: AnekLatin_700Bold,
  });
  // A moment at most. Without the font, the phone's own is used.
  if (!ready && !failed) return null;
  return (
    <SafeAreaProvider style={{ backgroundColor: colors.background }}>
      <StatusBar barStyle="light-content" />
      {typeof config === "string" ? (
        <Notice title="Matka is not configured">
          <Muted className="text-center">
            {config} See apps/mobile/README.md.
          </Muted>
        </Notice>
      ) : (
        <ClerkProvider
          publishableKey={config.clerkKey}
          tokenCache={tokenCache}
          telemetry={false}
        >
          <Screens />
        </ClerkProvider>
      )}
    </SafeAreaProvider>
  );
}

const SLOW_MS = 10_000;
/** Who is signed in decides which screens exist at all, links included. */
function Screens() {
  const { isLoaded, isSignedIn } = useAuth();
  const [slow, setSlow] = useState(false);
  // Runs before the account's screens are first drawn.
  if (isLoaded && !isSignedIn) justSignedIn(true);
  useEffect(() => {
    if (isLoaded) return;
    const timer = setTimeout(() => {
      setSlow(true);
    }, SLOW_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [isLoaded]);
  if (!isLoaded)
    return (
      <Notice title={slow ? "Cannot reach the sign-in service" : "Matka"}>
        <Muted className="text-center">
          {slow
            ? "Check your connection. Matka shows nothing until it knows who you are."
            : "Loading…"}
        </Muted>
        {slow ? (
          <Button title="Try again" onPress={() => void reloadAppAsync()} />
        ) : null}
      </Notice>
    );
  return (
    <Stack screenOptions={{ ...stackStyle, headerShown: false }}>
      <Stack.Protected guard={isSignedIn}>
        <Stack.Screen name="(account)" />
      </Stack.Protected>
      <Stack.Protected guard={!isSignedIn}>
        <Stack.Screen name="sign-in" />
      </Stack.Protected>
    </Stack>
  );
}
