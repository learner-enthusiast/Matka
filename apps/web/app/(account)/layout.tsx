import type { ReactNode } from "react";
import Link from "next/link";
import { clerkEnabled } from "@/lib/config";
import { REPOSITORY } from "@/lib/site";
import { NotConfigured } from "../AuthPage";
import { Brand, SkipLink } from "../Brand";
import { Account, MainNav, TabBar } from "./Nav";

const links = [
  ["/docs", "Docs"],
  ["/docs/commands", "Commands"],
  ["/downloads", "Downloads"],
  ["/docs/privacy", "Privacy"],
  [`${REPOSITORY}/issues`, "Report a problem"],
] as const;

/**
 * Frame of the signed-in pages. It stays while you move between them. Each page
 * checks the sign-in itself, and the API verifies every request again.
 */
export default function AccountLayout({ children }: { children: ReactNode }) {
  if (!clerkEnabled) return <NotConfigured />;
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <SkipLink />
      <header className="sticky top-0 z-20 border-b border-border bg-background">
        <div className="shell flex h-16 items-center gap-4 lg:gap-8">
          <Brand />
          <MainNav />
          <Account />
        </div>
      </header>
      <main
        id="content"
        tabIndex={-1}
        className="shell flex-1 pt-8 pb-20 outline-none sm:pt-12"
      >
        <noscript>
          <p className="mb-8 rounded-control border border-l-4 border-border border-l-fail bg-card px-4 py-3">
            This page needs JavaScript to read your sessions. Turn it on, or
            answer in the terminal.
          </p>
        </noscript>
        {children}
      </main>
      <footer className="border-t border-border bg-well max-md:pb-[calc(4rem+env(safe-area-inset-bottom))]">
        <nav
          aria-label="More"
          className="shell flex flex-wrap gap-x-6 gap-y-1 py-5"
        >
          {links.map(([href, name]) => (
            <Link
              key={href}
              href={href}
              prefetch={false}
              className="inline-flex min-h-9 items-center rounded-small text-muted-foreground underline-offset-4 hover:text-foreground hover:underline pointer-coarse:min-h-11"
            >
              {name}
            </Link>
          ))}
        </nav>
      </footer>
      <TabBar />
    </div>
  );
}
