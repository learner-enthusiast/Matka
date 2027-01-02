import { clerkEnabled } from "@/lib/config";
import { requireSignIn } from "@/lib/session";
import { DASHBOARD_PATH } from "@/lib/site";
import { Dashboard } from "@/app/dashboard/Dashboard";
import { readView } from "@/app/dashboard/view";

export const metadata = { title: "Dashboard" };
export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const view = readView(await searchParams);
  if (clerkEnabled) await requireSignIn(DASHBOARD_PATH);
  return <Dashboard view={view} />;
}
