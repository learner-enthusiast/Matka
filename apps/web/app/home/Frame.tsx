import type { ReactNode } from "react";
import Link from "next/link";
import {
  ACTIVITY_PATH,
  AGENTS_PATH,
  DEVICE_ACTIVATE_PATH,
  DEVICES_PATH,
  SESSIONS_PATH,
} from "@matka/protocol";
import { Mark } from "@matka/welcome";
import Health from "../Health";
import { REPOSITORY } from "../../lib/site";
import { Search } from "../docs/Search";
import { AccountActions } from "./Login";
import { Menu } from "./Menu";

const link =
  "inline-flex min-h-8 items-center rounded-small text-body text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring";

const sections = [
  ["/#features", "What it does"],
  ["/docs", "Docs"],
  ["/downloads", "Downloads"],
  ["/#agents", "Agents"],
] as const;
const columns = [
  {
    title: "Learn",
    links: [
      ["/docs", "Introduction"],
      ["/docs/install", "Install"],
      ["/docs/setup", "Set up"],
      ["/docs/commands", "Commands"],
      ["/docs/troubleshooting", "Troubleshooting"],
    ],
  },
  {
    title: "Your account",
    links: [
      [SESSIONS_PATH, "Sessions"],
      [ACTIVITY_PATH, "Activity"],
      [DEVICES_PATH, "Devices"],
      [AGENTS_PATH, "Connected agents"],
      [DEVICE_ACTIVATE_PATH, "Pair a machine"],
    ],
  },
  {
    title: "Project",
    links: [
      ["/downloads", "Downloads"],
      ["/docs/privacy", "Privacy"],
      ["/llms.txt", "For AI agents"],
      [REPOSITORY, "Source code"],
      [`${REPOSITORY}/issues`, "Report a problem"],
    ],
  },
] as const;

function Brand() {
  return (
    <Link
      href="/"
      translate="no"
      className="inline-flex min-h-10 items-center gap-2 rounded-small text-heading font-semibold tracking-tight focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Mark className="h-6 w-6" cutout="stroke-background" />
      Matka
    </Link>
  );
}

/** Header and footer of the public pages. */
export function Frame({ children }: { children: ReactNode }) {
  return (
    <div className="public min-h-dvh bg-background text-foreground">
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:p-4 focus:text-body"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-20 border-b border-border bg-background">
        <div className="mx-auto flex min-h-16 max-w-7xl items-center gap-x-8 px-4 sm:px-6">
          <Brand />
          <nav aria-label="Main" className="hidden flex-1 gap-x-6 md:flex">
            {sections.map(([href, name]) => (
              <Link key={href} href={href} className={link}>
                {name}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <Search />
            <AccountActions />
            <Menu links={sections} />
          </div>
        </div>
      </header>
      <main id="content" className="bg-background">
        {children}
      </main>
      <footer className="border-t border-border">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:grid-cols-2 sm:px-6 lg:grid-cols-[2fr_1fr_1fr_1fr]">
          <div>
            <Brand />
            <p className="mt-2 mb-6 max-w-[36ch] text-body leading-5 text-muted-foreground">
              A matka is a clay pot that keeps water cool. This one keeps your
              agents&rsquo; questions until you answer.
            </p>
            <Health />
          </div>
          {columns.map(({ title, links }) => (
            <nav key={title} aria-label={title}>
              <h2 className="text-body font-medium">{title}</h2>
              <ul className="mt-2">
                {links.map(([href, name]) => (
                  <li key={href}>
                    <Link href={href} prefetch={false} className={link}>
                      {name}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
      </footer>
    </div>
  );
}
