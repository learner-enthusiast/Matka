"use client";
import { Fragment, useCallback, useMemo, type ReactNode } from "react";
import { useAuth } from "@clerk/nextjs";
import { createClient } from "@matka/trpc/client";
import type { Api } from "@matka/client";
import { streamUrl, trpcUrl } from "../lib/config";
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
  const token = useCallback(() => getToken(), [getToken]);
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
  return live ? (
    <LiveProvider key={userId} url={streamUrl} getToken={token}>
      {children(api)}
    </LiveProvider>
  ) : (
    <Fragment key={userId}>{children(api)}</Fragment>
  );
}
