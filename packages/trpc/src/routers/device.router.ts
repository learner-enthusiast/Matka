import {
  deviceListSchema,
  revokeInputSchema,
  revokeOutputSchema,
} from "@matka/protocol";
import { humanProcedure } from "../middleware/auth.middleware.ts";
import { t } from "../trpc.ts";

export const deviceRouter = t.router({
  list: humanProcedure
    .output(deviceListSchema)
    .query(({ ctx }) => ctx.services.devices.list(ctx.human.userId)),
  revoke: humanProcedure
    .input(revokeInputSchema)
    .output(revokeOutputSchema)
    .mutation(async ({ ctx, input }) => {
      await ctx.services.devices.revoke(ctx.human.userId, input.deviceId);
      return { status: "revoked" as const };
    }),
});
