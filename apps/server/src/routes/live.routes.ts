import { paths } from "@matka/protocol";
import { Hono } from "hono";
import type { AuthRuntime } from "../auth.ts";
import { createLiveController } from "../controllers/live.controller.ts";
import { humanAuth } from "../middleware/human-auth.middleware.ts";
import { allowedOrigin, browserCors } from "../middleware/origin.middleware.ts";
import type { HumanEnv } from "../types.ts";

/** A signed-in page asks for the ticket that opens its connection. */
export function liveRoutes({ auth, tickets, webOrigins }: AuthRuntime) {
  const controller = createLiveController(tickets);
  return new Hono<HumanEnv>()
    .use(paths.liveTicket, browserCors(webOrigins))
    .use(paths.liveTicket, allowedOrigin(webOrigins))
    .post(paths.liveTicket, humanAuth(auth), controller.ticket);
}
