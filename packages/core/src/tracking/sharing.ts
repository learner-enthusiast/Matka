import type {
  AgentStatus,
  HookName,
  LifecycleEvent,
  RunEventBody,
  SessionEvent,
  ToolCategory,
} from "@matka/protocol";

/** Tools of Claude Code and Codex. A name that is not here becomes `other`. */
const categories = new Map<string, ToolCategory>(
  Object.entries({
    ...{ Bash: "shell", BashOutput: "shell", KillShell: "shell" },
    ...{ Read: "read", NotebookRead: "read" },
    ...{ Edit: "edit", MultiEdit: "edit", Write: "edit", NotebookEdit: "edit" },
    ...{ apply_patch: "edit" },
    ...{ Glob: "search", Grep: "search", LS: "search", ToolSearch: "search" },
    ...{ WebFetch: "web", WebSearch: "web" },
    ...{ Agent: "agent", Task: "agent", spawn_agent: "agent" },
    ...{ mcp: "mcp" },
  } as const),
);

function toBody(event: LifecycleEvent): RunEventBody {
  if (!("tool" in event)) return event;
  const { tool, ...rest } = event;
  return { ...rest, category: categories.get(tool) ?? "other" };
}

/**
 * The only way for a local event to become one that leaves the machine. IDs
 * and the sequence belong to the shared run, so the outbox adds them.
 */
export const toRunEvent = (
  { id, occurredAt, event }: SessionEvent,
  status: AgentStatus,
  hook: HookName | undefined,
) => ({
  id,
  occurredAt,
  ...(hook ? { hook } : {}),
  // A late end does not describe the session as it is now.
  status,
  event: toBody(event),
});
