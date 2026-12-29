import type {
  SessionSummary,
  Subagent,
  SubagentCoverage,
  SubagentList,
  ToolCategory,
} from "@matka/protocol";
import { agentNames } from "./words.ts";

/** One subagent with those that it started, as deep as its agent said. */
export type SubagentNode = {
  item: Subagent;
  /** Counted in the order in which they were seen first. */
  number: number;
  children: SubagentNode[];
};
export type SubagentTree = {
  /** Those of the session itself. */
  own: SubagentNode[];
  /** Nobody said who started these. */
  loose: SubagentNode[];
};

/** Only what the list says connects them. It never contains a circle. */
export function subagentTree({ items }: SubagentList): SubagentTree {
  const nodes = new Map(
    items.map((item, index): [string, SubagentNode] => [
      item.id,
      { item, number: index + 1, children: [] },
    ]),
  );
  const tree: SubagentTree = { own: [], loose: [] };
  for (const node of nodes.values()) {
    const { parent } = node.item;
    const place =
      parent === "root"
        ? tree.own
        : parent
          ? nodes.get(parent.id)?.children
          : undefined;
    (place ?? tree.loose).push(node);
  }
  return tree;
}

export const subagentName = ({ number, item }: SubagentNode) =>
  `Subagent ${String(number)}${item.kind ? ` (${item.kind})` : ""}`;

export const subagentStates: Record<Subagent["state"], string> = {
  working: "Working",
  // Whether it did what it should is not reported.
  finished: "Ended",
  unknown: "End not reported",
};

const toolWords: Record<ToolCategory, [one: string, more: string]> = {
  shell: ["command", "commands"],
  read: ["file read", "file reads"],
  edit: ["file change", "file changes"],
  search: ["search", "searches"],
  web: ["web access", "web accesses"],
  agent: ["subagent", "subagents"],
  mcp: ["use of a connected tool", "uses of connected tools"],
  other: ["other tool", "other tools"],
};
export const subagentTools = ({ tools }: Subagent) =>
  tools
    .map(
      ({ category, count }) =>
        `${String(count)} ${toolWords[category][count === 1 ? 0 : 1]}`,
    )
    .join(", ");

const coverage: Record<SubagentCoverage, (agent: string) => string> = {
  nested: (agent) =>
    `${agent} reports each one, who started it and which kinds of tools it used.`,
  direct: (agent) =>
    `${agent} reports those that the session started. What they do and which subagents they start is not reported.`,
  flat: (agent) =>
    `${agent} reports each one, but not whether the session or another subagent started it.`,
  none: (agent) =>
    `${agent} reports nothing about its subagents, so Matka cannot say whether there are any.`,
};
/** What the list can and cannot say, for the agent of this session. */
export const coverageText = (
  { agent }: Pick<SessionSummary, "agent">,
  list: SubagentList,
) => coverage[list.coverage](agentNames[agent]);

const times = (count: number, one: string, more: string) =>
  `${String(count)} ${count === 1 ? one : more}`;
/** What was reported but belongs to no subagent in the list. */
export function subagentNotes({ helpers, unclear, more }: SubagentList) {
  return [
    helpers
      ? `${times(helpers, "helper of the agent itself", "helpers of the agent itself")} also ended, for example for a side question. ${helpers === 1 ? "It is" : "They are"} not listed.`
      : "",
    unclear
      ? `${times(unclear, "more end was", "more ends were")} reported without a start. ${unclear === 1 ? "It" : "Each"} can belong to a subagent or to a helper of the agent itself.`
      : "",
    more ? "There were more than can be shown here." : "",
  ].filter(Boolean);
}
