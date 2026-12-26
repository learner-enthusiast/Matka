import { Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Button, Muted } from "../ui";

export function NotFound() {
  const router = useRouter();
  return (
    <View className="flex-1 items-center justify-center gap-4 bg-background p-6">
      <Text
        accessibilityRole="header"
        className="text-center text-heading font-semibold text-foreground"
      >
        There is nothing here
      </Text>
      <Muted className="text-center">The link is incomplete or outdated.</Muted>
      <Button
        title="Go to the inbox"
        onPress={() => {
          router.replace("/");
        }}
      />
    </View>
  );
}
