import { adapters } from "@matka/adapters";
import type { AgentStatus, SessionView } from "@matka/protocol";

/** The part of a session ID that lists show and commands accept. */
export const shortId = (sessionId: string) => sessionId.slice(-8);
export const sessionLabel = ({ agent, sessionId }: SessionView) =>
  `${adapters[agent].name} session ${shortId(sessionId)}`;

const words: Record<AgentStatus, string> = {
  unknown: "unknown",
  idle: "idle",
  working: "working",
  waiting_for_input: "waiting for you",
  interrupted: "interrupted",
  failed: "turn failed",
  ended: "ended",
};
export const statusWords = ({
  status,
  stale,
}: Pick<SessionView, "status" | "stale">) =>
  words[status] + (stale ? ", no recent activity" : "");
