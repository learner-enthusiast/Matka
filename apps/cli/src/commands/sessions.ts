import { adapters } from "@matka/adapters";
import {
  MAX_LISTED_EVENTS,
  sessionSelectorSchema,
  type AgentKind,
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

const prefixes: Record<AgentKind, string> = {
  claude_code: "claude",
  codex: "codex",
};
export const daemonClient = (context: Context): DaemonClient =>
  context.daemon ?? createDaemonClient();

const failures: Record<ClientFailure, string> = {
  not_running:
    "The daemon is not running. Run matka daemon in another terminal.",
  no_answer: "The daemon did not answer. Restart matka daemon.",
  unsupported_version:
    "The daemon runs a different version of Matka. Restart matka daemon.",
  invalid_request: "The daemon did not accept the request.",
  too_large: "The daemon did not accept the request.",
  internal: "The daemon failed to handle the request.",
  not_found:
    "No such session. Run sessions to list them. If it was resumed since, choose it again.",
  ambiguous:
    "Several sessions match, so nothing was changed. Use the full ID, or put claude: or codex: in front.",
  not_live:
    "That session ended or has been silent for a while, so nothing was changed. Send it a prompt first.",
  not_tracked: "That session is not tracked.",
  limit_reached: "Too many sessions are tracked. Untrack one first.",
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
  const [, prefix, id] = /^(?:(claude|codex):)?(.+)$/u.exec(text) ?? [];
  const agent =
    prefix && (prefix === "codex" ? "codex" : ("claude_code" as const));
  return sessionSelectorSchema.safeParse({ id, ...(agent ? { agent } : {}) })
    .data;
}

/** A full selector for a session shown to the person choosing it. */
const exactly = ({ agent, sessionId, instanceId }: SessionView) =>
  `${prefixes[agent]}:${sessionId}@${instanceId}`;
function parseChoice(text: string): SessionSelector | undefined {
  const [, id, instanceId] = /^(.+)@([\da-f-]{36})$/u.exec(text) ?? [];
  const selector = parseSelector(id ?? text);
  return selector && instanceId ? { ...selector, instanceId } : selector;
}

const time = (iso: string) => iso.slice(11, 19);
const trackingWords = ({ tracking }: SessionView) =>
  tracking
    ? `${tracking.active ? "" : "was "}tracked, ${String(tracking.events)} ${tracking.events === 1 ? "event" : "events"}`
    : "not tracked";

const row = (session: SessionView) =>
  [
    `${prefixes[session.agent]}:${shortId(session.sessionId)}`,
    ...(session.project ? [session.project] : []),
    statusWords(session),
    trackingWords(session),
    `last seen ${time(session.lastSeenAt)} UTC`,
  ].join("  ");

export const listSessions = (context: Context) =>
  guarded(async () => {
    const { signal } = context;
    const { sessions } = await daemonClient(context).request(
      ...(["sessions", {}, { signal }] as const),
    );
    return {
      code: 0,
      message: sessions.length
        ? sessions.map(row).join("\n")
        : "No sessions seen yet. Sessions appear when their next hook runs.",
    };
  });

type Kind = "track" | "untrack" | "events";
const eligible: Record<Kind, (session: SessionView) => boolean> = {
  track: ({ status, stale, tracking }) =>
    status !== "ended" && !stale && !tracking?.active,
  untrack: ({ tracking }) => tracking !== null,
  events: ({ tracking }) => tracking !== null,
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
          message:
            kind === "track"
              ? "No open session to track. Send a prompt in the session first."
              : "No session is tracked.",
        };
  });
const titles: Record<Kind, string> = {
  track: "Track which session?",
  untrack: "Stop tracking which session?",
  events: "Show events of which session?",
};

/** Agents set these in the shells that their models use. */
const insideAgent = (env: NodeJS.ProcessEnv) =>
  Boolean(env["CLAUDECODE"] || env["CODEX_THREAD_ID"]);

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
  const selector = target && !rest.length ? parseChoice(target) : undefined;
  if (!selector) return { code: 1, message: `Usage: ${kind} <session>` };
  // A model must not opt a person in. This stops accidents, not attackers.
  if (kind === "track" && insideAgent(context.env ?? process.env))
    return {
      code: 1,
      message: `Run this in your own terminal, or type ${adapters.claude_code.command} start or ${adapters.codex.command} start in the session.`,
    };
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
    const message =
      kind === "track"
        ? `${changed ? "Tracking" : "Already tracking"} ${label}. Metadata only, kept on this machine.`
        : changed
          ? `Stopped tracking ${label} and deleted its events.`
          : `${label} was not tracked.`;
    return { code: 0, kind: changed ? "success" : "info", message };
  });
}
