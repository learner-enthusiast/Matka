import { adapters } from "@matka/adapters";
import {
  MAX_LISTED_EVENTS,
  sessionSelectorSchema,
  type LifecycleEvent,
  type SessionSelector,
  type SessionView,
} from "@matka/protocol";
import {
  createDaemonClient,
  DaemonError,
  type ClientFailure,
  type DaemonClient,
} from "../local/client.ts";
import { StorageError } from "../local/files.ts";
import { sessionLabel, shortId, statusWords } from "../local/labels.ts";
import type { Context, Result } from "./registry.ts";

const all = Object.values(adapters);
const words = all.map(({ launch }) => launch.word);
export const daemonClient = (context: Context): DaemonClient =>
  context.daemon ?? createDaemonClient();

const failures: Record<ClientFailure, string> = {
  not_running:
    "The daemon is not running. Run matka-cli daemon in another terminal, or matka-cli --detach.",
  no_answer: "The daemon did not answer. Restart matka-cli daemon.",
  unsupported_version:
    "The daemon runs a different version of Matka. Restart matka-cli daemon.",
  invalid_request: "The daemon did not accept the request.",
  too_large: "The daemon did not accept the request.",
  internal: "The daemon failed to handle the request.",
  not_found:
    "No such session. Run sessions to list them. If it was resumed since, choose it again.",
  ambiguous:
    "Several sessions match, so nothing was changed. Use the full ID, or put " +
    words.map((word) => `${word}:`).join(" or ") +
    " in front.",
  not_live:
    "That session ended or has been silent for a while, so nothing was changed. Send it a prompt first.",
  not_tracked: "That session is not tracked.",
  limit_reached: "Too many sessions are tracked. Untrack one first.",
  not_paired:
    "The daemon found no usable pairing. Run status, then login if needed.",
  destination_changed:
    "This machine was paired again in the meantime, so nothing is shared. Try again.",
  storage_failed:
    "Unsent events cannot be stored safely, so nothing is shared. Run doctor.",
  not_shared:
    "That session is not shared, so nothing was changed. Track and share it first.",
  unreachable:
    "The server could not confirm it, so nothing was changed. Check that it is running and try again.",
  in_use: "The daemon is in use, so nothing was changed.",
  not_kept: "The output of that run is not kept, so there is nothing to send.",
  still_sending:
    "Earlier output of this session is still kept to be sent, so nothing was changed. Try again once it arrived, or delete it with logs <run> unupload.",
  not_hosted:
    "This agent can be answered from elsewhere only if Matka starts it, so nothing was changed. Start one with matka-cli run <agent> --answers.",
  unavailable: "This version of Matka cannot do that yet.",
};

/** Turns every expected failure into its own safe message. */
export async function guarded(action: () => Promise<Result>): Promise<Result> {
  try {
    return await action();
  } catch (error) {
    if (error instanceof DaemonError)
      return { code: 1, message: failures[error.code] };
    if (error instanceof StorageError)
      return { code: 1, message: error.message };
    throw error;
  }
}

export function parseSelector(text: string): SessionSelector | undefined {
  const pattern = new RegExp(`^(?:(${words.join("|")}):)?(.+)$`, "u");
  const [, prefix, id] = pattern.exec(text) ?? [];
  const agent = all.find(({ launch }) => launch.word === prefix)?.agent;
  return sessionSelectorSchema.safeParse({ id, ...(agent ? { agent } : {}) })
    .data;
}

/** A full selector for a session shown to the person choosing it. */
const exactly = ({ agent, sessionId, instanceId }: SessionView) =>
  `${adapters[agent].launch.word}:${sessionId}@${instanceId}`;
export function parseChoice(text: string): SessionSelector | undefined {
  const [, id, instanceId] = /^(.+)@([\da-f-]{36})$/u.exec(text) ?? [];
  const selector = parseSelector(id ?? text);
  return selector && instanceId ? { ...selector, instanceId } : selector;
}

const time = (iso: string) => iso.slice(11, 19);
const trackingWords = ({ tracking }: SessionView) =>
  tracking
    ? `${tracking.active ? "" : "was "}tracked, ${String(tracking.events)} ${tracking.events === 1 ? "event" : "events"}`
    : "not tracked";

const sharingWords = ({ sharing, remote, prompts, commands }: SessionView) =>
  sharing
    ? [
        {
          active: "shared",
          closing: "sharing ended",
          blocked: "sharing refused by the server",
        }[sharing.state],
        ...(remote
          ? [
              commands
                ? "remote answers, messages and commands on"
                : prompts
                  ? "remote answers and messages on"
                  : "remote answers on",
            ]
          : []),
      ]
    : [];

const row = (session: SessionView) =>
  [
    `${adapters[session.agent].launch.word}:${shortId(session.sessionId)}`,
    ...(session.project ? [session.project] : []),
    statusWords(session),
    trackingWords(session),
    ...sharingWords(session),
    ...(session.managed ? [`run ${shortId(session.managed.runId)}`] : []),
    `last seen ${time(session.lastSeenAt)} UTC`,
  ].join("  ");

export const listSessions = (context: Context) =>
  guarded(async () => {
    const { signal } = context;
    const { allRuns, unidentified } = await import("./runs.ts");
    let sessions: SessionView[];
    try {
      ({ sessions } = await daemonClient(context).request(
        ...(["sessions", {}, { signal }] as const),
      ));
    } catch (error) {
      if (!(error instanceof DaemonError) || error.code !== "not_running")
        throw error;
      // Agents that Matka started go on without the daemon.
      const runs = await allRuns(context);
      if (!runs.length) throw error;
      return { code: 1, message: [...runs, failures.not_running].join("\n") };
    }
    const rows = [
      ...sessions.map(row),
      ...(await unidentified(sessions, context)),
    ];
    return {
      code: 0,
      message: rows.length
        ? rows.join("\n")
        : "No sessions seen yet. Sessions appear when their next hook runs.",
    };
  });

