"use client";
import { useCallback, useId, useRef, useState } from "react";
import {
  MAX_MESSAGE_LENGTH,
  type InterventionDecision,
  type SessionSummary,
} from "@matka/protocol";
import {
  type AgentCommand,
  agentNames,
  type Api,
  commandProblem,
  findCommands,
  literalNote,
  messageProblem,
  problem,
  promptHelp,
  promptNotes,
  promptRefused,
  promptTarget,
  readSetting,
  sessionName,
  settingOf,
  slashWord,
  SOON_MS,
  stateWords,
} from "@matka/client";
import { TextArea } from "../../Intervention";
import { useResource } from "../../Live";
import { failed } from "../../notify";
import { muted } from "../../look";
import { Button } from "../../ui";
import { TypedSetting } from "../Launch";
import { CommandList, Picker } from "./Commands";

/**
 * Sends the agent a message that it did not ask for, or runs one of its own
 * commands. Text that begins with a slash is never taken for the other: it is
 * chosen from the list, or sent as plain text on purpose.
 */
export function Steer({
  api,
  session,
  onSent,
}: {
  api: Api;
  session: SessionSummary;
  onSent: () => unknown;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState("");
  const [note, setNote] = useState("");
  // Without an answer from the server it may have been stored all the same.
  // Sending the same text to the same place again can never send it twice.
  const attempt = useRef<{ id: string; what: string }>(undefined);
  const form = useRef<HTMLFormElement>(null);
  const id = useId();
  const { promptInputId } = session;
  const [sent, setSent] = useState("");
  const [active, setActive] = useState(0);
  const [closed, setClosed] = useState(false);
  const [chosen, setChosen] = useState<AgentCommand>();
  const word = slashWord(text);
  const commands = word === undefined ? [] : findCommands(session.agent, word);
  const isOpen = word !== undefined && !closed && !chosen;
  const current = isOpen ? commands[active] : undefined;
  const setting = chosen && settingOf(chosen);

  const focus = () => form.current?.querySelector("textarea")?.focus();
  const change = (value: string) => {
    setText(value);
    setActive(0);
    setClosed(false);
    setChosen(undefined);
  };
  const choose = (command: AgentCommand) => {
    setNote("");
    setSent("");
    setChosen(command);
  };
  const send = async (command?: AgentCommand) => {
    const found = command ? "" : messageProblem(text);
    setWrong(found);
    setNote("");
    setSent("");
    if (found) {
      focus();
      return;
    }
    const decision: InterventionDecision = command?.id
      ? { kind: "command", command: command.id }
      : { kind: "prompt", text };
    const what = JSON.stringify(decision);
    const place =
      attempt.current?.what === what ? attempt.current.id : promptInputId;
    if (!place) return;
    attempt.current = { id: place, what };
    setBusy(true);
    try {
      const { status } = await api.interventions.decide.mutate({
        ...{ id: place, sessionId: session.id },
        decision,
      });
      attempt.current = undefined;
      const refused = promptNotes[status];
      if (!refused) {
        change("");
        setSent(place);
      }
      setNote(refused ?? "");
      onSent();
    } catch (error) {
      const text = failed("The message was not confirmed", problem(error));
      setNote(
        `${text} ${command ? "Run it again to find out whether it was stored. It can never run twice." : "Your message is still here."}`,
      );
    } finally {
      setBusy(false);
    }
  };
  // Between two messages there is a moment without a place for the next.
  const allowed = promptInputId ?? (text || note || sent);
  return (
    <section aria-labelledby={id + "title"} className="mt-12">
      <h2 id={id + "title"} className="text-heading leading-7 font-bold">
        Send a message
      </h2>
      <p className={"mt-1 " + muted}>
        {allowed ? promptTarget(session) : promptRefused(session)}
      </p>
      {!allowed && <CommandList session={session} />}
      {allowed && setting && (
        <TypedSetting
          {...{ api, session }}
          asked={{ setting, value: readSetting(text)?.value ?? "" }}
          onClose={() => {
            change("");
            focus();
          }}
        />
      )}
      <form
        ref={form}
        hidden={!allowed || setting !== undefined}
        className="mt-2"
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        <label htmlFor={id} className={"block " + muted}>
          {promptHelp(session)}
        </label>
        <TextArea
          id={id}
          value={text}
          max={MAX_MESSAGE_LENGTH}
          invalid={wrong !== ""}
          error={wrong}
          onChange={change}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={isOpen && commands.length > 0}
          aria-controls={id + "commands"}
          {...(current
            ? { "aria-activedescendant": `${id}commands-${String(active)}` }
            : {})}
          onKeyDown={(event) => {
            if (!isOpen || event.nativeEvent.isComposing) return;
            const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
            if (event.key === "Escape") setClosed(true);
            else if (step && commands.length)
              setActive((active + step + commands.length) % commands.length);
            else if (event.key === "Enter" && !event.shiftKey && current) {
              if (!commandProblem(current, session)) choose(current);
            } else return;
            event.preventDefault();
          }}
        />
        {isOpen && (
          <Picker
            id={id + "commands"}
            {...{ session, commands, active }}
            onChoose={choose}
          />
        )}
        {chosen ? (
          <Confirm
            {...{ session, busy, command: chosen }}
            problem={commandProblem(chosen, session)}
            onRun={() => void send(chosen)}
            onCancel={() => {
              setChosen(undefined);
              focus();
            }}
          />
        ) : (
          <>
            {word !== undefined && (
              <p className={"mt-3 " + muted}>{literalNote(session.agent)}</p>
            )}
            <Button
              type="submit"
              className="mt-3"
              variant={word === undefined ? "primary" : "secondary"}
              pending={busy}
              disabled={!promptInputId && !attempt.current}
            >
              {busy
                ? "Sending…"
                : word === undefined
                  ? "Send message"
                  : "Send as plain text"}
            </Button>
          </>
        )}
        <p role="status" className="text-body leading-6 [&:not(:empty)]:mt-2">
          {note}
        </p>
        {sent && <Progress key={sent} api={api} id={sent} />}
      </form>
    </section>
  );
}

/** Says what it does, and to which session, before anything is sent. */
function Confirm({
  session,
  command,
  busy,
  problem,
  onRun,
  onCancel,
}: {
  session: SessionSummary;
  command: AgentCommand;
  busy: boolean;
  problem: string;
  onRun: () => void;
  onCancel: () => void;
}) {
  return (
    <div
      role="group"
      aria-label={`Run /${command.name}`}
      className="mt-3 animate-arrive rounded-panel border border-strong bg-card p-5"
    >
      <p className="text-body leading-6">
        Run <span className="font-mono">/{command.name}</span> in{" "}
        <span translate="no">{sessionName(session)}</span> on{" "}
        <span translate="no">{session.machine.name}</span>? {command.confirm}
      </p>
      {problem && (
        <p role="status" className={"mt-1 " + muted}>
          {problem}
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button pending={busy} disabled={problem !== ""} onClick={onRun}>
          {busy ? "Sending…" : `Run /${command.name}`}
        </Button>
        <Button variant="secondary" disabled={busy} onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

/** How far the last message got. It never claims more than is known. */
function Progress({ api, id }: { api: Api; id: string }) {
  const { data, error } = useResource(
    useCallback(
      (options: { signal: AbortSignal }) =>
        api.interventions.get.query({ id }, options),
      [api, id],
    ),
    (signal) => signal.type === "intervention" && signal.id === id,
    SOON_MS,
  );
  return (
    <p role="status" className="mt-2 text-body leading-6">
      {data
        ? stateWords(data.state, agentNames[data.agent], data.reason)
        : error || "Saved."}
    </p>
  );
}
