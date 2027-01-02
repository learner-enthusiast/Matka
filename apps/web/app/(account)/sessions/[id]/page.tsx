import { notFound } from "next/navigation";
import { SESSIONS_PATH } from "@matka/protocol";
import { clerkEnabled } from "@/lib/config";
import { requireSignIn } from "@/lib/session";
import { Session } from "@/app/sessions/[id]/Session";

export const metadata = { title: "Session" };
export default async function SessionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/u.test(id)) notFound();
  const path = `${SESSIONS_PATH}/${id}`;
  if (clerkEnabled) await requireSignIn(path);
  return <Session id={id} />;
}