export type Kind =
  "track" | "untrack" | "events" | "share" | "unshare" | "remote" | "unremote";
const eligible: Record<Kind, (session: SessionView) => boolean> = {
  track: ({ status, stale, tracking }) =>
    status !== "ended" && !stale && !tracking?.active,
  untrack: ({ tracking }) => tracking !== null,
  events: ({ tracking }) => tracking !== null,
  share: ({ tracking, sharing }) =>
    tracking?.active === true && sharing?.state !== "active",
  unshare: ({ sharing }) =>
    sharing !== undefined &&
    (sharing.state !== "closing" || sharing.queued > 0),
  remote: ({ tracking, sharing, remote }) =>
    tracking?.active === true && sharing?.state === "active" && !remote,
  unremote: ({ remote }) => remote === true,
};

export const usages: Record<Kind, string> = {
  track: "track <session>",
  untrack: "untrack <session>",
  events: "events <session>",
  share: "share <session> [--yes]",
  unshare: "unshare <session>",
  remote: "remote <session> [--prompts [--commands]] [--yes]",
  unremote: "unremote <session>",
};

/** Interactive mode may choose from a list. Scripts must name the session. */
const choose = (kind: Kind, context: Context) =>
  guarded(async () => {
    const { signal } = context;
    const { sessions } = await daemonClient(context).request(
      ...(["sessions", {}, { signal }] as const),
    );
    const options = sessions.filter(eligible[kind]).map((session) => ({
      label: row(session),
      args: [kind, exactly(session)],
    }));
    return options.length
      ? { code: 0, message: "", choose: { title: titles[kind], options } }
      : {
          code: 0,
          kind: "info",
          message: {
            ...{
              track:
                "No open session to track. Send a prompt in the session first.",
              share: "No tracked session to share. Track one first.",
              unshare: "No session is shared.",
              remote: "No shared session to choose. Share one first.",
              unremote: "Remote answers are off for every session.",
            },
            ...{
              untrack: "No session is tracked.",
              events: "No session is tracked.",
            },
          }[kind],
        };
  });
const titles: Record<Kind, string> = {
  track: "Track which session?",
  untrack: "Stop tracking which session?",
  events: "Show events of which session?",
  share: "Share which session with your account?",
  unshare: "Stop sharing which session?",
  remote: "Answer questions of which session from the dashboard?",
  unremote: "Turn off remote answers for which session?",
};

const insideAgent = (env: NodeJS.ProcessEnv) =>
  all.some(({ launch }) => env[launch.shellMark]);

/** A model must not opt a person in. This stops accidents, not attackers. */
export const refuseInsideAgent = (context: Context): Result | undefined =>
  insideAgent(context.env ?? process.env)
    ? {
        code: 1,
        message: `Run this in your own terminal. To track a session locally, you can also type ${[...new Set(all.map(({ command }) => `${command} start`))].join(" or ")} in it.`,
      }
    : undefined;

const detail = (event: LifecycleEvent) =>
  [
    event.type,
    "source" in event ? event.source : "",
    "tool" in event ? event.tool : "",
    "failed" in event ? "failed" : "",
    "subagent" in event ? "subagent" : "",
  ]
    .filter(Boolean)
    .join(" ");

export async function sessionCommand(
  kind: Kind,
  args: readonly string[],
  context: Context,
): Promise<Result> {
  const [target, ...rest] = args;
  if (!target && context.mode === "interactive") return choose(kind, context);
  const allowed = { share: 3, remote: 2 }[kind as string] ?? 0;
  const selector =
    target && rest.length <= allowed ? parseChoice(target) : undefined;
  if (!selector) return { code: 1, message: `Usage: ${usages[kind]}` };
  if (kind === "share")
    return (await import("./sharing.ts")).share(args, context);
  if (kind === "remote")
    return (await import("./remote.ts")).remote(args, context);
  const refusal = kind === "track" && refuseInsideAgent(context);
  if (refusal) return refusal;
  const client = daemonClient(context);
  const options = { signal: context.signal };
  return guarded(async () => {
    if (kind === "events") {
      const { events } = await client.request(
        "events",
        { selector, limit: MAX_LISTED_EVENTS },
        options,
      );
      return {
        code: 0,
        message: events.length
          ? events
              .map(
                ({ seq, occurredAt, event }) =>
                  `${seq}  ${occurredAt}  ${detail(event)}`,
              )
              .join("\n")
          : "No events yet.",
      };
    }
    const { session, changed } = await client.request(
      kind,
      { selector },
      options,
    );
    const label = sessionLabel(session);
    if (kind === "unshare")
      return {
        code: 0,
        kind: changed ? "success" : "info",
        message: changed
          ? `Stopped sharing ${label} and deleted what was not sent. Events the server already has stay there. Local tracking goes on.`
          : `${label} is not shared.`,
      };
    if (kind === "unremote")
      return {
        code: 0,
        kind: changed ? "success" : "info",
        message: changed
          ? `Remote answers are off for ${label}. Open questions were closed. It is still shared.`
          : `Remote answers were off for ${label}.`,
      };
    const message =
      kind === "track"
        ? `${changed ? "Tracking" : "Already tracking"} ${label}. Metadata only, ${session.sharing?.state === "active" ? "and shared as before. Its history goes on in your dashboard" : "kept on this machine"}.`
        : changed
          ? `Stopped tracking ${label} and deleted its events.`
          : `${label} was not tracked.`;
    return { code: 0, kind: changed ? "success" : "info", message };
  });
}
