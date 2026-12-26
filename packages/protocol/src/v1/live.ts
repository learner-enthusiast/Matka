import { z } from "zod";
import { signalSchema } from "./dashboard.ts";
import { terminalPageSchema } from "./terminal.ts";

/**
 * The connection of an open page or app. A browser cannot send a header with
 * a WebSocket, so the page first gets a ticket over HTTPS. The ticket works
 * once and for seconds, and travels in the list of subprotocols, because
 * addresses end up in logs.
 */
export const LIVE_PROTOCOL = "matka.live.v1";
const TICKET_PREFIX = "matka.ticket.";
export const MAX_LIVE_BYTES = 1_024;

export const ticketSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/u);
export const ticketResponseSchema = z.object({
  ticket: ticketSchema,
  /** Send a new ticket on the open connection this often. */
  renewAfterMs: z.int().positive(),
});
export const liveProtocols = (ticket: string) => [
  LIVE_PROTOCOL,
  TICKET_PREFIX + ticket,
];
/** Undefined unless it is exactly what `liveProtocols` makes. */
export function readLiveProtocols(header: string | undefined) {
  const [name, second, ...more] = (header ?? "")
    .split(",")
    .map((s) => s.trim());
  if (
    name !== LIVE_PROTOCOL ||
    more.length ||
    !second?.startsWith(TICKET_PREFIX)
  )
    return undefined;
  return ticketSchema.safeParse(second.slice(TICKET_PREFIX.length)).data;
}

export const liveCloseCodes = {
  /** No new ticket came in time. Connect again with a fresh sign-in. */
  expired: 4401,
  invalid: 4400,
} as const;

/** What the page sends. */
export const liveRequestSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("renew"), ticket: ticketSchema }),
  /** Starts with the newest output, or with what follows `after`. */
  z.strictObject({
    type: z.literal("watch"),
    sessionId: z.uuid(),
    after: z.string().max(100).optional(),
  }),
  z.strictObject({ type: z.literal("unwatch"), sessionId: z.uuid() }),
]);
export type LiveRequest = z.infer<typeof liveRequestSchema>;

export const watchedPageSchema = z.object({
  /** Drop what is shown. This page does not continue it. */
  reset: z.boolean(),
  page: terminalPageSchema,
  /** Where to go on after a break, even when nothing was printed yet. */
  cursor: z.string(),
});
export type WatchedPage = z.infer<typeof watchedPageSchema>;
/** What the server sends. Newer servers may say more. */
export const liveMessageSchema = z.discriminatedUnion("type", [
  ...signalSchema.options,
  /** Proves that the connection still works. */
  z.object({ type: z.literal("alive") }),
  z.object({
    type: z.literal("terminal"),
    sessionId: z.uuid(),
    ...watchedPageSchema.shape,
  }),
  /** This session cannot be watched, or not any more. */
  z.object({ type: z.literal("unwatched"), sessionId: z.uuid() }),
]);
export type LiveMessage = z.infer<typeof liveMessageSchema>;
