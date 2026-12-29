import {
  activityInputSchema,
  activityPageSchema,
  eventListInputSchema,
  eventPageSchema,
  logSettingsSchema,
  sessionInputSchema,
  sessionListInputSchema,
  sessionPageSchema,
  sessionSummarySchema,
  subagentListSchema,
  terminalInputSchema,
  terminalPageSchema,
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
  /** The agents that its own agent started, as far as that says so. */
  subagents: humanProcedure
    .input(sessionInputSchema)
    .output(subagentListSchema)
    .query(({ ctx, input }) =>
      ctx.services.sessions.subagents(ctx.human.userId, input.sessionId),
    ),
  /** What the agents of all machines, or of one, did last. */
  activity: humanProcedure
    .input(activityInputSchema)
    .output(activityPageSchema)
    .query(({ ctx, input }) =>
      ctx.services.sessions.activity(ctx.human.userId, input),
    ),
  /** What a managed run printed, if its owner chose to send it. */
  terminal: humanProcedure
    .input(terminalInputSchema)
    .output(terminalPageSchema)
    .query(({ ctx, input }) =>
      ctx.services.terminal.read(ctx.human.userId, input),
    ),
  removeTerminal: humanProcedure
    .input(sessionInputSchema)
    .mutation(({ ctx, input }) =>
      ctx.services.terminal.remove(ctx.human.userId, input.sessionId),
    ),
  logSettings: humanProcedure
    .output(logSettingsSchema)
    .query(({ ctx }) => ctx.services.terminal.settings(ctx.human.userId)),
  setLogSettings: humanProcedure
    .input(logSettingsSchema)
    .output(logSettingsSchema)
    .mutation(({ ctx, input }) =>
      ctx.services.terminal.setSettings(ctx.human.userId, input),
    ),
});
