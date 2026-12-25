import { AppError } from "@matka/core";
import { humanProcedure } from "./auth.middleware.ts";

/** For every procedure that accepts a human code, to stop guessing. */
export const codeProcedure = humanProcedure.use(({ ctx, next }) => {
  if (!ctx.services.allowCodeAttempt(ctx.human.userId))
    throw new AppError("RATE_LIMITED");
  return next();
});
