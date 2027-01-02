import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentRef,
} from "react";
import {
  AccessibilityInfo,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import {
  agentNames,
  choose,
  chosen,
  deadline,
  decisionNotes,
  exactly,
  messageProblem,
  problem,
  requestTitle,
  SOON_MS,
  sessionName,
  stateWords,
  timeLeft,
} from "@matka/client";
import {
  MAX_ANSWER_LENGTH,
  MAX_MESSAGE_LENGTH,
  type AgentQuestion,
  type InterventionDecision,
  type InterventionView,
} from "@matka/protocol";
import { useAccount } from "../lib/account";
import { advice } from "../lib/api";
import { useLive, useScreenResource } from "../lib/live";
import { useTimeLeft } from "../lib/time-left";
import { Announce, Button, Choice, mono, Muted, Problem } from "../ui";
import { Loading } from "../ui/Mark";
import { Field, type Input } from "../ui/Field";

const latest = (
  a: InterventionView | undefined,
  b: InterventionView | undefined,
) => (a && b ? (Date.parse(a.now) > Date.parse(b.now) ? a : b) : (a ?? b));

/** One question. Everything about it is read again whenever it changes. */
export function QuestionScreen({ id }: { id: string }) {
  const { api, questions } = useAccount();
  const { data, error, refresh } = useScreenResource(
    useCallback(
      (options: { signal: AbortSignal }) =>
        api.interventions.get.query({ id }, options),
      [api, id],
    ),
    (signal) => signal.type === "intervention" && signal.id === id,
    SOON_MS,
  );
  const [answered, setAnswered] = useState<InterventionView>();
  const item = latest(answered, data);
  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior="padding"
      keyboardVerticalOffset={Platform.OS === "ios" ? 96 : 80}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, paddingBottom: 48 }}
      >
        <Problem text={error} retry={refresh} className="mb-4" />
        {!item && !error ? <Loading>Loading question…</Loading> : null}
        {item ? (
          <Intervention
            key={item.id}
            item={item}
            onAnswered={(next) => {
              setAnswered(next);
              void refresh();
              void questions.refresh();
            }}
          />
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/**
 * It shows where the answer goes before it can be given, and afterwards only
 * what the machine confirmed.
 */
function Intervention({
  item,
  onAnswered,
}: {
  item: InterventionView;
  onAnswered: (item: InterventionView) => void;
}) {
  const { api } = useAccount();
  const { drafts } = useLive();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const left = useTimeLeft(item);
  const agent = agentNames[item.agent];
  const open = item.state === "waiting" && left > 0;

  async function send(decision: InterventionDecision) {
    setBusy(true);
    setError("");
    try {
      const { status, intervention } = await api.interventions.decide.mutate(
        { id: item.id, sessionId: item.sessionId, decision },
        deadline(),
      );
      setNote(decisionNotes[status]);
      drafts.delete(item.id);
      onAnswered(intervention);
    } catch (cause) {
      // It may have been stored. Sending the same answer again is harmless.
      // Nothing is kept to be sent later: by then it could be wrong.
      setError(
        `${problem(cause, advice)} Your answer may not have been saved.`,
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <View className="gap-4">
      <View className="gap-1">
        <Text
          accessibilityRole="header"
          className="text-heading font-semibold text-foreground"
        >
          {requestTitle(item.request)}
        </Text>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`${sessionName(item)} on ${item.machine.name}`}
          className="min-h-12 justify-center active:bg-hover focus:bg-hover"
          onPress={() => {
            router.push(`/sessions/${item.sessionId}`);
          }}
        >
          <Text className="text-body text-foreground">
            <Text className="underline">{sessionName(item)}</Text>
            {` on ${item.machine.name}`}
          </Text>
        </Pressable>
        <Muted>
          {item.state === "waiting"
            ? timeLeft(left)
            : `Asked ${exactly(item.createdAt)}`}
        </Muted>
      </View>
      {item.escalated && (
        <Text className="text-body text-foreground">
          A connected agent asked you to decide this.
        </Text>
      )}
      <Request item={item} />
      {open ? <Controls item={item} busy={busy} send={send} /> : null}
      <Announce
        text={
          open
            ? ""
            : note +
              (item.state === "waiting"
                ? stateWords("expired", agent)
                : stateWords(item.state, agent, item.reason))
        }
      />
      {/* Once the outcome is known, a failed attempt no longer matters. */}
      <Announce urgent text={item.state === "waiting" ? error : ""} />
    </View>
  );
}

const Answer = ({ text }: { text: string }) => (
  <Text className="text-body text-foreground">
    <Text className="text-muted-foreground">Your answer: </Text>
    {text}
  </Text>
);

function Request({
  item: { request, decision, agent },
}: {
  item: InterventionView;
}) {
  if (request.kind === "permission")
    return (
      <View className="gap-2">
        {request.detail ? (
          // Never cut or scrolled on its own: the buttons come after all of it.
          <View
            accessible
            accessibilityLabel={`What it wants to do: ${request.detail}`}
            className="rounded-field border border-border bg-input p-3"
          >
            <Text
              className="text-body text-foreground"
              style={{ fontFamily: mono }}
            >
              {request.detail}
            </Text>
          </View>
        ) : null}
        {request.hidden ? (
          <Muted>
            Text that looks like a password or key is shown as [hidden].
          </Muted>
        ) : null}
        {request.subagent ? <Muted>Requested by a subagent.</Muted> : null}
        {request.allowed.includes("approve") ? null : (
          <Muted>
            Matka cannot show all of it, so it can only be approved in{" "}
            {agentNames[agent]}.
          </Muted>
        )}
        {decision?.kind === "permission" ? (
          <Answer text={decision.action === "approve" ? "Approve" : "Deny"} />
        ) : null}
      </View>
    );
  if (request.kind === "question" && decision?.kind === "question")
    return (
      <View className="gap-3">
        {request.questions.map(({ text }, index) => (
          <View key={text} className="gap-1">
            <Text className="text-body text-foreground">{text}</Text>
            <Answer text={decision.answers[index] ?? ""} />
          </View>
        ))}
      </View>
    );
  return decision?.kind === "reply" || decision?.kind === "prompt" ? (
    <Answer text={decision.text} />
  ) : decision?.kind === "command" ? (
    <Answer text={`/${decision.command}`} />
  ) : null;
}

type ControlProps = {
  item: InterventionView;
  busy: boolean;
  send: (decision: InterventionDecision) => Promise<void>;
};
function Controls(props: ControlProps) {
  const { request } = props.item;
  if (request.kind === "permission")
    return <Permission {...props} allowed={request.allowed} />;
  if (request.kind === "question")
    return <Questions {...props} questions={request.questions} />;
  return <Message {...props} />;
}

function Permission({
  item,
  busy,
  send,
  allowed,
}: ControlProps & { allowed: readonly string[] }) {
  const [confirming, setConfirming] = useState(false);
  const back = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    if (confirming && back.current)
      AccessibilityInfo.sendAccessibilityEvent(back.current, "focus");
  }, [confirming]);
  if (confirming)
    return (
      <View className="gap-3">
        <Text className="text-body text-foreground">
          Approve this on {item.machine.name}? {agentNames[item.agent]} goes
          ahead at once, and it cannot be undone here.
        </Text>
        <View className="flex-row flex-wrap gap-3">
          <Button
            ref={back}
            title="Go back"
            busy={busy}
            className="grow"
            onPress={() => {
              setConfirming(false);
            }}
          />
          <Button
            title={busy ? "Approving…" : "Approve"}
            look="primary"
            busy={busy}
            className="grow"
            onPress={() => void send({ kind: "permission", action: "approve" })}
          />
        </View>
      </View>
    );
  return (
    <View className="flex-row flex-wrap gap-3">
      <Button
        title={busy ? "Denying…" : "Deny"}
        busy={busy}
        className="grow"
        onPress={() => void send({ kind: "permission", action: "deny" })}
      />
      {allowed.includes("approve") ? (
        <Button
          title="Approve…"
          busy={busy}
          className="grow"
          onPress={() => {
            setConfirming(true);
          }}
        />
      ) : null}
    </View>
  );
}

/** Keeps unsent text while this account is signed in, by question. */
function useDraft(id: string, count: number) {
  const { drafts } = useLive();
  const [texts, setTexts] = useState(
    () => drafts.get(id) ?? Array.from({ length: count }, () => ""),
  );
  const update = (index: number, text: string) => {
    const next = texts.map((old, at) => (at === index ? text : old));
    drafts.set(id, next);
    setTexts(next);
  };
  return [texts, update] as const;
}

function Questions({
  item,
  busy,
  send,
  questions,
}: ControlProps & { questions: readonly AgentQuestion[] }) {
  const [texts, update] = useDraft(item.id, questions.length);
  const [missing, setMissing] = useState(false);
  const fields = useRef<(Input | null)[]>([]);
  return (
    <View className="gap-6">
      {questions.map((question, index) => {
        const text = texts[index] ?? "";
        return (
          <View key={question.text} className="gap-2">
            <Text className="text-body text-foreground">{question.text}</Text>
            {question.options.map(({ label, description }) => (
              <Choice
                key={label}
                kind={question.multiple ? "checkbox" : "radio"}
                {...{ label, description }}
                checked={chosen(text, question.multiple).includes(label)}
                onChange={(on) => {
                  update(index, choose(question, text, label, on));
                }}
              />
            ))}
            <Field
              ref={(field) => {
                fields.current[index] = field;
              }}
              label={
                question.options.length
                  ? "Your answer. Choose above or write your own."
                  : "Your answer"
              }
              error={
                missing && !text.trim()
                  ? "Write or choose an answer first."
                  : ""
              }
              multiline
              textAlignVertical="top"
              maxLength={MAX_ANSWER_LENGTH}
              value={text}
              onChangeText={(value) => {
                update(index, value);
              }}
            />
          </View>
        );
      })}
      <Button
        title={busy ? "Sending…" : "Send answer"}
        look="primary"
        busy={busy}
        onPress={() => {
          const empty = texts.findIndex((text) => !text.trim());
          setMissing(empty !== -1);
          if (empty === -1) void send({ kind: "question", answers: texts });
          else fields.current[empty]?.focus();
        }}
      />
    </View>
  );
}

function Message({ item, busy, send }: ControlProps) {
  const [[text = ""], update] = useDraft(item.id, 1);
  const [found, setFound] = useState("");
  const field = useRef<Input>(null);
  return (
    <View className="gap-3">
      <Field
        ref={field}
        label={`Message. ${agentNames[item.agent]} starts working on it at once.`}
        error={found}
        multiline
        textAlignVertical="top"
        maxLength={MAX_MESSAGE_LENGTH}
        value={text}
        onChangeText={(value) => {
          update(0, value);
        }}
      />
      <Button
        title={busy ? "Sending…" : "Send message"}
        look="primary"
        busy={busy}
        onPress={() => {
          const wrong = messageProblem(text);
          setFound(wrong);
          if (wrong) field.current?.focus();
          else void send({ kind: "reply", text });
        }}
      />
    </View>
  );
}
