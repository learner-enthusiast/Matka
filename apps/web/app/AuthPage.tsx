import type { ReactNode } from "react";
import Link from "next/link";
import { Skeleton } from "@/components/ui/skeleton";
import { Brand, SkipLink } from "./Brand";
import { PotArt } from "./home/PotArt";
import { textLink } from "./look";
import { Panel } from "./ui";

/** Sign-in and sign-up, with what you are about to open beside it. */
export function AuthPage({
  children,
  title,
  text,
}: {
  children: ReactNode;
  title?: string;
  text?: string;
}) {
  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip bg-background text-foreground">
      <SkipLink />
      <header>
        <div className="shell flex h-16 items-center justify-between gap-4">
          <Brand />
          <Link
            href="/docs"
            className="inline-flex min-h-11 items-center rounded-small font-medium text-muted-foreground hover:text-foreground"
          >
            Docs
          </Link>
        </div>
      </header>
      <main
        id="content"
        tabIndex={-1}
        className="shell flex flex-1 items-center justify-center gap-20 pt-6 pb-16 outline-none"
      >
        {title && (
          <div className="hidden max-w-md flex-1 flex-col lg:flex">
            <p className="wide text-4xl leading-tight text-balance">{title}</p>
            <p className="mt-4 text-lg leading-7 text-muted-foreground">
              {text}
            </p>
            <PotArt className="mt-10 w-72" />
          </div>
        )}
        <div className="flex min-w-0 flex-col items-center">{children}</div>
      </main>
    </div>
  );
}

/** Stands where Clerk draws its form. */
export const AuthLoading = () => (
  <div className="w-[25rem] max-w-full rounded-panel border border-border bg-card p-8">
    <p role="status" className="sr-only">
      Loading…
    </p>
    <div aria-hidden className="flex flex-col items-center gap-6">
      <Skeleton className="h-6 w-44" />
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-4 w-40" />
    </div>
  </div>
);

export function NotConfigured() {
  return (
    <AuthPage>
      <Panel title="Sign-in is not configured">
        <p className="mt-3 text-body leading-6 text-muted-foreground">
          Add the Clerk keys described in docs/device-authentication.md, then
          restart the web app.
        </p>
        <p className="mt-5">
          <Link href="/docs/self-hosting" className={textLink}>
            How to run your own server
          </Link>
        </p>
      </Panel>
    </AuthPage>
  );
}
