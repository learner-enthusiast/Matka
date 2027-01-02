import { SignUp } from "@clerk/nextjs";
import { clerkEnabled } from "../../lib/config";
import { safeReturnTo, withReturnTo } from "../../lib/return-to";
import { AuthLoading, AuthPage, NotConfigured } from "../AuthPage";

export const metadata = { title: "Sign up" };
export default async function SignUpPage({
  searchParams,
}: PageProps<"/sign-up">) {
  if (!clerkEnabled) return <NotConfigured />;
  const returnTo = safeReturnTo((await searchParams)["return_to"]);
  return (
    <AuthPage
      title="Answer your agents from anywhere"
      text="Create an account, then pair the machine that they run on. Nothing is shared until you say so."
    >
      <SignUp
        routing="hash"
        fallback={<AuthLoading />}
        signInUrl={withReturnTo("/sign-in", returnTo)}
        forceRedirectUrl={returnTo}
        signInForceRedirectUrl={returnTo}
      />
    </AuthPage>
  );
}
