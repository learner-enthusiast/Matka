import type { SessionSummary } from "@matka/protocol";

export type SessionTone = "unknown" | "ask" | "fail" | "work" | "rest";

/** The look of a session in a list. Its words say the same. */
export const toneOf = (session: SessionSummary): SessionTone =>
  session.status === "ended" || session.tracking === "ended" || session.stale
    ? "unknown"
    : session.waiting > 0 || session.status === "waiting_for_input"
      ? "ask"
      : session.lastEvent?.type === "turn.failed"
        ? "fail"
        : session.status === "working"
          ? "work"
          : "rest";
