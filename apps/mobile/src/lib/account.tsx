import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  type ReactNode,
} from "react";
import { SOON_MS, type Api } from "@matka/client";
import type { InterventionView } from "@matka/protocol";
import { createClient } from "@matka/trpc/client";
import { strictFetch, TOKEN_MS, within } from "./api";
import type { Config } from "./config";
import { LiveProvider, useResource, type Resource } from "./live";

type Questions = Resource<{ items: InterventionView[] }>;
type Account = { api: Api; questions: Questions };
const AccountContext = createContext<Account | undefined>(undefined);

/** Everything of one signed-in person. Mount it with that person as its key. */
export function AccountProvider({
  config,
  getToken,
  children,
  client,
}: {
  config: Config;
  getToken: (fresh?: boolean) => Promise<string | null>;
  children: ReactNode;
  /** Injected by tests. */
  client?: Api;
}) {
  const token = useCallback(
    (fresh = false) => within(TOKEN_MS, getToken(fresh)),
    [getToken],
  );
  const api = useMemo(
    () => client ?? createClient(config.trpcUrl, token, { fetch: strictFetch }),
    [client, config.trpcUrl, token],
  );
  return (
    <LiveProvider url={config.liveUrl} getToken={token}>
      <WithQuestions api={api}>{children}</WithQuestions>
    </LiveProvider>
  );
}

/** Read once for the whole app: the inbox, its count and each session. */
function WithQuestions({ api, children }: { api: Api; children: ReactNode }) {
  const questions = useResource(
    useCallback(
      (options: { signal: AbortSignal }) =>
        api.interventions.list.query({ limit: 100 }, options),
      [api],
    ),
    ({ type }) => type === "intervention",
    { gapMs: SOON_MS },
  );
  const { data, error, readAt, refresh } = questions;
  const account = useMemo(
    () => ({ api, questions: { data, error, readAt, refresh } }),
    [api, data, error, readAt, refresh],
  );
  return (
    <AccountContext.Provider value={account}>
      {children}
    </AccountContext.Provider>
  );
}

export function useAccount(): Account {
  const account = useContext(AccountContext);
  if (!account) throw new Error("AccountProvider is missing");
  return account;
}

/** An idle session blocks nobody, so it is not counted as waiting. */
export function sortQuestions(items: readonly InterventionView[]) {
  // Oldest first: it runs out first and has blocked its agent the longest.
  const all = [...items].reverse();
  return {
    blocking: all.filter(({ request }) => request.kind !== "reply"),
    idle: all.filter(({ request }) => request.kind === "reply"),
  };
}
