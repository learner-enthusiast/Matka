import {
  eventListInputSchema,
  eventPageSchema,
  sessionInputSchema,
  sessionListInputSchema,
  sessionPageSchema,
  sessionSummarySchema,
} from "@matka/protocol";
import { humanProcedure } from "../middleware/auth.middleware.ts";
import { t } from "../trpc.ts";

export const sessionRouter = t.router({
  list: humanProcedure
    .input(sessionListInputSchema)
    .output(sessionPageSchema)
    .query(({ ctx, input }) =>
      ctx.services.sessions.list(ctx.human.userId, input),
    ),
  get: humanProcedure
    .input(sessionInputSchema)
    .output(sessionSummarySchema)
    .query(({ ctx, input }) =>
      ctx.services.sessions.get(ctx.human.userId, input.sessionId),
    ),
  events: humanProcedure
    .input(eventListInputSchema)
    .output(eventPageSchema)
    .query(({ ctx, input }) =>
      ctx.services.sessions.events(ctx.human.userId, input),
    ),
});
