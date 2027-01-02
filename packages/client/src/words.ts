import { answersWhenHosted } from "@matka/protocol";
import type {
  AgentQuestion,
  AuditEntry,
  CancelReason,
  DecideOutput,
  InterventionRequest,
  InterventionState,
  RunEventBody,
  SessionAgent,
  SessionSummary,
  ToolCategory,
} from "@matka/protocol";

export const agentNames = {
  claude_code: "Claude Code",
  codex: "Codex",
  grok: "Grok Build",
  cursor: "Cursor CLI",
  copilot: "Copilot CLI",
  antigravity: "Antigravity CLI",
  gemini: "Gemini CLI",
} as const satisfies Record<SessionAgent, string>;
export const shortId = (id: string) => id.slice(-8);
export const sessionName = (session: {
  agent: keyof typeof agentNames;
  agentSessionId: string;
}) => `${agentNames[session.agent]} ${shortId(session.agentSessionId)}`;

const formats = {
  moment: new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }),
  second: new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "medium",
  }),
  time: new Intl.DateTimeFormat(undefined, { timeStyle: "medium" }),
};
type Unit = "second" | "minute" | "hour" | "day";
/** Hermes, which runs the phone app, has no RelativeTimeFormat. */
export function relative(
  value: number,
  unit: Unit,
  Format: typeof Intl.RelativeTimeFormat | undefined = Intl.RelativeTimeFormat,
): string {
  if (Format as unknown)
    return new Format(undefined, { numeric: "auto" }).format(value, unit);
  const size = Math.abs(value);
  if (size === 1 && unit === "day") return value < 0 ? "yesterday" : "tomorrow";
  const text = `${String(size)} ${unit}${size === 1 ? "" : "s"}`;
  return value < 0 ? `${text} ago` : `in ${text}`;
}
export const moment = (iso: string) => formats.moment.format(new Date(iso));
export const exactly = (iso: string) => formats.second.format(new Date(iso));
export const clock = (ms: number) => formats.time.format(ms);
export function ago(iso: string, now: number): string {
  const seconds = Math.round((Date.parse(iso) - now) / 1_000);
  const size = Math.abs(seconds);
  if (size < 10) return "just now";
  if (size < 60) return relative(seconds, "second");
  if (size < 3_600) return relative(Math.round(seconds / 60), "minute");
  if (size < 86_400) return relative(Math.round(seconds / 3_600), "hour");
  return relative(Math.round(seconds / 86_400), "day");
}
export function timeLeft(ms: number): string {
  const seconds = Math.ceil(ms / 1_000);
  if (seconds <= 0) return "Time ran out";
  if (seconds < 60) return `${String(seconds)} seconds left`;
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes)} ${minutes === 1 ? "minute" : "minutes"} left`;
}

export const statusWords: Record<SessionSummary["status"], string> = {
  working: "Working",
  waiting_for_input: "Waiting for input",
  idle: "Idle",
  ended: "Ended",
};
const endWords: Record<string, string> = {
  session_ended: "The session ended.",
  resumed:
    "It was resumed on the machine. It goes on here once it is tracked again.",
  untracked: "It was untracked on the machine.",
  unshared: "Sharing was stopped on the machine.",
  expired: "It was silent for too long.",
  daemon_stopped: "The Matka daemon stopped.",
  queue_full: "The machine was offline for too long.",
  storage_failed: "The machine could not store events.",
  access_revoked: "The machine's access was revoked.",
};
/** One honest sentence about what is known. */
export function sessionState(session: SessionSummary): string {
  if (session.status === "ended") return "Ended";
  if (session.tracking === "ended")
    return `No longer shared. ${endWords[session.endReason ?? ""] ?? ""}`.trim();
  if (session.stale)
    return `Unknown. Last known as ${statusWords[session.status].toLowerCase()}`;
  return statusWords[session.status];
}

export const machineWords = (session: SessionSummary) =>
  session.machine.revoked
    ? "access revoked"
    : session.machineConnected
      ? "connected"
      : "not connected";

const tools: Record<ToolCategory, string> = {
  shell: "a command",
  read: "a file read",
  edit: "a file change",
  search: "a search",
  web: "web access",
  agent: "a subagent",
  mcp: "a connected tool",
  other: "a tool",
};
export function eventWords(event: RunEventBody): string {
  const by = "subagent" in event ? " (subagent)" : "";
  switch (event.type) {
    case "tracking.started":
      return "Sharing started";
    case "tracking.resumed":
      return `Went on. Matka saw nothing since ${moment(event.since)}`;
    case "session.started":
      return event.source === "compact"
        ? "Conversation compacted"
        : `Session started (${event.source})`;
    case "prompt.submitted":
      return "Prompt sent";
    case "tool.started":
      return `Started ${tools[event.category]}${by}`;
    case "tool.finished":
      return `${event.failed ? "Failed" : "Finished"} ${tools[event.category]}${by}`;
    case "permission.requested":
      return `Asked for permission: ${tools[event.category]}${by}`;
    case "permission.answered":
      return "Was allowed to go on";
    case "subagent.started":
      return "Subagent started";
    case "subagent.finished":
      return "helper" in event
        ? "A helper of the agent itself ended"
        : "Subagent ended";
    case "turn.completed":
      return "Finished its turn";
    case "turn.failed":
      return "Turn failed";
    case "turn.interrupted":
      return "Interrupted";
    case "session.ended":
      return "Session ended";
  }
}

export function requestTitle(request: InterventionRequest): string {
  if (request.kind === "question") return "Asks a question";
  if (request.kind === "reply") return "Is idle and can take a message";
  if (request.kind === "prompt") return "Message to the agent";
  return {
    shell: "Wants to run a command",
    read: "Wants to read a file",
    edit: "Wants to change files",
    search: "Wants to search",
    web: "Wants to open an address",
    agent: "Wants to start a subagent",
    mcp: "Wants to use a connected tool",
    other: "Wants to use a tool",
  }[request.category];
}

const reasonWords: Record<CancelReason, string> = {
  answered_locally: "It was answered on the machine.",
  session_moved_on: "The session went on without it.",
  session_ended: "The session ended.",
  busy: "The session was working, or Matka could not reach it. Try again once it is idle.",
  sharing_ended: "The session is no longer shared.",
  remote_off: "Remote answers were turned off on the machine.",
  daemon_stopped: "The Matka daemon stopped.",
  receiver_gone: "The agent stopped waiting.",
  timed_out: "It took too long.",
  access_revoked: "The machine's access was revoked.",
};
export const reasonText = (reason: CancelReason | null) =>
  reason ? reasonWords[reason] : "";

/** What is known about an answer. Never more than that. */
export function stateWords(
  state: InterventionState,
  agent: string,
  reason: CancelReason | null = null,
): string {
  switch (state) {
    case "waiting":
      return "Waiting for your answer.";
    case "submitted":
      return "Saved. Waiting for the machine to connect.";
    case "sent":
      return "Sent to the machine. Waiting for it to confirm.";
    case "received":
      return `The machine has it and is passing it to ${agent}.`;
    case "handed_off":
      return `Passed to ${agent}. Follow the session to see what it does.`;
    case "uncertain":
      return `It may or may not have reached ${agent}, so it is not sent again. Check the session.`;
    case "not_delivered":
      return `It did not reach ${agent}. ${reasonText(reason)}`.trim();
    case "expired":
      return "Nobody answered in time. Answer on the machine instead.";
    case "cancelled":
      return `No answer is needed any more. ${reasonText(reason)}`.trim();
  }
}

const auditWords: Record<AuditEntry["action"], string> = {
  requested: "Asked",
  answered: "You answered",
  delivery_attempted: "Sent to the machine",
  received: "Received by the machine",
  handed_off: "Passed to the agent",
  cancelled: "Closed without an answer",
  expired: "Expired",
  rejected: "Not passed to the agent",
  delivery_uncertain: "Unclear whether the agent got it",
};
/** An offer to an idle session was not asked by anybody. */
const offerWords: Partial<typeof auditWords> = {
  requested: "Possible, the session is idle",
  cancelled: "No longer possible",
  expired: "No longer possible",
  answered: "You sent it",
};
export const auditText = ({ kind, action, actor, command }: AuditEntry) =>
  (command ? `You ran /${command}` : undefined) ??
  (actor === "supervisor"
    ? `A connected agent ${kind === "reply" ? "sent it" : "answered"}`
    : undefined) ??
  (kind === "reply" ? offerWords[action] : undefined) ??
  auditWords[action];
export const kindWords: Record<AuditEntry["kind"], string> = {
  permission: "Permission",
  question: "Question",
  reply: "Message",
};

/** What to add when an answer did not simply count. */
export const decisionNotes: Record<DecideOutput["status"], string> = {
  recorded: "",
  repeated: "",
  already_answered:
    "This was answered before, and only the first answer counts. ",
  expired: "",
  cancelled: "",
  unavailable: "The session can no longer be reached. ",
};

/** What a message that the agent did not ask for does, and when. */
export function promptHelp({
  agent,
  status,
}: Pick<SessionSummary, "agent" | "status">): string {
  const name = agentNames[agent];
  const working = status === "working" || status === "waiting_for_input";
  const isHosted = answersWhenHosted(agent);
  const when =
    agent === "codex" || isHosted
      ? working
        ? isHosted
          ? "It gets this once its turn is over."
          : "It joins the turn that is running."
        : "It starts a new turn."
      : working
        ? "Claude gets it after its next tool or at the end of its turn."
        : "Claude is not working now. It gets this once it works again, or not at all after an hour.";
  return `${name} did not ask for this. ${when} It approves nothing.`;
}
/** Which agent exactly gets it, and what may delay it. */
export function promptTarget(session: SessionSummary): string {
  const to = `To ${sessionName(session)} on ${session.machine.name}.`;
  return session.machineConnected
    ? to
    : `${to} The machine is not connected, so the message waits until it is back, for an hour at most.`;
}
export const promptRefused = ({ agent }: Pick<SessionSummary, "agent">) =>
  "This session takes no messages. To allow them, run “matka-cli remote <session> --prompts” on its machine." +
  (agent === "codex"
    ? " If Codex was started from here, stop it and resume it first."
    : "");
/** Why a message was not taken, when the person should send it again. */
export const promptNotes: Partial<Record<DecideOutput["status"], string>> = {
  already_answered: "Another message was sent just before. Send yours again.",
  expired: "It was too late for this one. Send it again.",
  cancelled: "The session does not take messages any more.",
  unavailable: "The session does not take messages any more.",
};

/** Why a message cannot be sent, or nothing. */
export function messageProblem(text: string): string {
  if (!text.trim()) return "Write a message first.";
  return /^\s*[$/]matka\b/iu.test(text)
    ? "Matka's own commands work only in the session itself."
    : "";
}

const separator = ", ";
/** The options that an answer names. */
export const chosen = (text: string, multiple: boolean) =>
  multiple ? text.split(separator) : [text];
/** The answer after an option was turned on or off. */
export function choose(
  { options, multiple }: AgentQuestion,
  text: string,
  label: string,
  on: boolean,
): string {
  if (!multiple) return label;
  const parts = chosen(text, multiple);
  return options
    .map((option) => option.label)
    .filter((one) => (one === label ? on : parts.includes(one)))
    .join(separator);
}

const systems: Record<string, string> = {
  Darwin: "macOS",
  Windows_NT: "Windows",
};
export const osName = (os: string) => systems[os] ?? os;
