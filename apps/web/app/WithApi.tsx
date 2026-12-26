"use client";
import { Fragment, useCallback, useMemo, type ReactNode } from "react";
import { useAuth } from "@clerk/nextjs";
import { createClient } from "@matka/trpc/client";
import type { Api } from "@matka/client";
import { liveUrl, trpcUrl } from "../lib/config";
import { LiveProvider } from "./Live";

/**
 * Waits for Clerk to activate the session. Just after sign-in the page is
 * already visible while getToken() still returns null. Content is keyed by
 * user, so switching accounts never carries state across.
 */
export function WithApi({
  live = false,
  children,
}: {
  /** Listens for changes while the page is open. */
  live?: boolean;
  children: (api: Api) => ReactNode;
}) {
  const { getToken, userId } = useAuth();
  const token = useCallback(
    (fresh = false) => getToken({ skipCache: fresh }),
    [getToken],
  );
  const api = useMemo(() => createClient(trpcUrl, token), [token]);
  if (!userId)
    return (
      <p role="status" className="text-body text-muted-foreground">
        Loading…
      </p>
    );
  return live ? (
    <LiveProvider key={userId} url={liveUrl} getToken={token}>
      {children(api)}
    </LiveProvider>
  ) : (
    <Fragment key={userId}>{children(api)}</Fragment>
  );
}
