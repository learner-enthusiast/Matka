import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { withReturnTo } from "./return-to";

/** Sends signed-out visitors through sign-in and back to this page. */
export async function requireSignIn(returnTo: string): Promise<void> {
  const { isAuthenticated } = await auth();
  if (!isAuthenticated) redirect(withReturnTo("/sign-in", returnTo));
}
