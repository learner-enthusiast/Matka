import { createTRPCClient, httpLink, TRPCClientError } from "@trpc/client";
import type { AppRouter } from "./server.js";
export type { AppRouter };
export type MatkaClient = ReturnType<typeof createClient>;

/** `fresh` asks for a token that no cache has seen. */
export type GetToken = (fresh?: boolean) => Promise<string | null>;

/**
 * A token can run out on the way or while a computer sleeps. The server did
 * nothing with a refused request, so it is repeated once with a new token.
 */
const renewing =
  (getToken: GetToken, request: typeof fetch): typeof fetch =>
  async (input, init) => {
    const response = await request(input, init);
    const headers = new Headers(init?.headers);
    const refused = headers.get("Authorization");
    if (response.status !== 401 || !refused) return response;
    const token = await getToken(true).catch(() => null);
    if (!token || refused === `Bearer ${token}` || init?.signal?.aborted)
      return response;
    await response.body?.cancel();
    headers.set("Authorization", `Bearer ${token}`);
    return request(input, { ...init, headers });
  };

/**
 * `getToken` runs for every request, so short-lived session tokens stay fresh.
 * Tokens travel only in the Authorization header.
 */
export function createClient(
  url: string,
  getToken?: GetToken,
  options: { fetch?: typeof fetch } = {},
) {
  const request: typeof fetch = (...args) => (options.fetch ?? fetch)(...args);
  const send = getToken ? renewing(getToken, request) : request;
  return createTRPCClient<AppRouter>({
    links: [
      httpLink({
        url,
        // tRPC describes what it passes a little more loosely than `fetch`.
        fetch: (input, init) =>
          send(input, { ...init, signal: init?.signal ?? null }),
        async headers() {
          const token = await getToken?.();
          return token ? { Authorization: `Bearer ${token}` } : {};
        },
      }),
    ],
  });
}

/** The server's error code, or undefined when no valid answer arrived. */
export function errorCode(error: unknown): string | undefined {
  if (!(error instanceof TRPCClientError)) return undefined;
  const data: unknown = error.data;
  if (data && typeof data === "object" && "code" in data)
    return String(data.code);
  // The limit on requests answers before tRPC does, in a format of its own.
  const response: unknown = error.meta?.["response"];
  return response instanceof Response && response.status === 429
    ? "TOO_MANY_REQUESTS"
    : undefined;
}
