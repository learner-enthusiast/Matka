"use client";
import { Fragment, useMemo, type ReactNode } from "react";
import { useAuth } from "@clerk/nextjs";
import { createClient } from "@matka/trpc/client";
import type { Api } from "../lib/api";
import { trpcUrl } from "../lib/config";

/**
 * Waits for Clerk to activate the session. Just after sign-in the page is
 * already visible while getToken() still returns null. Content is keyed by
 * user, so switching accounts never carries state across.
 */
export function WithApi({ children }: { children: (api: Api) => ReactNode }) {
  const { getToken, userId } = useAuth();
  const api = useMemo(
    () => createClient(trpcUrl, () => getToken()),
    [getToken],
  );
  if (!userId)
    return (
      <p role="status" className="text-body text-muted-foreground">
        Loading…
      </p>
    );
  return <Fragment key={userId}>{children(api)}</Fragment>;
}
