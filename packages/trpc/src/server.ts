import { initTRPC } from "@trpc/server";
import { health } from "@matka/services";
const t = initTRPC.create({ isDev: false });
export const router = t.router({ health: t.procedure.query(health) });
export type AppRouter = typeof router;
