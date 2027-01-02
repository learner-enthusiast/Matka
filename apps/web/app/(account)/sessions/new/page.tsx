import { NEW_AGENT_PATH } from "@matka/protocol";
import { clerkEnabled } from "@/lib/config";
import { requireSignIn } from "@/lib/session";
import { NewAgent } from "@/app/sessions/new/NewAgent";

export const metadata = { title: "New agent" };
export default async function NewAgentPage() {
  if (clerkEnabled) await requireSignIn(NEW_AGENT_PATH);
  return <NewAgent />;
}
