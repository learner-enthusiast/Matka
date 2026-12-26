import { useClerk, useUser } from "@clerk/expo";
import { reloadAppAsync } from "expo";
import { within } from "../../../lib/api";
import { config } from "../../../lib/config";
import { useLive } from "../../../lib/live";
import { eraseTokens } from "../../../lib/token-cache";
import { Account } from "../../../screens/Account";

const SIGN_OUT_MS = 8_000;

export default function AccountRoute() {
  const clerk = useClerk();
  const { user } = useUser();
  const { drafts } = useLive();
  const signOut = () => within(SIGN_OUT_MS, clerk.signOut());
  return (
    <Account
      email={user?.primaryEmailAddress?.emailAddress ?? "Unknown"}
      origin={typeof config === "string" ? "" : config.origin}
      signOut={signOut}
      erase={async () => {
        drafts.clear();
        await signOut().catch(() => undefined);
        await eraseTokens();
        // Clerk also keeps the session in memory, which only a restart ends.
        await reloadAppAsync();
      }}
    />
  );
}
