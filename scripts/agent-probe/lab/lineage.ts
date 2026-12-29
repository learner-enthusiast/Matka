import { adapters } from "../../../packages/adapters/src/index.ts";
import {
  subagentsOf,
  toRunEvent,
} from "../../../packages/core/src/tracking/index.ts";
import type { HookRecord, Json } from "./bench.ts";

/**
 * Who started whom, as the agent itself told its hooks. IDs are replaced by
 * short names, and of the answers of tools only what names an agent is kept.
 */
export function lineage(records: HookRecord[]) {
  const names = new Map<string, string>();
  const name = (value: unknown, kind: string) => {
    if (typeof value !== "string" || !value) return undefined;
    const known = names.get(value) ?? `${kind}${String(names.size + 1)}`;
    names.set(value, known);
    return known;
  };
  const inside = (value: unknown): Json => {
    const text =
      typeof value === "string" ? value : JSON.stringify(value ?? "");
    const fields = [
      ...text.matchAll(
        /\\?"(\w*(?:agent|task|thread)\w*)\\?":\\?"([^"\\]+)/giu,
      ),
    ];
    return Object.fromEntries(
      fields
        .filter(([, key]) => !/prompt|description/iu.test(key ?? ""))
        .map(([, key = "", id = ""]) => [
          key,
          names.get(id) ?? id.slice(0, 40),
        ]),
    );
  };
  return records
    .filter(({ label }) => /subagent|tool|session|stop/iu.test(label))
    .map(({ label, payload = {} }) => {
      const row: Json = {
        label,
        session: name(payload["session_id"] ?? payload["sessionId"], "s"),
        agent: name(payload["agent_id"], "a"),
        type: payload["agent_type"],
        parent: name(payload["parent_agent_id"], "a"),
        tool: payload["tool_name"],
        answer: payload["tool_response"] ?? payload["tool_result"],
      };
      row["answer"] = row["answer"] ? inside(row["answer"]) : undefined;
      return Object.fromEntries(
        Object.entries(row).filter(([, value]) => value !== undefined),
      );
    });
}

/** What the shipped code makes of the same reports. */
export function understood(
  agent: "claude_code" | "codex" | "copilot",
  records: HookRecord[],
): Json {
  const rows = records.flatMap(({ label, payload }) => {
    const outcome = adapters[agent].normalize(label, payload);
    if (outcome.kind !== "observation" || !outcome.observation.event) return [];
    const { event, occurredAt: at } = outcome.observation;
    const entry = {
      v: 1,
      id: "",
      runId: "",
      seq: "1",
      occurredAt: at,
    } as const;
    return [
      {
        event: toRunEvent({ ...entry, event }, "working", undefined).event,
        at,
      },
    ];
  });
  const { items, ...rest } = subagentsOf(rows, true);
  const names = new Map(items.map(({ id }, n) => [id, `a${String(n + 1)}`]));
  return {
    ...rest,
    items: items.map(({ id, parent, kind, state, tools }) => ({
      ...{ id: names.get(id), kind, state, tools },
      parent: parent && parent !== "root" ? names.get(parent.id) : parent,
    })),
  };
}
