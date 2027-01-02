import { Text, View, type ColorValue } from "react-native";
import { Tabs } from "expo-router/js-tabs";
import ChartColumn from "lucide-react-native/icons/chart-column";
import CircleUserRound from "lucide-react-native/icons/circle-user-round";
import Inbox from "lucide-react-native/icons/inbox";
import Laptop from "lucide-react-native/icons/laptop";
import SquareTerminal from "lucide-react-native/icons/square-terminal";
import type { LucideIcon } from "lucide-react-native";
import { nativeColors as colors, nativeTheme } from "@matka/design-tokens";
import { sortQuestions, useAccount } from "../../../lib/account";
import { LiveStatus } from "../../../ui/LiveStatus";

/** Five words share one line, so they follow large text only as far as they fit. */
const tab = (title: string, Icon: LucideIcon) => ({
  title,
  tabBarIcon: ({ color }: { color: ColorValue }) => (
    <Icon size={22} color={color} />
  ),
  tabBarLabel: ({ color }: { color: ColorValue }) => (
    <Text
      numberOfLines={1}
      adjustsFontSizeToFit
      maxFontSizeMultiplier={1.2}
      style={{ color, fontSize: 12, fontWeight: "600" }}
    >
      {title}
    </Text>
  ),
});
const tabs = {
  inbox: tab("Inbox", Inbox),
  sessions: tab("Sessions", SquareTerminal),
  dashboard: tab("Dashboard", ChartColumn),
  devices: tab("Devices", Laptop),
  account: tab("Account", CircleUserRound),
};

export default function TabsLayout() {
  const { data } = useAccount().questions;
  const count = sortQuestions(data?.items ?? []).blocking.length;
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.foreground,
        headerTitleStyle: {
          fontFamily: nativeTheme.fontFamily.display[0],
          fontSize: nativeTheme.fontSize.title,
        },
        headerTitleAlign: "left",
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
        tabBarActiveTintColor: colors.ask,
        tabBarInactiveTintColor: colors["muted-foreground"],
        tabBarLabelPosition: "below-icon",
        tabBarBadgeStyle: {
          backgroundColor: colors.ask,
          color: colors.background,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          ...tabs.inbox,
          ...(count ? { tabBarBadge: count } : {}),
          tabBarAccessibilityLabel: count
            ? `Inbox, ${String(count)} waiting`
            : "Inbox",
        }}
      />
      <Tabs.Screen name="sessions" options={tabs.sessions} />
      <Tabs.Screen name="dashboard" options={tabs.dashboard} />
      <Tabs.Screen name="devices" options={tabs.devices} />
      <Tabs.Screen name="account" options={tabs.account} />
    </Tabs>
  );
}
