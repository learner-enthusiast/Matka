import {
  MAX_SUBAGENTS,
  type RunEventBody,
  type Subagent,
  type SubagentList,
  type ToolCategory,
} from "@matka/protocol";

/** One event of a session, oldest first. */
export type SubagentRow = { event: RunEventBody; at: string };
type Seen = {
  id: string;
  kind: Subagent["kind"];
  /** Everyone that is said to have started it. */
  parents: Set<string>;
  starts: number;
  ends: number;
  startedAt: string | null;
  finishedAt: string | null;
  lastEventAt: string;
  /** Started before the session itself began anew. */
  isBefore: boolean;
  /** Something else than an end was reported, so it is no helper. */
  isProven: boolean;
  tools: Map<ToolCategory, number>;
};
const ROOT = "";

/**
 * The agents that one session's agent started, and who started whom. Only the
 * agent's own words count: neither order, time nor names connect two of them.
 * A start and an end can arrive in either order, as each is a process of its
 * own, so they are counted.
 */
export function subagentsOf(
  rows: readonly SubagentRow[],
  /** Whether the session itself still goes on. */
  isLive: boolean,
): Omit<SubagentList, "coverage"> {
  const seen = new Map<string, Seen>();
  let [helpers, unclear] = [0, 0];
  let more = false;
  const find = (id: string, at: string): Seen | undefined => {
    const known = seen.get(id);
    if (known) {
      if (at > known.lastEventAt) known.lastEventAt = at;
      return known;
    }
    if (seen.size >= MAX_SUBAGENTS) {
      more = true;
      return undefined;
    }
    const one: Seen = {
      ...{ id, kind: null, parents: new Set(), starts: 0, ends: 0 },
      ...{ startedAt: null, finishedAt: null, lastEventAt: at },
      ...{ isBefore: false, isProven: false, tools: new Map() },
    };
    seen.set(id, one);
    return one;
  };
  for (const { event, at } of rows) {
    switch (event.type) {
      case "session.started":
        // Compaction goes on with the same agents.
        if (event.source !== "compact")
          for (const one of seen.values()) one.isBefore = true;
        break;
      case "tracking.resumed":
        for (const one of seen.values()) one.isBefore = true;
        break;
      case "subagent.started": {
        const one = event.id ? find(event.id, at) : undefined;
        if (!one) break;
        one.starts++;
        one.isProven = true;
        one.isBefore = false;
        one.startedAt ??= at;
        one.kind ??= event.kind ?? null;
        if (event.parent) one.parents.add(ROOT);
        break;
      }
      case "subagent.finished": {
        if (event.helper) {
          helpers++;
          break;
        }
        const one = event.id ? find(event.id, at) : undefined;
        if (!one) break;
        one.ends++;
        one.finishedAt = at;
        one.kind ??= event.kind ?? null;
        break;
      }
      default: {
        if (!("category" in event)) break;
        const caller = event.by ? find(event.by, at) : undefined;
        if (caller) {
          caller.isProven = true;
          if (event.type === "tool.started")
            caller.tools.set(
              event.category,
              (caller.tools.get(event.category) ?? 0) + 1,
            );
        }
        if (event.type !== "tool.finished" || !event.started) break;
        // Without knowing which subagent called, nobody is its parent.
        if (event.subagent && !event.by) break;
        const child = find(event.started, at);
        if (!child) break;
        child.isProven = true;
        child.parents.add(event.by ?? ROOT);
      }
    }
  }

  for (const one of [...seen.values()])
    if (!one.isProven) {
      seen.delete(one.id);
      unclear += one.ends;
    }
  const parentOf = ({ id, parents }: Seen): string | undefined => {
    const [parent] = parents;
    // Two different answers cannot both be true.
    return parents.size === 1 && parent !== id ? parent : undefined;
  };
  /** Whether going up from it ends at the session, or where nobody knows. */
  const isSound = (one: Seen) => {
    const passed = new Set<string>();
    for (let at: Seen | undefined = one; at;) {
      if (passed.has(at.id)) return false;
      passed.add(at.id);
      const parent = parentOf(at);
      at = parent ? seen.get(parent) : undefined;
    }
    return true;
  };
  const items = [...seen.values()].map((one): Subagent => {
    const parent = isSound(one) ? parentOf(one) : undefined;
    const isOver = one.ends > 0 && one.ends >= one.starts;
    return {
      ...{ id: one.id, kind: one.kind, starts: one.starts },
      parent:
        parent === ROOT
          ? "root"
          : parent !== undefined && seen.has(parent)
            ? { id: parent }
            : null,
      state: isOver
        ? "finished"
        : isLive && one.starts > 0 && !one.isBefore
          ? "working"
          : "unknown",
      startedAt: one.startedAt,
      finishedAt: isOver ? one.finishedAt : null,
      lastEventAt: one.lastEventAt,
      tools: [...one.tools].map(([category, count]) => ({ category, count })),
    };
  });
  return { items, helpers, unclear, more };
}
