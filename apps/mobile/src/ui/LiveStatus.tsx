import { Text, View } from "react-native";
import type { LiveState } from "@matka/client";
import { useLive } from "../lib/live";

export const liveWords: Record<LiveState, string> = {
  connecting: "Connecting…",
  live: "Live",
  offline: "Not live. Reconnecting…",
  ended: "Not live. Sign in again.",
};
/** In every header, so nobody mistakes an old screen for a current one. */
export function LiveStatus() {
  const { state } = useLive();
  return (
    <View
      accessibilityLiveRegion="polite"
      className="flex-row items-center gap-2"
    >
      <View
        className={`h-2 w-2 rounded-full ${state === "live" ? "bg-reply" : "bg-strong"}`}
      />
      <Text
        maxFontSizeMultiplier={1.4}
        className="text-caption text-muted-foreground"
      >
        {liveWords[state]}
      </Text>
    </View>
  );
}
