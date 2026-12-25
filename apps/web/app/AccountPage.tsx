import type { ReactNode } from "react";
import Link from "next/link";
import { UserButton } from "@clerk/nextjs";
import { DEVICE_ACTIVATE_PATH, DEVICES_PATH } from "@matka/protocol";
import { clerkEnabled } from "../lib/config";
import { Panel } from "./ui";

const link =
  "rounded-small text-body text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring";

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
export function AccountPage({ children }: { children: ReactNode }) {
  if (!clerkEnabled) return <NotConfigured />;
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <header className="flex min-h-14 items-center gap-4 border-b border-border px-4">
        <Link href="/" className={link + " font-semibold text-foreground"}>
          Matka
        </Link>
        <nav aria-label="Account" className="flex flex-1 gap-4">
          <Link href={DEVICES_PATH} className={link}>
            Devices
          </Link>
          <Link href={DEVICE_ACTIVATE_PATH} className={link}>
            Pair a machine
          </Link>
        </nav>
        <UserButton />
      </header>
      <main className="flex flex-1 flex-col items-center p-4 sm:pt-16">
        {children}
      </main>
    </div>
  );
}
