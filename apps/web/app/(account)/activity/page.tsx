import { ACTIVITY_PATH } from "@matka/protocol";
import { clerkEnabled } from "@/lib/config";
import { requireSignIn } from "@/lib/session";
import { Activity } from "@/app/activity/Activity";
import { readView } from "@/app/activity/view";

export const metadata = { title: "Activity" };
export default async function ActivityPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const view = readView(await searchParams);
  if (clerkEnabled) await requireSignIn(ACTIVITY_PATH);
  return <Activity key={`${view.show} ${view.machine}`} view={view} />;
}
