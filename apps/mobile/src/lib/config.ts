import { parseTrustedOrigin, paths } from "@matka/protocol";

export type Config = {
  clerkKey: string;
  /** Where the Matka server is. */
  origin: string;
  trpcUrl: string;
  streamUrl: string;
};

/**
 * Only HTTPS, or HTTP to the phone itself, which `adb reverse` connects to the
 * computer. Over any other plain address the sign-in token could be read.
 */
export function readConfig(
  clerkKey: string | undefined,
  apiUrl: string | undefined,
): Config | string {
  if (!clerkKey) return "EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY is missing.";
  if (!/^pk_(?:test|live)_[A-Za-z0-9+/_-]+={0,2}$/u.test(clerkKey))
    return "EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY is not a publishable key.";
  const origin = parseTrustedOrigin(apiUrl || "http://127.0.0.1:4000");
  if (!origin)
    return "EXPO_PUBLIC_MATKA_API_URL has to be an https:// address without a path.";
  return {
    ...{ clerkKey, origin },
    trpcUrl: new URL("/trpc", origin).href,
    streamUrl: new URL(paths.stream, origin).href,
  };
}

// Expo replaces EXPO_PUBLIC_ values only when they are written out in full.
export const config = readConfig(
  process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY,
  process.env.EXPO_PUBLIC_MATKA_API_URL,
);
