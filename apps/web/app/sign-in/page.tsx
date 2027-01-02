import { SignIn } from "@clerk/nextjs";
import { clerkEnabled } from "../../lib/config";
import { safeReturnTo, withReturnTo } from "../../lib/return-to";
import { AuthLoading, AuthPage, NotConfigured } from "../AuthPage";

export const metadata = { title: "Log in" };
export default async function SignInPage({
  searchParams,
}: PageProps<"/sign-in">) {
  if (!clerkEnabled) return <NotConfigured />;
  const returnTo = safeReturnTo((await searchParams)["return_to"]);
  // Forced URLs win over any redirect_url a visitor was handed.
  return (
    <AuthPage
      title="Your agents may be waiting for you"
      text="See what they ask, and answer from here."
    >
      <SignIn
        routing="hash"
        fallback={<AuthLoading />}
        signUpUrl={withReturnTo("/sign-up", returnTo)}
        forceRedirectUrl={returnTo}
        signUpForceRedirectUrl={returnTo}
      />
    </AuthPage>
  );
}
