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
  colorPrimaryForeground: "#121214",
  colorBackground: "#1b1b1e",
  colorForeground: "#fbf8f0",
  colorMuted: "#27272b",
  colorMutedForeground: "#b8b8bf",
  colorInput: "#27272b",
  colorInputForeground: "#fbf8f0",
  colorNeutral: "#fbf8f0",
  colorBorder: "#85858f",
  colorRing: "#fbf8f0",
  colorDanger: "#ff8f7d",
  colorSuccess: "#45e0b8",
  colorModalBackdrop: "#0a0a0b",
  fontFamily: "var(--font-sans)",
  fontSize: "1rem",
  borderRadius: "0.625rem",
};

export const viewport = { colorScheme: "dark", themeColor: "#121214" };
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
