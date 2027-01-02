import { AGENTS_PATH } from "@matka/protocol";
import { clerkEnabled } from "@/lib/config";
import { requireSignIn } from "@/lib/session";
import { Agents } from "@/app/agents/Agents";

export const metadata = { title: "Connected agents" };
export default async function AgentsPage() {
  if (clerkEnabled) await requireSignIn(AGENTS_PATH);
  return <Agents />;
}
