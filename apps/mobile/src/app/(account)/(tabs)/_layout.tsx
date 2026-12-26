import { useMemo } from "react";
import { Text, View, type ColorValue } from "react-native";
import { Tabs } from "expo-router/js-tabs";
import { colors, nativeTheme } from "@matka/design-tokens";
import { sortQuestions, useAccount } from "../../../lib/account";
import { LiveStatus } from "../../../ui/LiveStatus";

/**
 * Four words share one line, so they follow large text only as far as they
 * fit. The bar would otherwise cut them, and the count with them.
 */
const label = (text: string) =>
  function TabLabel({ color }: { color: ColorValue }) {
    return (
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        maxFontSizeMultiplier={1.3}
        style={{ color, fontSize: nativeTheme.fontSize.caption + 2 }}
      >
        {text}
      </Text>
    );
  };
const labels = {
  sessions: label("Sessions"),
  devices: label("Devices"),
  account: label("Account"),
};

export default function TabsLayout() {
  const { data } = useAccount().questions;
  const count = sortQuestions(data?.items ?? []).blocking.length;
  const inbox = useMemo(
    () => label(count ? `Inbox (${String(count)})` : "Inbox"),
    [count],
  );
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.foreground,
        headerShadowVisible: false,
        headerRight: () => (
          <View className="pr-4">
            <LiveStatus />
          </View>
        ),
        sceneStyle: { backgroundColor: colors.background },
        tabBarStyle: {
          backgroundColor: colors.card,
          borderTopColor: colors.border,
        },
        tabBarActiveTintColor: colors.foreground,
        tabBarInactiveTintColor: colors["muted-foreground"],
        tabBarActiveBackgroundColor: colors.hover,
        // Words alone: four of them fit, and none has to be guessed.
        tabBarIconStyle: { display: "none" },
        tabBarLabelPosition: "beside-icon",
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Inbox",
          tabBarLabel: inbox,
          tabBarAccessibilityLabel: count
            ? `Inbox, ${String(count)} waiting`
            : "Inbox",
        }}
      />
      <Tabs.Screen
        name="sessions"
        options={{ title: "Sessions", tabBarLabel: labels.sessions }}
      />
      <Tabs.Screen
        name="devices"
        options={{ title: "Devices", tabBarLabel: labels.devices }}
      />
      <Tabs.Screen
        name="account"
        options={{ title: "Account", tabBarLabel: labels.account }}
      />
    </Tabs>
  );
}
