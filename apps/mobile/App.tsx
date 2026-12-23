/** @jsxImportSource nativewind */
import { ScrollView, StatusBar, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { colors, unit } from "@matka/design-tokens";

export function Welcome() {
  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerStyle={{
        flexGrow: 1,
        justifyContent: "center",
        alignItems: "center",
        padding: 4 * unit,
      }}
    >
      <View
        testID="welcome-panel"
        className="w-full max-w-panel items-center rounded-panel border border-border bg-card p-6"
      >
        <View
          accessible={false}
          className="mb-4 h-10 w-10 items-center justify-center rounded-full bg-foreground"
        >
          <Text
            accessibilityElementsHidden
            importantForAccessibility="no"
            allowFontScaling={false}
            className="text-heading font-bold text-primary-foreground"
          >
            {">_"}
          </Text>
        </View>
        <Text
          accessibilityRole="header"
          className="text-center text-heading font-semibold text-foreground"
        >
          Welcome to Matka
        </Text>
        <Text className="mt-2 text-center text-body text-muted-foreground">
          After pairing your computer, your tracked sessions will appear here.
        </Text>
      </View>
    </ScrollView>
  );
}
export default function App() {
  return (
    <SafeAreaProvider style={{ backgroundColor: colors.background }}>
      <StatusBar barStyle="light-content" />
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <Welcome />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
