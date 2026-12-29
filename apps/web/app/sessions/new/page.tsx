import { NEW_AGENT_PATH, SESSIONS_PATH } from "@matka/protocol";
import { clerkEnabled } from "../../../lib/config";
import { requireSignIn } from "../../../lib/session";
import { AccountPage } from "../../AccountPage";
import { NewAgent } from "./NewAgent";

export const metadata = { title: "New agent · Matka" };
export default async function NewAgentPage() {
  if (clerkEnabled) await requireSignIn(NEW_AGENT_PATH);
  return (
    <AccountPage current={SESSIONS_PATH}>
      <NewAgent />
    </AccountPage>
  );
}
