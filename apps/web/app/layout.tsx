import { colors } from "@matka/design-tokens";
import "./style.css";

export const viewport = { colorScheme: "dark", themeColor: colors.background };
export const metadata = { title: "Matka" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="bg-background text-foreground scheme-dark">
      <body>{children}</body>
    </html>
  );
}
