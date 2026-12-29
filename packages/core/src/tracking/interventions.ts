import {
  fits,
  type CancelReason,
  type InterventionDecision,
  type InterventionRequest,
  type LifecycleEvent,
} from "@matka/protocol";

/**
 * `open`: an answer is possible. `held`: a message is here and waits for a
 * moment at which the agent can take it. `delivering`: the answer is on its
 * way to the agent, so nothing else may be. Everything else is final and
 * forgotten.
 */
type Entry = {
  id: string;
  /** The local tracking run. An answer never crosses into another one. */
  runId: string;
  request: InterventionRequest;
  toolKey: string | undefined;
  state: "open" | "held" | "delivering";
};
export type Verdict =
  /** The only case in which an answer may go to the agent. */
  | "deliver"
  /** Only after `begin`, since nobody waits for it right now. */
  | "hold"
  | "duplicate"
  /** Not known, closed already, or for another run. */
  | "unknown"
  /** It does not answer what was asked. */
  | "unfit";

/** Final IDs that are remembered to recognize late or repeated answers. */
const REMEMBERED = 1_000;

/**
 * Which questions of which runs can still be answered. Pure state: the first
 * terminal transition wins, and each question gets at most one answer.
 */
export class InterventionBook {
  private readonly entries = new Map<string, Entry>();
  private readonly settled = new Set<string>();

  /** Questions, or places for messages that nobody asked for. */
  count(kind: "asked" | "prompt") {
    return [...this.entries.values()].filter(
      ({ request }) => (request.kind === "prompt") === (kind === "prompt"),
    ).length;
  }
  /** Questions that still need an answer. */
  open(): string[] {
    return [...this.entries.values()]
      .filter(({ state }) => state === "open")
      .map(({ id }) => id);
  }
  has(id: string) {
    return this.entries.has(id);
  }
  /** Questions of one run that have no final outcome yet. */
  of(runId: string) {
    return [...this.entries.values()].filter((entry) => entry.runId === runId);
  }

  add(entry: Omit<Entry, "state">): boolean {
    const { id } = entry;
    if (this.entries.has(id) || this.settled.has(id)) return false;
    this.entries.set(id, { ...entry, state: "open" });
    return true;
  }

  decide(id: string, runId: string, decision: InterventionDecision): Verdict {
    const entry = this.entries.get(id);
    if (!entry) return this.settled.has(id) ? "duplicate" : "unknown";
    if (entry.runId !== runId) return "unknown";
    if (entry.state !== "open") return "duplicate";
    if (!fits(entry.request, decision)) return "unfit";
    if (decision.kind === "prompt" || decision.kind === "command") {
      entry.state = "held";
      return "hold";
    }
    entry.state = "delivering";
    return "deliver";
  }

  /** The agent is about to be given a held message. */
  begin(id: string): boolean {
    const entry = this.entries.get(id);
    if (entry?.state !== "held") return false;
    entry.state = "delivering";
    return true;
  }
  /** The agent certainly did not get it, so it may be tried again. */
  postpone(id: string): boolean {
    const entry = this.entries.get(id);
    if (entry?.state !== "delivering" || entry.request.kind !== "prompt")
      return false;
    entry.state = "held";
    return true;
  }

  /** The delivery finished, whatever came of it. False if it already had. */
  finish(id: string): boolean {
    if (this.entries.get(id)?.state !== "delivering") return false;
    this.forget(id);
    return true;
  }

  /** No answer is needed or possible any more. An answer on its way stays. */
  close(id: string): boolean {
    const state = this.entries.get(id)?.state;
    if (state !== "open" && state !== "held") return false;
    this.forget(id);
    return true;
  }

  /** What an event of the run says about its open questions. */
  settledBy(
    runId: string,
    event: LifecycleEvent,
    toolKey: string | undefined,
  ): { id: string; reason: CancelReason }[] {
    const entries = this.of(runId);
    // Nothing that the session does settles a message to it, except its end.
    const open = entries.filter(
      ({ state, request }) => state === "open" && request.kind !== "prompt",
    );
    const all = (reason: CancelReason, only = open) =>
      only.map(({ id }) => ({ id, reason }));
    const asked = open.filter(({ request }) => request.kind !== "reply");
    switch (event.type) {
      case "prompt.submitted":
        return [
          ...all("session_moved_on", asked),
          ...all(
            "answered_locally",
            open.filter(({ request }) => request.kind === "reply"),
          ),
        ];
      case "session.started":
      case "turn.completed":
      case "turn.failed":
      case "turn.interrupted":
        return all("session_moved_on", asked);
      case "session.ended":
        return all(
          "session_ended",
          entries.filter(({ state }) => state !== "delivering"),
        );
      case "tool.finished": {
        // Several calls can be equal. One result settles one of them.
        const match = asked.find((entry) => entry.toolKey === toolKey);
        return toolKey && match
          ? [{ id: match.id, reason: "answered_locally" }]
          : [];
      }
      default:
        return [];
    }
  }

  private forget(id: string) {
    this.entries.delete(id);
    this.settled.add(id);
    for (const old of this.settled) {
      if (this.settled.size <= REMEMBERED) break;
      this.settled.delete(old);
    }
  }
}
