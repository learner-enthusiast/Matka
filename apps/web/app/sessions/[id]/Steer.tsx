"use client";
import { useCallback, useId, useRef, useState } from "react";
import { MAX_MESSAGE_LENGTH, type SessionSummary } from "@matka/protocol";
import {
  agentNames,
  type Api,
  messageProblem,
  problem,
  promptHelp,
  promptNotes,
  promptRefused,
  promptTarget,
  SOON_MS,
  stateWords,
} from "@matka/client";
import { TextArea } from "../../Intervention";
import { useResource } from "../../Live";
import { Button } from "../../ui";

const muted = "text-body leading-5 text-muted-foreground";

/** Sends the agent a message that it did not ask for. */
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
  const attempt = useRef<{ id: string; text: string }>(undefined);
  const form = useRef<HTMLFormElement>(null);
  const id = useId();
  const { promptInputId } = session;
  const [sent, setSent] = useState("");

  const send = async () => {
    const found = messageProblem(text);
    setWrong(found);
    setNote("");
    setSent("");
    if (found) {
      form.current?.querySelector("textarea")?.focus();
      return;
    }
    const place =
      attempt.current?.text === text ? attempt.current.id : promptInputId;
    if (!place) return;
    attempt.current = { id: place, text };
    setBusy(true);
    try {
      const { status } = await api.interventions.decide.mutate({
        ...{ id: place, sessionId: session.id },
        decision: { kind: "prompt", text },
      });
      attempt.current = undefined;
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
  const allowed = promptInputId ?? (text || note || sent);
  return (
    <section aria-labelledby={id + "title"} className="mt-8">
      <h2 id={id + "title"} className="text-body font-semibold">
        Send a message
      </h2>
      <p className={"mt-1 " + muted}>
        {allowed ? promptTarget(session) : promptRefused}
      </p>
      <form
        ref={form}
        hidden={!allowed}
        className="mt-1"
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        <label
          htmlFor={id}
          className="block text-body leading-5 text-muted-foreground"
        >
          {promptHelp(session)}
        </label>
        <TextArea
          id={id}
          value={text}
          max={MAX_MESSAGE_LENGTH}
          invalid={wrong !== ""}
          error={wrong}
          onChange={setText}
        />
        <Button
          type="submit"
          className="mt-3"
          disabled={busy || (!promptInputId && !attempt.current)}
        >
          {busy ? "Sending…" : "Send message"}
        </Button>
        <p role="status" className="text-body leading-5 [&:not(:empty)]:mt-2">
          {note}
        </p>
        {sent && <Progress key={sent} api={api} id={sent} />}
      </form>
    </section>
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
    <p role="status" className="mt-2 text-body leading-5">
      {data
        ? stateWords(data.state, agentNames[data.agent], data.reason)
        : error || "Saved."}
    </p>
  );
}
