import {
  agentCommands,
  type AgentCommand,
  agentNames,
  commandProblem,
} from "@matka/client";
import type { SessionSummary } from "@matka/protocol";
import { cn } from "cn";
import { textLink } from "../../look";

const quiet = "text-muted-foreground";

function Command({
  command,
  problem,
}: {
  command: AgentCommand;
  problem: string;
}) {
  const { name, aliases = [], args, description } = command;
  return (
    <>
      <span translate="no" className="font-mono font-medium">
        /{name}
      </span>
      {args && (
        <span translate="no" className={"font-mono " + quiet}>
          {" " + args}
        </span>
      )}
      <span className={"block " + quiet}>
        {description}
        {aliases.length > 0 &&
          `, also ${aliases.map((alias) => `/${alias}`).join(" and ")}`}
        .
      </span>
      {problem && <span className={"block " + quiet}>{problem}</span>}
    </>
  );
}

/** What can be chosen while the text begins with a slash. */
export function Picker({
  id,
  session,
  commands,
  active,
  onChoose,
}: {
  id: string;
  session: SessionSummary;
  commands: readonly AgentCommand[];
  active: number;
  onChoose: (command: AgentCommand) => void;
}) {
  if (!commands.length)
    return (
      <p role="status" className={"mt-2 text-body leading-6 " + quiet}>
        No command of {agentNames[session.agent]} that Matka knows fits. Nothing
        is run.
      </p>
    );
  return (
    <ul
      id={id}
      role="listbox"
      aria-label={`Commands of ${agentNames[session.agent]}`}
      className="mt-2 max-h-72 divide-y divide-border overflow-y-auto rounded-panel border border-border bg-card"
    >
      {commands.map((command, index) => {
        const problem = commandProblem(command, session);
        return (
          // The text keeps the focus and its keys. A click does the same.
          <li
            key={command.name}
            id={`${id}-${String(index)}`}
            role="option"
            aria-selected={index === active}
            aria-disabled={problem !== ""}
            className={`px-4 py-3 text-body leading-6 break-words ${index === active ? "bg-hover" : ""} ${problem ? "cursor-not-allowed" : "cursor-pointer hover:bg-hover"}`}
            onMouseDown={(event) => {
              event.preventDefault();
            }}
            onClick={() => {
              if (!problem) onChoose(command);
            }}
          >
            <Command command={command} problem={problem} />
          </li>
        );
      })}
    </ul>
  );
}

/** For a session that takes nothing from here. It can still be looked up. */
export function CommandList({ session }: { session: SessionSummary }) {
  const { commands, source } = agentCommands[session.agent];
  if (!commands.length) return null;
  return (
    <details className="mt-2 text-body leading-6">
      <summary className="min-h-8 cursor-pointer rounded-small">
        Commands of {agentNames[session.agent]}
      </summary>
      <ul className="mt-2 divide-y divide-border rounded-panel border border-border bg-card">
        {commands.map((command) => (
          <li key={command.name} className="px-4 py-3 break-words">
            <Command
              command={command}
              problem={commandProblem(command, session)}
            />
          </li>
        ))}
      </ul>
      {source && (
        <a
          href={source}
          target="_blank"
          rel="noreferrer"
          className={cn(textLink, "mt-2 inline-flex min-h-8 items-center")}
        >
          All of its commands
        </a>
      )}
    </details>
  );
}
