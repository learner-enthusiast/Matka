import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

export function Welcome() {
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.pot} accessible={false}>
        <View style={styles.rim} />
        <Text
          accessibilityElementsHidden
          importantForAccessibility="no"
          allowFontScaling={false}
          style={styles.mark}
        >
          {">_"}
        </Text>
      </View>
      <Text accessibilityRole="header" style={styles.heading}>
        Welcome to Matka
      </Text>
      <Text style={styles.copy}>
        After pairing your computer, your tracked sessions will appear here.
      </Text>
    </ScrollView>
  );
}
export default function App() {
  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.screen}>
        <Welcome />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#edf7f4" },
  content: {
    flexGrow: 1,
    padding: 28,
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
  },
  pot: {
    backgroundColor: "#15534c",
    borderRadius: 44,
    width: 96,
    height: 80,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  rim: {
    position: "absolute",
    top: -4,
    width: 62,
    height: 10,
    borderRadius: 5,
    backgroundColor: "#ea8655",
  },
  mark: { fontSize: 32, fontWeight: "700", color: "#fff1ce" },
  heading: {
    fontSize: 34,
    fontWeight: "700",
    color: "#123d38",
    letterSpacing: -1,
    textAlign: "center",
  },
  copy: { maxWidth: 340, fontSize: 18, color: "#385953", textAlign: "center" },
});
