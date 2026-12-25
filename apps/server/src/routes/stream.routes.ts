import { paths } from "@matka/protocol";
import { Hono } from "hono";
import type { AuthRuntime } from "../auth.ts";
import { createStreamController } from "../controllers/stream.controller.ts";
import { humanAuth } from "../middleware/human-auth.middleware.ts";
import { allowedOrigin, browserCors } from "../middleware/origin.middleware.ts";
import type { HumanEnv } from "../types.ts";

/** The dashboard's live signals. The token travels in a header only. */
export function streamRoutes({ auth, signals, webOrigins }: AuthRuntime) {
  const controller = createStreamController(signals);
  return new Hono<HumanEnv>()
    .use(paths.stream, browserCors(webOrigins))
    .use(paths.stream, allowedOrigin(webOrigins))
    .get(paths.stream, humanAuth(auth), controller.stream);
}
