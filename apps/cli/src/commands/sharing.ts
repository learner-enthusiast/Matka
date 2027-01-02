import type { SessionSelector, SyncStatus } from "@matka/protocol";
import { existsSync } from "node:fs";
import { z } from "zod";
import { removePolicy } from "../launch/policy.ts";
import { Store } from "../auth/store.ts";
import { DaemonError, type DaemonClient } from "../local/client.ts";
import { sessionLabel } from "../local/labels.ts";
import { Outbox, outboxPath } from "../sync/outbox.ts";
import type { Context, Result } from "./registry.ts";
import {
  daemonClient,
  guarded,
  parseChoice,
  refuseInsideAgent,
  usages,
} from "./sessions.ts";

const included =
  "Sent: agent, session ID, times, kinds of events, hook names, status, and tool groups such as shell or edit.";
const excluded =
  "Never sent: prompts, answers, commands, output, file names, paths, tool names or transcripts. Earlier events are not sent.";

export const share = (args: readonly string[], context: Context) =>
  guarded(async (): Promise<Result> => {
    const [target, flag, ...rest] = args;
    const selector = target && parseChoice(target);
    const [option, chosen, ...more] = rest;
    const run =
      option === "--into" ? z.uuid().safeParse(chosen).data : undefined;
    if (
      !selector ||
      (option && !run) ||
      more.length ||
      (flag !== undefined && flag !== "--yes")
    )
      return { code: 1, message: `Usage: ${usages.share}` };
    const refusal = refuseInsideAgent(context);
    if (refusal) return refusal;
    const { signal } = context;
    const account = await (context.store ?? new Store()).readCredentials();
    if (!account)
      return {
        code: 1,
        message: "This machine is not paired. Run login first.",
      };
    const client = daemonClient(context);
    if (flag !== "--yes") return ask(client, selector, target, account.server);
    const { server, deviceId } = account;
    const { session, changed, choose } = await client.request(
      "share",
      {
        ...{ selector, destination: { server, deviceId } },
        ...(run ? { run } : {}),
      },
      { signal },
    );
    if (choose) {
      const day = (iso: string) => iso.slice(0, 16).replace("T", " ") + " UTC";
      const options = choose.map(({ runId, startedAt, lastEventAt }) => ({
        label: `From ${day(startedAt)} to ${day(lastEventAt)}`,
        args: ["share", target, "--yes", "--into", runId],
      }));
      return {
        code: context.mode === "interactive" ? 0 : 1,
        message: [
          "Your dashboard already has this session, but it is not clear which history goes on. Nothing is shared yet. Choose one:",
          ...options.map(
            ({ label, args }) => `${label}: matka-cli ${args.join(" ")}`,
          ),
        ].join("\n"),
        choose: { title: "Which history goes on?", options },
      };
    }
    return {
      code: 0,
      kind: changed ? "success" : "info",
      message: [
        `${changed ? "Sharing" : "Already sharing"} ${sessionLabel(session)} with ${server} from now on.`,
        included,
        excluded,
        "Stop with unshare. Nobody can answer for you remotely unless you also run remote.",
      ].join("\n"),
    };
  });

/** Shows what sharing would do. Changes nothing. */
async function ask(
  client: DaemonClient,
  selector: SessionSelector,
  target: string,
  server: string,
): Promise<Result> {
  const { sessions } = await client.request("sessions", {});
  // The same rules as the daemon's, which decides again when confirmed.
  const matches = sessions.filter(
    ({ agent, sessionId, instanceId }) =>
      (!selector.agent || selector.agent === agent) &&
      (!selector.instanceId || selector.instanceId === instanceId) &&
      (sessionId === selector.id || sessionId.endsWith(selector.id)),
  );
  const [session] = matches;
  if (!session) throw new DaemonError("not_found");
  if (matches.length > 1) throw new DaemonError("ambiguous");
  if (!session.tracking?.active) throw new DaemonError("not_tracked");
  const detail = [
    `Session: ${sessionLabel(session)}, on this machine`,
    `Destination: ${server}, visible to the account that paired this machine`,
    included,
    excluded,
  ];
  return {
    code: 0,
    kind: "info",
    message: [
      ...detail,
      `Nothing is shared yet. To start: matka-cli share ${target} --yes`,
    ].join("\n"),
    choose: {
      title: "Share this session?",
      detail: detail.join("\n"),
      options: [
        { label: "Share from now on", args: ["share", target, "--yes"] },
      ],
    },
  };
}

/**
 * Deletes undelivered events before the credential goes away. Returns a
 * warning instead of failing, because logging out matters more.
 */
export async function withdrawAll(
  context: Context,
): Promise<string | undefined> {
  try {
    await daemonClient(context).request("withdraw", {});
    return undefined;
  } catch (error) {
    // A path that no daemon can use has no outbox either.
    if (!(error instanceof DaemonError)) return undefined;
    // A running daemon checks the credential before it sends anything.
    if (error.code !== "not_running") return undefined;
  }
  const { directory } = context.store ?? new Store();
  const path = outboxPath(directory);
  try {
    // Bound to the pairing anyway, but it names folders.
    await removePolicy(directory);
    if (!existsSync(path)) return undefined;
    const outbox = new Outbox(path);
    try {
      outbox.clear();
    } finally {
      outbox.close();
    }
    return undefined;
  } catch {
    return `Unsent events could not be deleted. Delete ${path} yourself.`;
  }
}

const problems: Record<NonNullable<SyncStatus["problem"]>, string> = {
  unreachable: "the server cannot be reached",
  rate_limited: "the server asked to wait",
  unavailable: "the server is not ready",
  unexpected: "the server's answer was not understood",
  unauthorized:
    "this machine's access was revoked or has expired. Run logout, then login",
  credentials: "this machine's credentials cannot be read. Run status",
  storage: "the file for unsent events cannot be used",
};
const plural = (count: number, word: string) =>
  `${String(count)} ${word}${count === 1 ? "" : "s"}`;

function age(iso: string, now: number) {
  const minutes = Math.floor((now - Date.parse(iso)) / 60_000);
  return minutes < 1
    ? "less than a minute"
    : minutes < 120
      ? plural(minutes, "minute")
      : plural(Math.floor(minutes / 60), "hour");
}

/** One line for status and doctor. Contains no token or session content. */
export function syncLine(sync: SyncStatus, now = Date.now()) {
  if (sync.state === "off") return "Sharing: off. Nothing is sent.";
  const words = {
    ready: "online",
    retrying: `offline, ${sync.problem ? problems[sync.problem] : "retrying"}. It will try again`,
    paused: `paused, ${sync.problem ? problems[sync.problem] : "stopped"}`,
  };
  const { shared, blocked, queued, oldestAt, lastAcknowledgedAt } = sync;
  return [
    `Sharing: ${words[sync.state]}. ${plural(shared, "session")} shared, ${plural(queued, "event")} waiting`,
    ...(oldestAt ? [`, the oldest for ${age(oldestAt, now)}`] : []),
    ".",
    ...(lastAcknowledgedAt
      ? [` Last confirmed ${lastAcknowledgedAt.slice(0, 19)}Z.`]
      : []),
    ...(blocked
      ? [
          ` ${plural(blocked, "session")} refused by the server and stopped. Share again to go on.`,
        ]
      : []),
  ].join("");
}
