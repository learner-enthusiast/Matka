import { SESSIONS_PATH } from "@matka/protocol";
import { clerkEnabled } from "@/lib/config";
import { requireSignIn } from "@/lib/session";
import { Sessions } from "@/app/sessions/Sessions";

export const metadata = { title: "Sessions" };
export default async function SessionsPage() {
  if (clerkEnabled) await requireSignIn(SESSIONS_PATH);
  return <Sessions />;
}
