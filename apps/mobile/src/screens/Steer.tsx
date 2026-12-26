import { useCallback, useRef, useState } from "react";
import { View } from "react-native";
import {
  agentNames,
  messageProblem,
  problem,
  promptHelp,
  promptNotes,
  promptRefused,
  promptTarget,
  SOON_MS,
  stateWords,
} from "@matka/client";
import { MAX_MESSAGE_LENGTH, type SessionSummary } from "@matka/protocol";
import { useAccount } from "../lib/account";
import { useScreenResource } from "../lib/live";
import { Announce, Button, Heading, Muted } from "../ui";
import { Field, type Input } from "../ui/Field";

/** Sends the agent a message that it did not ask for. */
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
  const [attempt, setAttempt] = useState<{ id: string; text: string }>();
  const [sent, setSent] = useState("");
  const field = useRef<Input>(null);
  const place = attempt?.text === text ? attempt.id : session.promptInputId;

  const send = async () => {
    const found = messageProblem(text);
    setWrong(found);
    setNote("");
    setSent("");
    if (found) {
      field.current?.focus();
      return;
    }
    if (!place) return;
    setAttempt({ id: place, text });
    setBusy(true);
    try {
      const { status } = await api.interventions.decide.mutate({
        ...{ id: place, sessionId: session.id },
        decision: { kind: "prompt", text },
      });
      setAttempt(undefined);
      const refused = promptNotes[status];
      if (!refused) {
        setText("");
        setSent(place);
      }
      setNote(refused ?? "");
      onSent();
    } catch (error) {
      setNote(`${problem(error)} Your message is still here.`);
    } finally {
      setBusy(false);
    }
  };
  // Between two messages there is a moment without a place for the next.
  if (!session.promptInputId && !text && !note && !sent)
    return (
      <View className="gap-2">
        <Heading>Send a message</Heading>
        <Muted>{promptRefused}</Muted>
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
        onChangeText={setText}
      />
      <Button
        title={busy ? "Sending…" : "Send message"}
        busy={busy || !place}
        onPress={() => void send()}
      />
      <Announce text={note} />
      {sent ? <Progress key={sent} id={sent} /> : null}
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
