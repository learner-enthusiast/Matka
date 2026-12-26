import type { ReactNode } from "react";
import Link from "next/link";
import { UserButton } from "@clerk/nextjs";
import {
  ACTIVITY_PATH,
  AGENTS_PATH,
  DEVICE_ACTIVATE_PATH,
  DEVICES_PATH,
  SESSIONS_PATH,
} from "@matka/protocol";
import { clerkEnabled } from "../lib/config";
import { Panel } from "./ui";

const pages = [
  [SESSIONS_PATH, "Sessions"],
  [ACTIVITY_PATH, "Activity"],
  [DEVICES_PATH, "Devices"],
  [AGENTS_PATH, "Connected agents"],
  [DEVICE_ACTIVATE_PATH, "Pair a machine"],
] as const;
const link =
  "inline-flex min-h-8 items-center rounded-small text-body text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring";

export function CenteredPage({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-background p-4 text-foreground">
      {children}
    </main>
  );
}

export function NotConfigured() {
  return (
    <CenteredPage>
      <Panel title="Sign-in is not configured">
        <p className="mt-2 text-body leading-5 text-muted-foreground">
          Add the Clerk keys described in docs/device-authentication.md, then
          restart the web app.
        </p>
      </Panel>
    </CenteredPage>
  );
}

/** Frame for signed-in pages, with navigation and Clerk's account menu. */
export function AccountPage({
  current,
  children,
}: {
  current?: string;
  children: ReactNode;
}) {
  if (!clerkEnabled) return <NotConfigured />;
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:p-4 focus:text-body"
      >
        Skip to content
      </a>
      <header className="flex min-h-14 items-center gap-x-4 border-b border-border px-4 py-2">
        <Link
          href="/"
          translate="no"
          className={link + " font-semibold text-foreground"}
        >
          Matka
        </Link>
        <nav aria-label="Main" className="flex flex-1 flex-wrap gap-x-4">
          {pages.map(([path, name]) => (
            <Link
              key={path}
              href={path}
              className={link + " aria-[current]:text-foreground"}
              aria-current={
                path === current
                  ? "page"
                  : current?.startsWith(path + "/")
                    ? "true"
                    : undefined
              }
            >
              {name}
            </Link>
          ))}
        </nav>
        <UserButton />
      </header>
      <main
        id="content"
        className="flex flex-1 flex-col items-center p-4 sm:pt-10"
      >
        {children}
      </main>
    </div>
  );
}
