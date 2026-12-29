import {
  agentCommands,
  type AgentCommand,
  agentNames,
  commandProblem,
} from "@matka/client";
import type { SessionSummary } from "@matka/protocol";

const muted = "text-muted-foreground";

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
        <span translate="no" className={"font-mono " + muted}>
          {" " + args}
        </span>
      )}
      <span className={"block " + muted}>
        {description}
        {aliases.length > 0 &&
          `, also ${aliases.map((alias) => `/${alias}`).join(" and ")}`}
        .
      </span>
      {problem && <span className={"block " + muted}>{problem}</span>}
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
      <p role="status" className={"mt-2 text-body leading-5 " + muted}>
        No command of {agentNames[session.agent]} that Matka knows fits. Nothing
        is run.
      </p>
    );
  return (
    <ul
      id={id}
      role="listbox"
      aria-label={`Commands of ${agentNames[session.agent]}`}
      className="mt-2 max-h-72 divide-y divide-border overflow-y-auto rounded-field border border-border bg-card"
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
            className={`px-3 py-2 text-body leading-5 break-words ${index === active ? "bg-hover" : ""} ${problem ? "cursor-not-allowed" : "cursor-pointer hover:bg-hover"}`}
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
    <details className="mt-2 text-body leading-5">
      <summary className="min-h-8 cursor-pointer rounded-small focus-visible:ring-2 focus-visible:ring-ring">
        Commands of {agentNames[session.agent]}
      </summary>
      <ul className="mt-2 divide-y divide-border rounded-field border border-border bg-card">
        {commands.map((command) => (
          <li key={command.name} className="px-3 py-2 break-words">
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
          className="mt-1 inline-block min-h-8 rounded-small py-1.5 underline underline-offset-2 focus-visible:ring-2 focus-visible:ring-ring"
        >
          All of its commands
        </a>
      )}
    </details>
  );
}
