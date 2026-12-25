import { SESSIONS_PATH } from "@matka/protocol";
import { clerkEnabled } from "../../lib/config";
import { requireSignIn } from "../../lib/session";
import { AccountPage } from "../AccountPage";
import { Sessions } from "./Sessions";

export const metadata = { title: "Sessions · Matka" };
export default async function SessionsPage() {
  if (clerkEnabled) await requireSignIn(SESSIONS_PATH);
  return (
    <AccountPage current={SESSIONS_PATH}>
      <Sessions />
    </AccountPage>
  );
}
