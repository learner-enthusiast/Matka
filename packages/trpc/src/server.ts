import { health } from "@matka/services";
import { publicProcedure } from "./middleware/auth.middleware.ts";
import { deviceAuthRouter } from "./routers/auth.router.ts";
import { deviceRouter } from "./routers/device.router.ts";
import { t } from "./trpc.ts";

export type { HumanServices, TrpcContext } from "./context.ts";

export const router = t.router({
  health: publicProcedure.query(health),
  deviceAuth: deviceAuthRouter,
  devices: deviceRouter,
});
export type AppRouter = typeof router;
