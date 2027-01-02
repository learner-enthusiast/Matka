import { useEffect, useId } from "react";
import { View } from "react-native";
import Animated, {
  Easing,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import Svg, { ClipPath, Defs, G, Path, Rect } from "react-native-svg";
import { nativeColors as colors } from "@matka/design-tokens";
import { Muted } from ".";

const rim = "M13 6a2 2 0 0 1 2-2h18a2 2 0 0 1 0 4H15a2 2 0 0 1-2-2Z";
const body =
  "M16 11h16c0 6 11 7 11 18 0 10-8 15-19 15S5 39 5 29c0-11 11-12 11-18Z";
const prompt = "m16 23 5 5-5 5m9 0h7";

/** The pot. Decoration only. */
export const Mark = ({ size = 48 }: { size?: number }) => (
  <View
    accessible={false}
    accessibilityElementsHidden
    importantForAccessibility="no-hide-descendants"
  >
    <Svg width={size} height={size} viewBox="0 0 48 48">
      <Path d={rim} fill={colors.ask} />
      <Path d={body} fill={colors.ask} />
      <Path
        d={prompt}
        fill="none"
        stroke={colors.background}
        strokeWidth={2.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  </View>
);

const Water = Animated.createAnimatedComponent(G);

/** Water rises in the pot while something is read. */
export function Loading({ children }: { children: string }) {
  const still = useReducedMotion();
  const id = useId();
  const level = useSharedValue(still ? 14 : 30);
  useEffect(() => {
    if (still) return;
    level.value = withRepeat(
      withTiming(6, { duration: 1_600, easing: Easing.inOut(Easing.quad) }),
      -1,
      true,
    );
  }, [level, still]);
  const rising = useAnimatedProps(() => ({
    transform: [{ translateY: level.value }],
  }));
  return (
    <View
      accessible
      accessibilityLiveRegion="polite"
      accessibilityLabel={children}
      className="items-center gap-3 py-10"
    >
      <Svg width={88} height={88} viewBox="0 0 48 48">
        <Defs>
          <ClipPath id={id}>
            <Path d={body} />
          </ClipPath>
        </Defs>
        <Path d={body} fill={colors.well} />
        <G clipPath={`url(#${id})`}>
          <Water animatedProps={rising}>
            <Rect x={0} y={11} width={48} height={48} fill={colors.water} />
          </Water>
        </G>
        <Path d={body} fill="none" stroke={colors.ask} strokeWidth={2.4} />
        <Path d={rim} fill={colors.ask} />
      </Svg>
      <Muted>{children}</Muted>
    </View>
  );
}
