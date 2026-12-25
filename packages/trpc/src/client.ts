import {
  createTRPCClient,
  httpLink,
  TRPCClientError,
  type HTTPLinkOptions,
} from "@trpc/client";
import type { AnyRootTypes } from "@trpc/server/unstable-core-do-not-import";
import type { AppRouter } from "./server.js";
export type { AppRouter };
export type MatkaClient = ReturnType<typeof createClient>;

/**
 * `getToken` runs for every request, so short-lived session tokens stay fresh.
 * Tokens travel only in the Authorization header.
 */
export function createClient(
  url: string,
  getToken?: () => Promise<string | null>,
  options: Pick<HTTPLinkOptions<AnyRootTypes>, "fetch"> = {},
) {
  return createTRPCClient<AppRouter>({
    links: [
      httpLink({
        url,
        ...options,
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
