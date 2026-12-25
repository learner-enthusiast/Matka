// Next.js inlines NEXT_PUBLIC_ values only when written out in full.
export const clerkEnabled = Boolean(
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
);
export const trpcUrl = new URL(
  "/trpc",
  process.env.NEXT_PUBLIC_MATKA_API_URL || "http://127.0.0.1:4000",
).href;
