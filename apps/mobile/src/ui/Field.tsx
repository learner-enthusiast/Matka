import { useId, type ComponentRef, type Ref } from "react";
import { Text, TextInput, View, type TextInputProps } from "react-native";
import { nativeColors as colors } from "@matka/design-tokens";
import { Announce, Muted } from ".";

export type Input = ComponentRef<typeof TextInput>;

export function Field({
  label,
  error = "",
  ref,
  ...props
}: Omit<TextInputProps, "className"> & {
  label: string;
  error?: string;
  ref?: Ref<Input>;
}) {
  const id = useId();
  return (
    <View>
      <Muted>
        <Text nativeID={id}>{label}</Text>
      </Muted>
      <TextInput
        ref={ref}
        accessibilityLabel={label}
        accessibilityLabelledBy={id}
        placeholderTextColor={colors["muted-foreground"]}
        selectionColor={colors["muted-foreground"]}
        cursorColor={colors.foreground}
        keyboardAppearance="dark"
        className={`mt-1 min-h-12 rounded-field border bg-input px-3 py-2 text-body text-foreground focus:border-ring ${error ? "border-fail" : "border-strong"}`}
        {...props}
      />
      <Announce urgent text={error} className="mt-1" />
    </View>
  );
}
