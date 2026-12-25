import { ACTIVITY_PATH } from "@matka/protocol";
import { clerkEnabled } from "../../lib/config";
import { requireSignIn } from "../../lib/session";
import { AccountPage } from "../AccountPage";
import { Activity } from "./Activity";

export const metadata = { title: "Activity · Matka" };
export default async function ActivityPage() {
  if (clerkEnabled) await requireSignIn(ACTIVITY_PATH);
  return (
    <AccountPage current={ACTIVITY_PATH}>
      <Activity />
    </AccountPage>
  );
}
