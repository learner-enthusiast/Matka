import type {
  AgentStatus,
  HookName,
  LifecycleEvent,
  RunEventBody,
  SessionEvent,
  ToolCategory,
} from "@matka/protocol";

/** Tools of all agents. A name that is not here becomes `other`. */
const categories = new Map<string, ToolCategory>(
  Object.entries({
    ...{ Bash: "shell", BashOutput: "shell", KillShell: "shell" },
    ...{ Read: "read", NotebookRead: "read" },
    ...{ Edit: "edit", MultiEdit: "edit", Write: "edit", NotebookEdit: "edit" },
    ...{ apply_patch: "edit" },
    ...{ Glob: "search", Grep: "search", LS: "search", ToolSearch: "search" },
    ...{ WebFetch: "web", WebSearch: "web" },
    ...{ Agent: "agent", Task: "agent", spawn_agent: "agent" },
    // Codex puts the group of the tool before its name.
    collaborationspawn_agent: "agent",
    ...{ mcp: "mcp" },
    // Several of the others use the same names.
    ...{ grep: "search", glob: "search", list_dir: "search" },
    ...{ grep_search: "search", read_file: "read", web_fetch: "web" },
    // Grok
    ...{ run_terminal_command: "shell", search_replace: "edit" },
    ...{ hashline_edit: "edit", write: "edit", web_search: "web" },
    spawn_subagent: "agent",
    // Cursor
    ...{ Shell: "shell", Delete: "edit", StrReplace: "edit" },
    ...{ EditNotebook: "edit", SemanticSearch: "search" },
    // Copilot
    ...{ bash: "shell", read_bash: "shell", write_bash: "shell" },
    ...{ stop_bash: "shell", view: "read", create: "edit", edit: "edit" },
    ...{ rg: "search", task: "agent" },
    // Gemini
    ...{ run_shell_command: "shell", read_many_files: "read" },
    ...{ replace: "edit", write_file: "edit", list_directory: "search" },
    ...{ google_web_search: "web", invoke_agent: "agent" },
    // Antigravity
    ...{ run_command: "shell", send_command_input: "shell" },
    ...{ command_status: "shell", view_file: "read", write_to_file: "edit" },
    ...{ replace_file_content: "edit", multi_replace_file_content: "edit" },
    ...{ find_by_name: "search", search_web: "web", read_url_content: "web" },
    invoke_subagent: "agent",
  } as const),
);

function toBody(event: LifecycleEvent): RunEventBody {
  if (!("tool" in event)) return event;
  const { tool, ...rest } = event;
  return { ...rest, category: categories.get(tool) ?? "other" };
}

/** Says which subagent it was about. Servers from before that refuse it. */
const SUBAGENT_DETAILS = ["by", "started", "id", "kind", "parent", "helper"];
/** The same event for a server that does not know these fields. */
export function withoutSubagentDetails<T extends object>(details: T): T {
  const rest = { ...details };
  for (const key of SUBAGENT_DETAILS) Reflect.deleteProperty(rest, key);
  return rest;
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
