import type { ticketResponseSchema } from "@matka/protocol";
import type { LiveTickets } from "@matka/services/auth";
import type { Context } from "hono";
import type { z } from "zod";
import { liveLimits } from "../realtime/live-socket.ts";
import type { HumanEnv } from "../types.ts";

export const createLiveController = (tickets: LiveTickets) => ({
  ticket: (c: Context<HumanEnv>) =>
    c.json({
      ticket: tickets.issue(c.get("human").userId),
      renewAfterMs: liveLimits.renewMs,
    } satisfies z.infer<typeof ticketResponseSchema>),
});
