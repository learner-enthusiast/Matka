import {
  launchControlsSchema,
  launchIdInputSchema,
  launchInputSchema,
  launchListInputSchema,
  launchOutputSchema,
  launchPageSchema,
  launchTargetsSchema,
  launchViewSchema,
  sessionInputSchema,
} from "@matka/protocol";
import { humanProcedure } from "../middleware/auth.middleware.ts";
import { t } from "../trpc.ts";

export const launchRouter = t.router({
  targets: humanProcedure
    .output(launchTargetsSchema)
    .query(({ ctx }) => ctx.services.launches.targets(ctx.human.userId)),
  controls: humanProcedure
    .input(sessionInputSchema)
    .output(launchControlsSchema)
    .query(({ ctx, input }) =>
      ctx.services.launches.controls(ctx.human.userId, input.sessionId),
    ),
  list: humanProcedure
    .input(launchListInputSchema)
    .output(launchPageSchema)
    .query(({ ctx, input }) =>
      ctx.services.launches.list(ctx.human.userId, input),
    ),
  get: humanProcedure
    .input(launchIdInputSchema)
    .output(launchViewSchema)
    .query(({ ctx, input }) =>
      ctx.services.launches.get(ctx.human.userId, input.id),
    ),
  request: humanProcedure
    .input(launchInputSchema)
    .output(launchOutputSchema)
    .mutation(({ ctx, input }) =>
      ctx.services.launches.request(ctx.human.userId, input),
    ),
  cancel: humanProcedure
    .input(launchIdInputSchema)
    .output(launchViewSchema)
    .mutation(({ ctx, input }) =>
      ctx.services.launches.cancel(ctx.human.userId, input.id),
    ),
});
