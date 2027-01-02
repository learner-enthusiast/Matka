"use client";
import type { MouseEvent, ReactNode } from "react";
import Link from "next/link";
import { useAuth, useClerk, UserButton } from "@clerk/nextjs";
import { SESSIONS_PATH } from "@matka/protocol";
import { clerkEnabled } from "../../lib/config";

const look = {
  primary:
    "border border-transparent bg-primary text-primary-foreground hover:bg-primary-hover active:bg-primary-pressed",
  quiet: "text-foreground hover:bg-hover",
};
const shape =
  "inline-flex min-h-10 items-center justify-center rounded-control px-4 text-body font-medium whitespace-nowrap transition-colors duration-(--duration-controls) focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none";

type Props = {
  to: "/sign-in" | "/sign-up";
  variant: keyof typeof look;
  children: ReactNode;
};

/**
 * Opens Clerk's dialog over this page. It stays a link, so the full page opens
 * in a new tab, or if Clerk has not loaded.
 */
function DialogLink({ to, variant, children }: Props) {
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
    <Link href={to} onClick={open} className={`${shape} ${look[variant]}`}>
      {children}
    </Link>
  );
}

function AuthLink(props: Props) {
  if (clerkEnabled) return <DialogLink {...props} />;
  return (
    <Link href={props.to} className={`${shape} ${look[props.variant]}`}>
      {props.children}
    </Link>
  );
}

const SessionsLink = () => (
  <Link href={SESSIONS_PATH} className={`${shape} ${look.primary}`}>
    Your sessions
  </Link>
);

function SignedOutActions() {
  return (
    <>
      <AuthLink to="/sign-in" variant="quiet">
        Log in
      </AuthLink>
      <AuthLink to="/sign-up" variant="primary">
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
      <SessionsLink />
      <UserButton />
    </>
  );
}
/** The right side of the header. */
export const AccountActions = clerkEnabled ? KnownAccount : SignedOutActions;

const SignUp = () => (
  <AuthLink to="/sign-up" variant="primary">
    Create your account
  </AuthLink>
);
function KnownStart() {
  return useAuth().isSignedIn ? <SessionsLink /> : <SignUp />;
}
/** The main action of the page. */
export const Start = clerkEnabled ? KnownStart : SignUp;
