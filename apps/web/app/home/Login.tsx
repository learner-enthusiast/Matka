"use client";
import type { MouseEvent, ReactNode } from "react";
import Link from "next/link";
import { useAuth, useClerk, UserButton } from "@clerk/nextjs";
import { SESSIONS_PATH } from "@matka/protocol";
import { cn } from "cn";
import { buttonVariants } from "@/components/ui/button";
import { clerkEnabled } from "../../lib/config";

type Size = "default" | "lg";
type Props = {
  to: "/sign-in" | "/sign-up";
  quiet?: boolean;
  size?: Size;
  className?: string | undefined;
  children: ReactNode;
};
const look = ({
  quiet,
  size = "default",
  className,
}: Pick<Props, "quiet" | "size" | "className">) =>
  cn(buttonVariants({ variant: quiet ? "ghost" : "default", size }), className);

/**
 * Opens Clerk's dialog over this page. It stays a link, so the full page opens
 * in a new tab, or if Clerk has not loaded.
 */
function DialogLink({ to, children, ...rest }: Props) {
  const clerk = useClerk();
  function open(event: MouseEvent) {
    if (!clerk.loaded || event.metaKey || event.ctrlKey || event.shiftKey)
      return;
    event.preventDefault();
    const after = {
      forceRedirectUrl: SESSIONS_PATH,
      signInForceRedirectUrl: SESSIONS_PATH,
      signUpForceRedirectUrl: SESSIONS_PATH,
    };
    if (to === "/sign-in") clerk.openSignIn(after);
    else clerk.openSignUp(after);
  }
  return (
    <Link href={to} onClick={open} className={look(rest)}>
      {children}
    </Link>
  );
}

function AuthLink({ to, children, ...rest }: Props) {
  if (clerkEnabled)
    return (
      <DialogLink to={to} {...rest}>
        {children}
      </DialogLink>
    );
  return (
    <Link href={to} className={look(rest)}>
      {children}
    </Link>
  );
}

const SessionsLink = (rest: Pick<Props, "size" | "className">) => (
  <Link href={SESSIONS_PATH} className={look(rest)}>
    Your sessions
  </Link>
);

function SignedOutActions() {
  return (
    <>
      <AuthLink to="/sign-in" quiet className="px-3">
        Log in
      </AuthLink>
      <AuthLink to="/sign-up" className="max-sm:hidden">
        Sign up
      </AuthLink>
    </>
  );
}
function KnownAccount() {
  const { isSignedIn } = useAuth();
  if (!isSignedIn) return <SignedOutActions />;
  return (
    <>
      <SessionsLink className="max-sm:hidden" />
      <span className="grid size-10 place-items-center">
        <UserButton />
      </span>
    </>
  );
}
/** The right side of the header. */
export const AccountActions = clerkEnabled ? KnownAccount : SignedOutActions;

const SignUp = (rest: Pick<Props, "size" | "className">) => (
  <AuthLink to="/sign-up" {...rest}>
    Create your account
  </AuthLink>
);
function KnownStart(rest: Pick<Props, "size" | "className">) {
  return useAuth().isSignedIn ? (
    <SessionsLink {...rest} />
  ) : (
    <SignUp {...rest} />
  );
}
/** The main action of the page. */
export const Start = clerkEnabled ? KnownStart : SignUp;
