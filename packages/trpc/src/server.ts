import { health } from "@matka/services";
import { publicProcedure } from "./middleware/auth.middleware.ts";
import { deviceAuthRouter } from "./routers/auth.router.ts";
import { connectionRouter } from "./routers/connection.router.ts";
import { deviceRouter } from "./routers/device.router.ts";
import { interventionRouter } from "./routers/intervention.router.ts";
import { launchRouter } from "./routers/launch.router.ts";
import { messageRouter } from "./routers/message.router.ts";
import { sessionRouter } from "./routers/session.router.ts";
import { t } from "./trpc.ts";

export type { HumanServices, TrpcContext } from "./context.ts";

export const router = t.router({
  health: publicProcedure.query(health),
  deviceAuth: deviceAuthRouter,
  devices: deviceRouter,
  sessions: sessionRouter,
  interventions: interventionRouter,
  connections: connectionRouter,
  messages: messageRouter,
  launches: launchRouter,
});
export type AppRouter = typeof router;
