import {
  decisionInputSchema,
  decisionOutputSchema,
  lookupInputSchema,
  lookupOutputSchema,
} from "@matka/protocol";
import { codeProcedure } from "../middleware/rate-limit.middleware.ts";
import { t } from "../trpc.ts";

export const deviceAuthRouter = t.router({
  // A mutation, so the human code is sent in a body and never in a URL.
  lookup: codeProcedure
    .input(lookupInputSchema)
    .output(lookupOutputSchema)
    .mutation(({ ctx, input }) =>
      ctx.services.deviceAuth.lookup(input.userCode),
    ),
  approve: codeProcedure
    .input(decisionInputSchema)
    .output(decisionOutputSchema)
    .mutation(({ ctx, input }) =>
      ctx.services.deviceAuth.decide(ctx.human.userId, input, "approved"),
    ),
  deny: codeProcedure
    .input(decisionInputSchema)
    .output(decisionOutputSchema)
    .mutation(({ ctx, input }) =>
      ctx.services.deviceAuth.decide(ctx.human.userId, input, "denied"),
    ),
});
