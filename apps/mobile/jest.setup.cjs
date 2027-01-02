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
// A phone without a screen lock, unless a test says otherwise.
jest.mock("expo-local-authentication", () => ({
  SecurityLevel: { NONE: 0, SECRET: 1, BIOMETRIC_WEAK: 2, BIOMETRIC_STRONG: 3 },
  getEnrolledLevelAsync: jest.fn(() => Promise.resolve(0)),
  authenticateAsync: jest.fn(() => Promise.resolve({ success: false })),
}));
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
