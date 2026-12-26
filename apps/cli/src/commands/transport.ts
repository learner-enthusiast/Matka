import type { LinkStatus } from "@matka/protocol";
import { DaemonError } from "../local/client.ts";
import type { Context, Result } from "./registry.ts";
import { daemonClient, guarded } from "./sessions.ts";

const reasons: Record<NonNullable<LinkStatus["reason"]>, string> = {
  unreachable: "the server cannot be reached",
  tls: "the server's certificate is not trusted",
  timeout: "the server did not answer in time",
  rate_limited: "the server asked to wait",
  unavailable: "the server is not ready",
  closed: "the server closed the connection",
  silent: "the server went silent",
  replaced: "another daemon uses the same pairing",
  invalid: "the two versions did not understand each other",
  unauthorized: "the server does not accept this machine",
  credentials: "the stored pairing cannot be read",
  expired: "this machine's access has expired",
};

/** Access is renewed weeks before. If it was not, someone should know. */
const WARN_MS = 14 * 86_400_000;
function ending({ accessUntil }: LinkStatus, now: number): string {
  if (!accessUntil || Date.parse(accessUntil) - now > WARN_MS) return "";
  return ` Access ends ${accessUntil.slice(0, 10)} and could not be renewed yet.`;
}

/** One line for status and doctor. It never contains the credential. */
export function linkLine(link: LinkStatus, now = Date.now()): string {
  const { state, server, reason, retryAt } = link;
  const why = reason ? `, ${reasons[reason]}` : "";
  const to = server ? ` to ${server}` : "";
  switch (state) {
    case "connected":
      return `Connection: online${to}.${ending(link, now)}`;
    case "connecting":
    case "syncing":
      return `Connection: connecting${to}${why}.`;
    case "waiting": {
      const seconds = retryAt
        ? Math.max(1, Math.ceil((Date.parse(retryAt) - now) / 1_000))
        : 1;
      return `Connection: offline${why}. Next try in ${String(seconds)} s.`;
    }
    case "unpaired":
      return `Connection: none, because this machine is not paired${why}.`;
    case "refused":
      return reason === "expired"
        ? "Connection: refused, because this machine's access has expired. Run logout and login to pair it again, then share your sessions again."
        : "Connection: refused. Run logout and login to pair this machine again.";
    case "outdated":
      return "Connection: none. The server is too old for this version of Matka.";
    case "stopped":
      return "Connection: stopped.";
  }
}

const time = (value: string | null) =>
  value ? `${value.slice(0, 19)}Z` : "not yet";

/** There is one kind of connection, so there is nothing to choose. */
export const transportStatus = (context: Context): Promise<Result> =>
  guarded(async () => {
    const { link, sync, logs } = await daemonClient(context).request(
      "status",
      {},
      { signal: context.signal },
    );
    return {
      code: ["refused", "outdated"].includes(link.state) ? 1 : 0,
      message: [
        linkLine(link),
        "Transport: one outgoing WebSocket (WSS), open while the daemon runs.",
        `Connected since: ${link.state === "connected" ? time(link.connectedAt) : "not connected"}`,
        `Last sign of the server: ${time(link.heardAt)}`,
        `Last command: ${time(link.commandAt)}`,
        `Last confirmed event: ${time(sync.lastAcknowledgedAt)}`,
        `Reconnected: ${String(link.reconnects)} times`,
        `Waiting: ${String(sync.queued)} events, ${String(logs.records)} pieces of terminal output, ${String(link.sending)} messages being sent`,
      ].join("\n"),
    };
  });

/** Tells a running daemon to look at the pairing again. It would do so later. */
export async function pairingChanged(context: Context): Promise<void> {
  try {
    await daemonClient(context).request("paired", {});
  } catch (error) {
    if (!(error instanceof DaemonError)) throw error;
  }
}
