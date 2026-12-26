import {
  useEffect,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
  type Ref,
} from "react";
import {
  AccessibilityInfo,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
  type PressableProps,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const looks = {
  primary: [
    "border-primary bg-primary active:bg-primary-pressed focus:bg-primary-pressed",
    "text-primary-foreground",
  ],
  secondary: [
    "border-border active:bg-hover focus:border-ring",
    "text-foreground",
  ],
} as const;

export function Button({
  title,
  look = "secondary",
  busy = false,
  className = "",
  ref,
  ...props
}: Omit<PressableProps, "children" | "className"> & {
  title: string;
  look?: keyof typeof looks;
  /** Something is on its way. The button stays, but does nothing. */
  busy?: boolean;
  className?: string;
  ref?: Ref<ComponentRef<typeof View>>;
}) {
  const [box, text] = looks[look];
  return (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      accessibilityState={{ disabled: busy, busy }}
      disabled={busy}
      className={`min-h-12 items-center justify-center rounded-control border px-4 py-2 ${box} ${busy ? "opacity-60" : ""} ${className}`}
      {...props}
    >
      <Text className={`text-center text-body font-medium ${text}`}>
        {title}
      </Text>
    </Pressable>
  );
}

export const Muted = ({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) => (
  <Text className={`text-body text-muted-foreground ${className}`}>
    {children}
  </Text>
);

export const Heading = ({ children }: { children: ReactNode }) => (
  <Text
    accessibilityRole="header"
    className="text-body font-semibold text-foreground"
  >
    {children}
  </Text>
);

/** Commands, codes and IDs, where every character counts. */
export const mono = Platform.select({ ios: "Menlo", default: "monospace" });

/**
 * Says something without moving the focus. Android reads a live region by
 * itself, and iOS has to be told.
 */
export function Announce({
  text,
  className = "",
  urgent = false,
}: {
  text: string;
  className?: string;
  urgent?: boolean;
}) {
  const last = useRef(text);
  useEffect(() => {
    if (last.current === text) return;
    last.current = text;
    if (text && Platform.OS === "ios")
      AccessibilityInfo.announceForAccessibility(text);
  }, [text]);
  return (
    <View
      accessibilityLiveRegion={urgent ? "assertive" : "polite"}
      className={text ? className : ""}
    >
      {text ? (
        <Text
          accessibilityRole={urgent ? "alert" : undefined}
          className="text-body text-foreground"
        >
          {text}
        </Text>
      ) : null}
    </View>
  );
}

/** A failure next to what it affects, and a way to try again. */
export function Problem({
  text,
  retry,
  className = "",
}: {
  text: string;
  retry?: () => Promise<void>;
  className?: string;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <View className={text ? className : ""}>
      <Announce urgent text={text} />
      {text && retry ? (
        <Button
          title={busy ? "Trying…" : "Try again"}
          busy={busy}
          className="mt-3 self-start"
          onPress={() => {
            setBusy(true);
            void retry().finally(() => {
              setBusy(false);
            });
          }}
        />
      ) : null}
    </View>
  );
}

type Option = readonly [value: string, name: string];
/** One choice of several, in a sheet of its own. */
export function Select({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly Option[];
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const name = options.find(([key]) => key === value)?.[1] ?? "";
  const close = () => {
    setOpen(false);
  };
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${name}`}
        accessibilityHint="Opens a list to choose from"
        className="min-h-12 grow justify-center rounded-field border border-border bg-input px-3 py-2 active:bg-hover focus:border-ring"
        onPress={() => {
          setOpen(true);
        }}
      >
        <Text className="text-caption text-muted-foreground">{label}</Text>
        <Text className="text-body text-foreground">{name}</Text>
      </Pressable>
      <Modal
        visible={open}
        transparent
        animationType="none"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={close}
      >
        <View className="flex-1 justify-end bg-background/80">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close"
            className="flex-1"
            onPress={close}
          />
          <View
            accessibilityViewIsModal
            className="rounded-t-panel border border-border bg-card"
            style={{ maxHeight: "80%", paddingBottom: insets.bottom }}
          >
            <View className="px-4 pt-4">
              <Heading>{label}</Heading>
            </View>
            <ScrollView
              accessibilityRole="radiogroup"
              contentContainerStyle={{ padding: 8 }}
            >
              {options.map(([key, text]) => (
                <Choice
                  key={key}
                  kind="radio"
                  label={text}
                  checked={key === value}
                  onChange={() => {
                    onChange(key);
                    close();
                  }}
                />
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

export function Choice({
  kind,
  label,
  description,
  checked,
  onChange,
}: {
  kind: "radio" | "checkbox";
  label: string;
  description?: string | undefined;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <Pressable
      accessibilityRole={kind}
      accessibilityState={{ checked }}
      accessibilityLabel={description ? `${label}. ${description}` : label}
      className="min-h-12 flex-row items-center gap-3 rounded-control border border-card px-2 py-2 active:bg-hover focus:border-ring"
      onPress={() => {
        onChange(!checked);
      }}
    >
      <View
        className={`h-6 w-6 items-center justify-center border border-foreground ${kind === "radio" ? "rounded-full" : "rounded-small"}`}
      >
        {checked ? (
          <View
            className={`h-3 w-3 bg-foreground ${kind === "radio" ? "rounded-full" : ""}`}
          />
        ) : null}
      </View>
      <View className="shrink grow">
        <Text className="text-body text-foreground">{label}</Text>
        {description ? <Muted>{description}</Muted> : null}
      </View>
    </Pressable>
  );
}

/** Lets relative times move on without reading anything again. */
export function useNow(intervalMs = 10_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
    }, intervalMs);
    return () => {
      clearInterval(timer);
    };
  }, [intervalMs]);
  return now;
}
