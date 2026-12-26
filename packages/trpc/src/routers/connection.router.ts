import {
  auditListInputSchema,
  connectionInputSchema,
  connectionListSchema,
  connectionViewSchema,
  createConnectionInputSchema,
  mcpAuditPageSchema,
  revokeConnectionOutputSchema,
  updateConnectionInputSchema,
} from "@matka/protocol";
import { humanProcedure } from "../middleware/auth.middleware.ts";
import { t } from "../trpc.ts";

/** Only people manage connections. No connection can change itself. */
export const connectionRouter = t.router({
  list: humanProcedure
    .output(connectionListSchema)
    .query(({ ctx }) => ctx.services.connections.list(ctx.human.userId)),
  create: humanProcedure
    .input(createConnectionInputSchema)
    .output(connectionViewSchema)
    .mutation(({ ctx, input }) =>
      ctx.services.connections.create(ctx.human.userId, input),
    ),
  update: humanProcedure
    .input(updateConnectionInputSchema)
    .output(connectionViewSchema)
    .mutation(({ ctx, input }) =>
      ctx.services.connections.update(ctx.human.userId, input),
    ),
  revoke: humanProcedure
    .input(connectionInputSchema)
    .output(revokeConnectionOutputSchema)
    .mutation(({ ctx, input }) =>
      ctx.services.connections.revoke(ctx.human.userId, input.connectionId),
    ),
  audit: humanProcedure
    .input(auditListInputSchema)
    .output(mcpAuditPageSchema)
    .query(({ ctx, input }) =>
      ctx.services.connections.audit(ctx.human.userId, input),
    ),
});
