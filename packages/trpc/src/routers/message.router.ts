import {
  messageConsentInputSchema,
  messageConsentSchema,
  messageListInputSchema,
  messagePageSchema,
  sessionInputSchema,
} from "@matka/protocol";
import { humanProcedure } from "../middleware/auth.middleware.ts";
import { t } from "../trpc.ts";

export const messageRouter = t.router({
  list: humanProcedure
    .input(messageListInputSchema)
    .output(messagePageSchema)
    .query(({ ctx, input }) =>
      ctx.services.messages.list(ctx.human.userId, input),
    ),
  consent: humanProcedure
    .input(sessionInputSchema)
    .output(messageConsentSchema)
    .query(({ ctx, input }) =>
      ctx.services.messages.consent(ctx.human.userId, input.sessionId),
    ),
  setConsent: humanProcedure
    .input(messageConsentInputSchema)
    .output(messageConsentSchema)
    .mutation(({ ctx, input }) =>
      ctx.services.messages.setConsent(ctx.human.userId, input),
    ),
});
