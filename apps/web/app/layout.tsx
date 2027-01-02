import { ClerkProvider } from "@clerk/nextjs";
import { dark } from "@clerk/ui/themes";
import type { Metadata } from "next";
import { SITE } from "../lib/site";
import { clerkEnabled } from "../lib/config";
import { Toaster } from "@/components/ui/toast";
import "./style.css";

// The theme's type allows an undefined layer name, which our stricter compiler
// options reject, so a definite one is supplied.
const theme = { ...dark, cssLayerName: "clerk" };
// The same grounds and colors as in style.css.
const variables = {
  colorPrimary: "#ffb524",
  colorPrimaryForeground: "#0d1842",
  colorBackground: "#152356",
  colorForeground: "#fbf8f0",
  colorMuted: "#1e2e6b",
  colorMutedForeground: "#b9c5ee",
  colorInput: "#1e2e6b",
  colorInputForeground: "#fbf8f0",
  colorNeutral: "#fbf8f0",
  colorBorder: "#7488cf",
  colorRing: "#fbf8f0",
  colorDanger: "#ff8f7d",
  colorSuccess: "#45e0b8",
  colorModalBackdrop: "#060e2b",
  fontFamily: "var(--font-sans)",
  fontSize: "1rem",
  borderRadius: "0.625rem",
};

export const viewport = { colorScheme: "dark", themeColor: "#0d1842" };
export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: "Matka", template: "%s · Matka" },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="bg-background text-foreground scheme-dark">
      <body>
        <Toaster />
        {clerkEnabled ? (
          <ClerkProvider
            appearance={{ theme, variables }}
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
