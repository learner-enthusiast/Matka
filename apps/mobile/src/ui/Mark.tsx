import { Text, View } from "react-native";

/** Decoration only. */
export function Mark() {
  return (
    <View
      accessible={false}
      className="h-10 w-10 items-center justify-center rounded-full bg-foreground"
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
  );
}
