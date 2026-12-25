import { initTRPC, type TRPCError } from "@trpc/server";
import type { TrpcContext } from "./context.ts";

const publicMessages: Partial<Record<TRPCError["code"], string>> = {
  BAD_REQUEST: "Invalid request",
  // Database and SDK errors can carry query text or parameters.
  INTERNAL_SERVER_ERROR: "Internal server error",
};

export const t = initTRPC.context<TrpcContext>().create({
  isDev: false,
  errorFormatter: ({ shape, error }) => ({
    ...shape,
    message: publicMessages[error.code] ?? shape.message,
  }),
});
