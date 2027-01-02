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
import type { LucideIcon } from "lucide-react-native";
import { nativeColors as colors } from "@matka/design-tokens";
import { Mark } from "./Mark";

const looks = {
  primary: [
    "border-primary bg-primary active:bg-primary-pressed focus:bg-primary-pressed",
    "text-primary-foreground",
  ],
  secondary: [
    "border-strong active:bg-hover focus:border-ring",
    "text-foreground",
  ],
  danger: [
    "border-fail bg-fail active:opacity-80 focus:border-ring",
    "text-primary-foreground",
  ],
} as const;

export function Button({
  title,
  look = "secondary",
  busy = false,
  icon: Icon,
  className = "",
  ref,
  ...props
}: Omit<PressableProps, "children" | "className"> & {
  title: string;
  look?: keyof typeof looks;
  /** Something is on its way. The button stays, but does nothing. */
  busy?: boolean;
  icon?: LucideIcon;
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
      className={`min-h-12 flex-row items-center justify-center gap-2 rounded-control border px-4 py-2 ${box} ${busy ? "opacity-60" : ""} ${className}`}
      {...props}
    >
      {Icon ? (
        <Icon
          size={18}
          color={
            look === "secondary"
              ? colors.foreground
              : colors["primary-foreground"]
          }
        />
      ) : null}
      <Text className={`shrink text-center text-body font-semibold ${text}`}>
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
    className="font-display text-heading text-foreground"
  >
    {children}
  </Text>
);

export const Card = ({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) => (
  <View
    className={`rounded-panel border border-border bg-card p-4 ${className}`}
  >
    {children}
  </View>
);

const tones = {
  ask: ["border-ask", "text-ask"],
  reply: ["border-reply", "text-reply"],
  work: ["border-work", "text-work"],
  fail: ["border-fail", "text-fail"],
  rest: ["border-border", "text-rest"],
} as const;
export type Tone = keyof typeof tones;
/** A state in a word. The color only repeats it. */
export function Badge({ tone, children }: { tone: Tone; children: string }) {
  const [box, text] = tones[tone];
  return (
    <View className={`self-start rounded-full border px-3 py-1 ${box}`}>
      <Text className={`text-caption font-medium ${text}`}>{children}</Text>
    </View>
  );
}

/** A list without anything in it, and what would fill it. */
export const NothingYet = ({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) => (
  <View className="items-center gap-2 rounded-panel border border-dashed border-strong p-6">
    <Mark size={56} />
    <Text className="mt-1 text-center font-display text-heading text-foreground">
      {title}
    </Text>
    {children}
  </View>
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
        className="min-h-12 grow justify-center rounded-field border border-strong bg-input px-3 py-2 active:bg-hover focus:border-ring"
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
        animationType="fade"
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
        className={`h-6 w-6 items-center justify-center border ${checked ? "border-ask" : "border-strong"} ${kind === "radio" ? "rounded-full" : "rounded-small"}`}
      >
        {checked ? (
          <View
            className={`h-3 w-3 bg-ask ${kind === "radio" ? "rounded-full" : ""}`}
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
