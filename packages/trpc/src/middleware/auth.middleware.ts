import { AppError } from "@matka/core";
import type { HumanPrincipal } from "@matka/services/auth";
import { t } from "../trpc.ts";
import { mapErrors } from "./error.middleware.ts";

export const publicProcedure = t.procedure.use(mapErrors);

/** Requires a signed-in person. Device credentials are not accepted. */
export const humanProcedure = publicProcedure.use(async ({ ctx, next }) => {
  if (!ctx.services) throw new AppError("AUTH_UNAVAILABLE");
  const principal = await ctx.authenticate();
  if (principal.kind !== "human") throw new AppError("UNAUTHENTICATED");
  const human: HumanPrincipal = principal;
  return next({ ctx: { human, services: ctx.services } });
});
