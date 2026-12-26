import { ACTIVITY_PATH } from "@matka/protocol";
import { clerkEnabled } from "../../lib/config";
import { requireSignIn } from "../../lib/session";
import { AccountPage } from "../AccountPage";
import { Activity } from "./Activity";
import { readView } from "./view";

export const metadata = { title: "Activity · Matka" };
export default async function ActivityPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const view = readView(await searchParams);
  if (clerkEnabled) await requireSignIn(ACTIVITY_PATH);
  return (
    <AccountPage current={ACTIVITY_PATH}>
      <Activity key={`${view.show} ${view.machine}`} view={view} />
    </AccountPage>
  );
}
