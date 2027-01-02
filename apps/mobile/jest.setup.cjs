// Native parts that do not exist here. The live lab runs the real ones.
jest.mock("expo-secure-store", () => {
  const stored = new Map();
  return {
    stored,
    AFTER_FIRST_UNLOCK: 0,
    getItemAsync: jest.fn((key) => Promise.resolve(stored.get(key) ?? null)),
    setItemAsync: jest.fn((key, value) =>
      Promise.resolve(void stored.set(key, value)),
    ),
    deleteItemAsync: jest.fn((key) => Promise.resolve(void stored.delete(key))),
  };
});
const mockRouter = { push: jest.fn(), replace: jest.fn() };
jest.mock("expo-router", () => ({
  useRouter: () => mockRouter,
  useIsFocused: () => true,
}));
// Only the pot of a loading screen moves. Here it stands still.
jest.mock("react-native-reanimated", () => ({
  __esModule: true,
  default: { createAnimatedComponent: (component) => component },
  Easing: { inOut: (curve) => curve, quad: (value) => value },
  useAnimatedProps: () => ({}),
  useReducedMotion: () => true,
  useSharedValue: (value) => ({ value }),
  withRepeat: (value) => value,
  withTiming: (value) => value,
}));
