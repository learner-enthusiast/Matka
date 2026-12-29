import { useCallback, useRef, useState } from "react";
import { Text, View } from "react-native";
import { useRouter } from "expo-router";
import {
  agentNames,
  deadline,
  isLaunchOpen,
  launchModelProblem,
  launchPromptProblem,
  launchWords,
  BY_NAME,
  modelChoices,
  modelHelp,
  modeWords,
  refusal,
  SOON_MS,
} from "@matka/client";
import {
  MAX_MESSAGE_LENGTH,
  type LaunchAgent,
  type LaunchInput,
  type LaunchMode,
  type SessionSummary,
} from "@matka/protocol";
import { useAccount } from "../lib/account";
import { useScreenResource } from "../lib/live";
import { newKey } from "../lib/new-key";
import { Announce, Button, Heading, Muted, Problem, Select } from "../ui";
import { Field } from "../ui/Field";

/**
 * Sends a request. Without an answer from the server it may have been stored
 * all the same, so the same request again has the same key and is one request.
 */
export function useLaunch() {
  const { api } = useAccount();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const attempt = useRef<{ key: string; text: string }>(undefined);
  const sending = useRef(false);
  const send = async (
    deviceId: string,
    request: LaunchInput["request"],
  ): Promise<string | undefined> => {
    // Two taps can come before the button is drawn as disabled.
    if (sending.current) return undefined;
    sending.current = true;
    const text = JSON.stringify([deviceId, request]);
    if (attempt.current?.text !== text)
      attempt.current = { key: newKey(), text };
    setBusy(true);
    setNote("");
    try {
      const { launch } = await api.launches.request.mutate(
        { deviceId, idempotencyKey: attempt.current.key, request },
        deadline(),
      );
      attempt.current = undefined;
      return launch.id;
    } catch (error) {
      setNote(refusal(error));
      return undefined;
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };
  return { busy, note, send };
}

/** Everything that an agent gets with its start. */
export function useChoices(
  agent: LaunchAgent | undefined,
  isStart: boolean,
  needsModel = false,
) {
  const [text, setText] = useState("");
  const [mode, setMode] = useState<LaunchMode | "">("");
  const [picked, setPicked] = useState("");
  const [typed, setTyped] = useState("");
  const [wrong, setWrong] = useState("");
  const [wrongModel, setWrongModel] = useState("");
  const isNeeded = agent?.needsPrompt[isStart ? "start" : "resume"] ?? false;
  const chosen = agent?.modes.find((one) => one === mode);
  const models = agent && modelChoices(agent, needsModel);
  // Of another agent before, or gone from the list.
  const listed = models?.some(([id]) => id === picked) ? picked : "";
  const isTyped = !models || listed === BY_NAME;
  const model = (isTyped ? typed : listed).trim();
  return {
    ...{ text, setText, mode: chosen ?? "", setMode, wrong, isNeeded },
    ...{ models, listed, setPicked, isTyped, typed, setTyped },
    ...{ wrongModel, needsModel },
    /** Undefined when something has to be corrected first. */
    read: () => {
      const found = launchPromptProblem(text, isNeeded);
      const foundModel = launchModelProblem(model, needsModel);
      setWrong(found);
      setWrongModel(foundModel);
      if (found || foundModel || !agent) return undefined;
      return {
        runtime: agent.runtime,
        ...(chosen ? { mode: chosen } : {}),
        ...(model ? { model } : {}),
        ...(text.trim() ? { prompt: text } : {}),
      };
    },
  };
}
export function Choices({
  agent,
  choices,
}: {
  agent: LaunchAgent;
  choices: ReturnType<typeof useChoices>;
}) {
  const { text, setText, mode, setMode, wrong, isNeeded } = choices;
  const { models, listed, setPicked, isTyped, typed, setTyped } = choices;
  const { wrongModel, needsModel } = choices;
  const label = needsModel ? "Model" : "Model, if you want";
  return (
    <>
      <Field
        label={isNeeded ? "First message" : "First message, if you want"}
        error={wrong}
        multiline
        textAlignVertical="top"
        maxLength={MAX_MESSAGE_LENGTH}
        value={text}
        onChangeText={setText}
      />
      {models ? (
        <Select
          label={label}
          value={listed}
          options={models}
          onChange={setPicked}
        />
      ) : null}
      {isTyped ? (
        <Field
          label={models ? "Name of the model" : label}
          error={wrongModel}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={200}
          value={typed}
          onChangeText={setTyped}
        />
      ) : (
        <Announce urgent text={wrongModel} />
      )}
      <Muted>{modelHelp(agent)}</Muted>
      {agent.modes.length ? (
        <Select
          label="Mode"
          value={mode}
          options={[
            ["", `As ${agentNames[agent.agent]} is set up there`],
            ...agent.modes.map((one) => [one, modeWords[one]] as const),
          ]}
          onChange={(value) => {
            setMode(agent.modes.find((one) => one === value) ?? "");
          }}
        />
      ) : null}
    </>
  );
}

/** How far a request got, from what the server stored about it. */
export function Receipt({
  id,
  here,
}: {
  id: string;
  /** The session of this screen, which needs no way to itself. */
  here?: string;
}) {
  const { api } = useAccount();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const { data, error, refresh } = useScreenResource(
    useCallback(
      (options: { signal: AbortSignal }) =>
        api.launches.get.query({ id }, options),
      [api, id],
    ),
    (signal) =>
      (signal.type === "launch" && signal.id === id) ||
      signal.type === "devices",
    SOON_MS,
  );
  const cancel = async () => {
    setBusy(true);
    try {
      await api.launches.cancel.mutate({ id }, deadline());
      setNote("");
    } catch (cause) {
      setNote(refusal(cause));
    } finally {
      setBusy(false);
      await refresh();
    }
  };
  const sessionId = data?.sessionId;
  return (
    <View className="gap-2 rounded-panel border border-border bg-card p-4">
      <Announce
        text={data ? launchWords(data) : error ? "" : "Reading the request…"}
      />
      <Problem text={error} retry={refresh} />
      {data ? (
        <Muted>
          {agentNames[data.agent]} on {data.machine.name}
          {data.project ? ` in ${data.project}` : ""}
        </Muted>
      ) : null}
      {sessionId && sessionId !== here ? (
        <Button
          title="Open the session"
          className="self-start"
          onPress={() => {
            router.push(`/sessions/${sessionId}`);
          }}
        />
      ) : null}
      {data?.state === "requested" ? (
        <Button
          title="Withdraw"
          busy={busy}
          className="self-start"
          onPress={() => void cancel()}
        />
      ) : null}
      <Announce urgent text={note} />
      {data && isLaunchOpen(data) ? (
        <Muted>
          You can leave this screen. The agent does not depend on it.
        </Muted>
      ) : null}
    </View>
  );
}

/** Stops or resumes the agent of one session, where its machine allows that. */
export function LaunchControls({ session }: { session: SessionSummary }) {
  const { api } = useAccount();
  const { data, refresh } = useScreenResource(
    useCallback(
      (options: { signal: AbortSignal }) =>
        api.launches.controls.query({ sessionId: session.id }, options),
      [api, session.id],
    ),
    (signal) =>
      ["devices", "launch"].includes(signal.type) ||
      (signal.type === "session" && signal.sessionId === session.id),
  );
  const [last, setLast] = useState("");
  const { stop, resume, change } = data ?? {};
  if (!stop && !resume && !last) return null;
  const sent = (id: string) => {
    setLast(id);
    void refresh();
  };
  return (
    <View className="gap-3">
      <Heading>
        {resume ? "Go on with this session" : "Agent on the machine"}
      </Heading>
      {last ? (
        <Receipt key={"receipt" + last} id={last} here={session.id} />
      ) : null}
      {stop ? <Stop key={stop} id={stop} {...{ session, sent }} /> : null}
      {stop && change ? (
        <ChangeModel
          key={"change" + stop}
          agent={change}
          replaces={stop}
          {...{ session, sent }}
        />
      ) : null}
      {resume ? <Resume agent={resume} {...{ session, sent }} /> : null}
    </View>
  );
}

type ControlProps = { session: SessionSummary; sent: (id: string) => void };
function Stop({ session, id, sent }: ControlProps & { id: string }) {
  const [confirming, setConfirming] = useState(false);
  const { busy, note, send } = useLaunch();
  const { machine } = session;
  const name = agentNames[session.agent];
  const stop = async () => {
    const receipt = await send(machine.id, { type: "stop", launchId: id });
    if (!receipt) return;
    setConfirming(false);
    sent(receipt);
  };
  return (
    <View className="gap-3">
      {confirming ? (
        <>
          <Text className="text-body text-foreground">
            Stop {name} on {machine.name}? What it is doing right now is cut
            off. The conversation is kept.
          </Text>
          <Button
            title="Let it run"
            busy={busy}
            onPress={() => {
              setConfirming(false);
            }}
          />
          <Button
            title={busy ? "Sending…" : "Stop agent"}
            look="primary"
            busy={busy}
            onPress={() => void stop()}
          />
        </>
      ) : (
        <Button
          title={`Stop ${name}…`}
          className="self-start"
          onPress={() => {
            setConfirming(true);
          }}
        />
      )}
      <Announce urgent text={note} />
    </View>
  );
}
type AgentProps = ControlProps & { agent: LaunchAgent & { policy: string } };
/** The same conversation with another model, which takes a new start. */
function ChangeModel(props: AgentProps & { replaces: string }) {
  const [open, setOpen] = useState(false);
  return (
    <View className="gap-3">
      <Button
        title={open ? "Keep the model" : "Change model…"}
        className="self-start"
        onPress={() => {
          setOpen(!open);
        }}
      />
      {open ? <Resume {...props} /> : null}
    </View>
  );
}
function Resume({
  session,
  sent,
  agent,
  replaces,
}: AgentProps & { replaces?: string }) {
  const { busy, note, send } = useLaunch();
  const choices = useChoices(agent, false, replaces !== undefined);
  const resume = async () => {
    const chosen = choices.read();
    if (!chosen) return;
    const receipt = await send(session.machine.id, {
      ...{ type: "resume", sessionId: session.id, policy: agent.policy },
      ...(replaces ? { replaces } : {}),
      ...chosen,
    });
    if (!receipt) return;
    choices.setText("");
    sent(receipt);
  };
  return (
    <View className="gap-3">
      <Muted>
        {replaces
          ? `${agentNames[session.agent]} is stopped and opens the same conversation again with that model on ${session.machine.name}, and this session goes on. What it is doing right now is cut off.`
          : `${agentNames[session.agent]} opens the same conversation again on ${session.machine.name}, and this session goes on. What happened there in between is not shown.`}
      </Muted>
      <Choices agent={agent} choices={choices} />
      <Button
        title={
          busy ? "Sending…" : replaces ? "Go on with this model" : "Resume"
        }
        look="primary"
        busy={busy}
        onPress={() => void resume()}
      />
      <Announce urgent text={note} />
    </View>
  );
}
