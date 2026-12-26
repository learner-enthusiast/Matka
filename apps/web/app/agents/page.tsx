import { AGENTS_PATH } from "@matka/protocol";
import { clerkEnabled } from "../../lib/config";
import { requireSignIn } from "../../lib/session";
import { AccountPage } from "../AccountPage";
import { Agents } from "./Agents";

export const metadata = { title: "Connected agents · Matka" };
export default async function AgentsPage() {
  if (clerkEnabled) await requireSignIn(AGENTS_PATH);
  return (
    <AccountPage current={AGENTS_PATH}>
      <Agents />
    </AccountPage>
  );
}
