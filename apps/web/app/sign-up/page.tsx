import { SignUp } from "@clerk/nextjs";
import { clerkEnabled } from "../../lib/config";
import { safeReturnTo, withReturnTo } from "../../lib/return-to";
import { CenteredPage, NotConfigured } from "../AccountPage";

export default async function SignUpPage({
  searchParams,
}: PageProps<"/sign-up">) {
  if (!clerkEnabled) return <NotConfigured />;
  const returnTo = safeReturnTo((await searchParams)["return_to"]);
  return (
    <CenteredPage>
      <SignUp
        routing="hash"
        signInUrl={withReturnTo("/sign-in", returnTo)}
        forceRedirectUrl={returnTo}
        signInForceRedirectUrl={returnTo}
      />
    </CenteredPage>
  );
}
