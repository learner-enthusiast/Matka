import { AppError, isUnexpected } from "@matka/core";
import type { Logger } from "@matka/logger";
import { router, type TrpcContext } from "@matka/trpc/server";
import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import type { Context } from "hono";
import type { AuthRuntime } from "../auth.ts";
import { logUnexpected } from "../middleware/error.middleware.ts";
import type { AppEnv } from "../types.ts";
import { bearerToken } from "../utils/bearer-token.ts";

/** Hands the request to tRPC, which keeps its own envelope and error format. */
export const createTrpcController = (
  auth: AuthRuntime | undefined,
  logger: Logger,
) => ({
  handle: (c: Context<AppEnv>) =>
    fetchRequestHandler({
      endpoint: "/trpc",
      req: c.req.raw,
      router,
      allowBatching: false,
      createContext: (): TrpcContext => ({
        requestId: c.get("requestId"),
        authenticate: () =>
          auth?.auth.authenticateHuman(
            bearerToken(c.req.header("authorization")),
          ) ?? Promise.resolve({ kind: "anonymous" }),
        ...(auth ? { services: auth } : {}),
      }),
      onError({ error }) {
        const { cause } = error;
        const unexpected =
          cause instanceof AppError
            ? isUnexpected(cause)
            : error.code === "INTERNAL_SERVER_ERROR";
        if (unexpected) logUnexpected(logger, c, error);
      },
    }),
});
