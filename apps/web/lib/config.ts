import { paths } from "@matka/protocol";

// Next.js inlines NEXT_PUBLIC_ values only when written out in full.
export const clerkEnabled = Boolean(
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
);
const apiUrl = process.env.NEXT_PUBLIC_MATKA_API_URL || "http://127.0.0.1:4000";
export const trpcUrl = new URL("/trpc", apiUrl).href;
export const streamUrl = new URL(paths.stream, apiUrl).href;
