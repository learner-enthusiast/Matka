import { SignIn } from "@clerk/nextjs";
import { clerkEnabled } from "../../lib/config";
import { safeReturnTo, withReturnTo } from "../../lib/return-to";
import { CenteredPage, NotConfigured } from "../AccountPage";

export default async function SignInPage({
  searchParams,
}: PageProps<"/sign-in">) {
  if (!clerkEnabled) return <NotConfigured />;
  const returnTo = safeReturnTo((await searchParams)["return_to"]);
  // Forced URLs win over any redirect_url a visitor was handed.
  return (
    <CenteredPage>
      <SignIn
        routing="hash"
        signUpUrl={withReturnTo("/sign-up", returnTo)}
        forceRedirectUrl={returnTo}
        signUpForceRedirectUrl={returnTo}
      />
    </CenteredPage>
  );
}
