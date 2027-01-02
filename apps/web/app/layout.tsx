import { ClerkProvider } from "@clerk/nextjs";
import { dark } from "@clerk/ui/themes";
import { colors } from "@matka/design-tokens";
import type { Metadata } from "next";
import { SITE } from "../lib/site";
import { clerkEnabled } from "../lib/config";
import "./style.css";

// The theme's type allows an undefined layer name, which our stricter compiler
// options reject, so a definite one is supplied.
const theme = { ...dark, cssLayerName: "clerk" };

export const viewport = { colorScheme: "dark", themeColor: colors.background };
export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: "Matka",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="bg-background text-foreground scheme-dark">
      <body>
        {clerkEnabled ? (
          <ClerkProvider
            appearance={{ theme }}
            signInUrl="/sign-in"
            signUpUrl="/sign-up"
            afterSignOutUrl="/"
          >
            {children}
          </ClerkProvider>
        ) : (
          children
        )}
      </body>
    </html>
  );
}
