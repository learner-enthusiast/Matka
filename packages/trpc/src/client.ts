import { createTRPCClient, httpLink } from "@trpc/client";
import type { AppRouter } from "./server.js";
export type { AppRouter };
export function createClient(url: string) {
  return createTRPCClient<AppRouter>({ links: [httpLink({ url })] });
}
