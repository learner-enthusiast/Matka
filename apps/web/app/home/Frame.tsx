import type { ReactNode } from "react";
import Link from "next/link";
import {
  ACTIVITY_PATH,
  AGENTS_PATH,
  DEVICE_ACTIVATE_PATH,
  DEVICES_PATH,
  SESSIONS_PATH,
} from "@matka/protocol";
import { Brand, SkipLink } from "../Brand";
import Health from "../Health";
import { DASHBOARD_PATH, REPOSITORY } from "../../lib/site";
import { Search } from "../docs/Search";
import { AccountActions } from "./Login";
import { Menu } from "./Menu";

const sections = [
  ["/#features", "What it does"],
  ["/#agents", "Agents"],
  ["/docs", "Docs"],
  ["/downloads", "Downloads"],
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
      [DASHBOARD_PATH, "Dashboard"],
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

export function Footer() {
  return (
    <footer className="mt-auto bg-well">
      <div aria-hidden className="band text-border" />
      <div className="shell grid grid-cols-2 gap-x-6 gap-y-10 py-14 md:grid-cols-3 lg:grid-cols-[1.6fr_1fr_1fr_1fr] lg:py-20">
        <div className="col-span-full lg:col-span-1">
          <Brand />
          <p className="mt-3 mb-6 max-w-[38ch] leading-6 text-muted-foreground">
            A matka is a clay pot that keeps water cool. This one keeps your
            agents&rsquo; questions until you answer.
          </p>
          <Health />
        </div>
        {columns.map(({ title, links }) => (
          <nav key={title} aria-label={title}>
            <h2 className="text-body font-semibold">{title}</h2>
            <ul className="mt-2">
              {links.map(([href, name]) => (
                <li key={href}>
                  <Link
                    href={href}
                    prefetch={false}
                    className="inline-flex min-h-9 items-center rounded-small text-muted-foreground underline-offset-4 hover:text-foreground hover:underline pointer-coarse:min-h-11"
                  >
                    {name}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
    </footer>
  );
}

/** Header and footer of the public pages. */
export function Frame({
  current,
  children,
}: {
  /** The section this page belongs to. */
  current?: "/docs" | "/downloads";
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <SkipLink />
      <header className="sticky top-0 z-20 border-b border-border bg-background">
        <div className="shell flex h-16 items-center justify-between gap-2 lg:grid lg:grid-cols-[1fr_auto_1fr]">
          <Brand />
          <nav aria-label="Main" className="hidden h-full lg:flex">
            {sections.map(([href, name]) => (
              <Link
                key={href}
                href={href}
                aria-current={href === current ? "page" : undefined}
                className="relative inline-flex items-center px-4 font-medium text-muted-foreground transition-colors after:absolute after:inset-x-4 after:-bottom-px after:h-[3px] after:origin-left after:scale-x-0 after:bg-ask after:transition-transform after:duration-200 hover:text-foreground aria-[current]:text-foreground aria-[current]:after:scale-x-100"
              >
                {name}
              </Link>
            ))}
          </nav>
          <div className="flex items-center justify-end gap-1 sm:gap-2">
            <Search />
            <AccountActions />
            <Menu links={sections} current={current} />
          </div>
        </div>
      </header>
      <main
        id="content"
        tabIndex={-1}
        className="flex-1 bg-background outline-none"
      >
        {children}
      </main>
      <Footer />
    </div>
  );
}
