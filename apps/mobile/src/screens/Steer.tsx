import { useCallback, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import {
  agentCommands,
  type AgentCommand,
  agentNames,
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
import {
  MAX_MESSAGE_LENGTH,
  type InterventionDecision,
  type SessionSummary,
} from "@matka/protocol";
import { useAccount } from "../lib/account";
import { useScreenResource } from "../lib/live";
import { Announce, Button, Heading, mono, Muted } from "../ui";
import { Field, type Input } from "../ui/Field";
import { TypedSetting } from "./Launch";

/**
 * Sends the agent a message that it did not ask for, or runs one of its own
 * commands. Text that begins with a slash is never taken for the other: it is
 * chosen from the list, or sent as plain text on purpose.
 */
export function Steer({
  session,
  onSent,
}: {
  session: SessionSummary;
  onSent: () => unknown;
}) {
  const { api } = useAccount();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState("");
  const [note, setNote] = useState("");
  // Without an answer from the server it may have been stored all the same.
  // Sending the same text to the same place again can never send it twice.
  const [attempt, setAttempt] = useState<{ id: string; what: string }>();
  const [sent, setSent] = useState("");
  const field = useRef<Input>(null);
  const [chosen, setChosen] = useState<AgentCommand>();
  const word = slashWord(text);
  const change = (value: string) => {
    setText(value);
    setChosen(undefined);
  };

  const send = async (command?: AgentCommand) => {
    const found = command ? "" : messageProblem(text);
    setWrong(found);
    setNote("");
    setSent("");
    if (found) {
      field.current?.focus();
      return;
    }
    const decision: InterventionDecision = command?.id
      ? { kind: "command", command: command.id }
      : { kind: "prompt", text };
    const what = JSON.stringify(decision);
    const place = attempt?.what === what ? attempt.id : session.promptInputId;
    if (!place) return;
    setAttempt({ id: place, what });
    setBusy(true);
    try {
      const { status } = await api.interventions.decide.mutate({
        ...{ id: place, sessionId: session.id },
        decision,
      });
      setAttempt(undefined);
      const refused = promptNotes[status];
      if (!refused) {
        change("");
        setSent(place);
      }
      setNote(refused ?? "");
      onSent();
    } catch (error) {
      setNote(
        `${problem(error)} ${command ? "Run it again to find out whether it was stored. It can never run twice." : "Your message is still here."}`,
      );
    } finally {
      setBusy(false);
    }
  };
  // Between two messages there is a moment without a place for the next.
  if (!session.promptInputId && !text && !note && !sent)
    return (
      <View className="gap-2">
        <Heading>Send a message</Heading>
        <Muted>{promptRefused(session)}</Muted>
        <CommandList session={session} />
      </View>
    );
  const setting = chosen && settingOf(chosen);
  if (setting)
    return (
      <View className="gap-3">
        <Heading>Send a message</Heading>
        <TypedSetting
          session={session}
          asked={{ setting, value: readSetting(text)?.value ?? "" }}
          onClose={() => {
            change("");
          }}
        />
      </View>
    );
  return (
    <View className="gap-3">
      <Heading>Send a message</Heading>
      <Muted>{promptTarget(session)}</Muted>
      <Field
        ref={field}
        label={promptHelp(session)}
        error={wrong}
        multiline
        textAlignVertical="top"
        maxLength={MAX_MESSAGE_LENGTH}
        value={text}
        onChangeText={change}
      />
      {word !== undefined && !chosen ? (
        <Commands
          session={session}
          commands={findCommands(session.agent, word)}
          onChoose={(command) => {
            setNote("");
            setSent("");
            setChosen(command);
          }}
        />
      ) : null}
      {chosen ? (
        <Confirm
          {...{ session, busy, command: chosen }}
          onRun={() => void send(chosen)}
          onCancel={() => {
            setChosen(undefined);
          }}
        />
      ) : (
        <>
          {word === undefined ? null : (
            <Muted>{literalNote(session.agent)}</Muted>
          )}
          <Button
            title={
              busy
                ? "Sending…"
                : word === undefined
                  ? "Send message"
                  : "Send as plain text"
            }
            busy={busy || (!session.promptInputId && !attempt)}
            onPress={() => void send()}
          />
        </>
      )}
      <Announce text={note} />
      {sent ? <Progress key={sent} id={sent} /> : null}
    </View>
  );
}

/** Those that cannot run from here say why, and do nothing. */
function Commands({
  session,
  commands,
  onChoose,
}: {
  session: SessionSummary;
  commands: readonly AgentCommand[];
  onChoose?: (command: AgentCommand) => void;
}) {
  if (!commands.length)
    return (
      <Announce
        text={`No command of ${agentNames[session.agent]} that Matka knows fits. Nothing is run.`}
      />
    );
  return (
    <View className="rounded-field border border-border bg-card">
      {commands.map((command) => {
        const { name, aliases = [], args, description } = command;
        const why = commandProblem(command, session);
        const also = aliases.length
          ? `, also ${aliases.map((alias) => `/${alias}`).join(" and ")}`
          : "";
        const isOff = why !== "" || !onChoose;
        return (
          <Pressable
            key={name}
            accessibilityRole={onChoose ? "button" : undefined}
            accessibilityState={{ disabled: isOff }}
            disabled={isOff}
            className="min-h-12 border-b border-border px-3 py-2 active:bg-hover focus:bg-hover"
            onPress={() => onChoose?.(command)}
          >
            <Text
              className="text-body text-foreground"
              style={{ fontFamily: mono }}
            >
              /{name}
              {args ? ` ${args}` : ""}
            </Text>
            <Muted>
              {description}
              {also}.
            </Muted>
            {why ? <Muted>{why}</Muted> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** For a session that takes nothing from here. It can still be looked up. */
function CommandList({ session }: { session: SessionSummary }) {
  const [open, setOpen] = useState(false);
  const { commands } = agentCommands[session.agent];
  if (!commands.length) return null;
  return (
    <>
      <Button
        title={`Commands of ${agentNames[session.agent]}`}
        accessibilityState={{ expanded: open }}
        className="self-start"
        onPress={() => {
          setOpen((old) => !old);
        }}
      />
      {open ? <Commands session={session} commands={commands} /> : null}
    </>
  );
}

/** Says what it does, and to which session, before anything is sent. */
function Confirm({
  session,
  command,
  busy,
  onRun,
  onCancel,
}: {
  session: SessionSummary;
  command: AgentCommand;
  busy: boolean;
  onRun: () => void;
  onCancel: () => void;
}) {
  const why = commandProblem(command, session);
  return (
    <View className="gap-3 rounded-field border border-border bg-card p-3">
      <Text className="text-body text-foreground">
        Run /{command.name} in {sessionName(session)} on {session.machine.name}?{" "}
        {command.confirm}
      </Text>
      <Announce text={why} />
      <Button
        title={busy ? "Sending…" : `Run /${command.name}`}
        look="primary"
        busy={busy || why !== ""}
        onPress={onRun}
      />
      <Button title="Cancel" busy={busy} onPress={onCancel} />
    </View>
  );
}

/** How far the last message got. It never claims more than is known. */
function Progress({ id }: { id: string }) {
  const { api } = useAccount();
  const { data, error } = useScreenResource(
    useCallback(
      (options: { signal: AbortSignal }) =>
        api.interventions.get.query({ id }, options),
      [api, id],
    ),
    (signal) => signal.type === "intervention" && signal.id === id,
    SOON_MS,
  );
  return (
    <Announce
      text={
        data
          ? stateWords(data.state, agentNames[data.agent], data.reason)
          : error || "Saved."
      }
    />
  );
}
