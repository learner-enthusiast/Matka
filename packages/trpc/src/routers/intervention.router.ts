import {
  auditListInputSchema,
  auditPageSchema,
  decideInputSchema,
  decideOutputSchema,
  interventionInputSchema,
  interventionListInputSchema,
  interventionPageSchema,
  interventionViewSchema,
} from "@matka/protocol";
import { humanProcedure } from "../middleware/auth.middleware.ts";
import { t } from "../trpc.ts";

export const interventionRouter = t.router({
  list: humanProcedure
    .input(interventionListInputSchema)
    .output(interventionPageSchema)
    .query(({ ctx, input }) =>
      ctx.services.interventions.list(ctx.human.userId, input),
    ),
  get: humanProcedure
    .input(interventionInputSchema)
    .output(interventionViewSchema)
    .query(({ ctx, input }) =>
      ctx.services.interventions.get(ctx.human.userId, input.id),
    ),
  decide: humanProcedure
    .input(decideInputSchema)
    .output(decideOutputSchema)
    .mutation(({ ctx, input }) =>
      ctx.services.interventions.decide(ctx.human.userId, input),
    ),
  audit: humanProcedure
    .input(auditListInputSchema)
    .output(auditPageSchema)
    .query(({ ctx, input }) =>
      ctx.services.interventions.audit(ctx.human.userId, input),
    ),
});
