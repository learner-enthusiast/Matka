import type { AgentStatus, LifecycleEvent } from "@matka/protocol";

/**
 * The agent's state after an event. Says nothing about tracking.
 *
 * Only main-session events move it. A subagent may keep working while the
 * main session is idle, so its tools count only as an answered permission.
 */
export function nextStatus(
  current: AgentStatus,
  event: LifecycleEvent,
): AgentStatus {
  switch (event.type) {
    case "session.started":
      // Compaction restarts the context in the middle of a turn.
      return event.source === "compact" ? current : "idle";
    case "prompt.submitted":
      return "working";
    case "tool.started":
      return event.subagent && current !== "waiting_for_input"
        ? current
        : "working";
    case "tool.finished":
      // Never revives a turn that already completed or was interrupted.
      return current === "waiting_for_input" ||
        (current === "unknown" && !event.subagent)
        ? "working"
        : current;
    case "permission.requested":
      return "waiting_for_input";
    case "permission.answered":
      return current === "waiting_for_input" ? "working" : current;
    case "subagent.started":
    case "subagent.finished":
      return current;
    case "turn.completed":
      return "idle";
    case "turn.failed":
      // Cursor reports a turn that the person stopped a second time, as failed.
      return current === "interrupted" ? current : "failed";
    case "turn.interrupted":
      return "interrupted";
    case "session.ended":
      return "ended";
  }
}
