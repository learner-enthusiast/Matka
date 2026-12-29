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
  effortChoices,
  effortHelp,
  effortProblem,
  firstSettings,
  hasEffort,
  isSame,
  modelChoices,
  modelHelp,
  notChangeable,
  SAME,
  type Setting,
  settingsWords,
  modeWords,
  refusal,
  SOON_MS,
} from "@matka/client";
import {
  MAX_MESSAGE_LENGTH,
  type LaunchAgent,
  type LaunchInput,
  type LaunchControls as Controls,
  type LaunchMode,
  type LaunchSettings,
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

type Asked = { setting: Setting; value: string };
/** Everything that an agent gets with its start. */
export function useChoices(
  agent: LaunchAgent | undefined,
  isStart: boolean,
  change?: { using: LaunchSettings; asked?: Asked | undefined },
) {
  const [first] = useState(() =>
    agent && change
      ? firstSettings(agent, change.using, change.asked)
      : { model: "", effort: "" },
  );
  const [text, setText] = useState("");
  const [mode, setMode] = useState<LaunchMode | "">("");
  const [picked, setPicked] = useState(() =>
    !first.model || agent?.models?.items.some(({ id }) => id === first.model)
      ? first.model
      : BY_NAME,
  );
  const [typed, setTyped] = useState(picked === BY_NAME ? first.model : "");
  const [level, setLevel] = useState(first.effort);
  const [wrongEffort, setWrongEffort] = useState("");
  const [wrong, setWrong] = useState("");
  const [wrongModel, setWrongModel] = useState("");
  const isNeeded = agent?.needsPrompt[isStart ? "start" : "resume"] ?? false;
  const chosen = agent?.modes.find((one) => one === mode);
  const models = agent && modelChoices(agent);
  // Of another agent before, or gone from the list.
  const listed = models?.some(([id]) => id === picked) ? picked : "";
  const isTyped = !models || listed === BY_NAME;
  const model = (isTyped ? typed : listed).trim();
  const efforts = agent && effortChoices(agent, model);
  // Not every model has the level that was chosen for the one before.
  const effort = efforts?.some(([id]) => id === level) ? level : "";
  return {
    ...{ text, setText, mode: chosen ?? "", setMode, wrong, isNeeded },
    ...{ models, listed, setPicked, isTyped, typed, setTyped },
    ...{ wrongModel, model, efforts, effort, setLevel, wrongEffort },
    /** Undefined when something has to be corrected first. */
    read: () => {
      const found = launchPromptProblem(text, isNeeded);
      const foundModel = launchModelProblem(model);
      const foundEffort =
        (agent && effortProblem(agent, model, effort)) ||
        (level && !effort && change?.asked?.setting === "effort"
          ? `There is no effort “${level}” for this model.`
          : change && isSame(change.using, { model, effort })
            ? SAME
            : "");
      setWrong(found);
      setWrongModel(foundModel);
      setWrongEffort(foundEffort);
      if (found || foundModel || foundEffort || !agent) return undefined;
      return {
        runtime: agent.runtime,
        ...(chosen ? { mode: chosen } : {}),
        ...(model ? { model } : {}),
        ...(effort ? { effort } : {}),
        ...(text.trim() ? { prompt: text } : {}),
      };
    },
  };
}
export function Choices({
  agent,
  choices,
  isChange = false,
}: {
  agent: LaunchAgent;
  choices: ReturnType<typeof useChoices>;
  isChange?: boolean;
}) {
  const { text, setText, mode, setMode, wrong, isNeeded } = choices;
  const { models, listed, setPicked, isTyped, typed, setTyped } = choices;
  const { wrongModel, model, efforts, effort, setLevel, wrongEffort } = choices;
  const label = isChange ? "Model" : "Model, if you want";
  const help = effortHelp(agent, model);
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
      {efforts ? (
        <Select
          label={isChange ? "Effort" : "Effort, if you want"}
          value={effort}
          options={efforts}
          onChange={setLevel}
        />
      ) : null}
      {help ? <Muted>{help}</Muted> : null}
      <Announce urgent text={wrongEffort} />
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

function useControls(sessionId: string) {
  const { api } = useAccount();
  return useScreenResource(
    useCallback(
      (options: { signal: AbortSignal }) =>
        api.launches.controls.query({ sessionId }, options),
      [api, sessionId],
    ),
    (signal) =>
      ["devices", "launch"].includes(signal.type) ||
      (signal.type === "session" && signal.sessionId === sessionId),
  );
}

/** Stops or resumes the agent of one session, where its machine allows that. */
export function LaunchControls({ session }: { session: SessionSummary }) {
  const { data, refresh } = useControls(session.id);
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
        <Settings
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
type ChangeProps = ControlProps & {
  agent: NonNullable<Controls["change"]>;
  replaces: string;
};
/** `/model` and `/effort` of an agent that runs, as buttons. */
function Settings({ agent, ...props }: ChangeProps) {
  const [open, setOpen] = useState<Setting>();
  const buttons = (["model", "effort"] as const).filter(
    (one) => one === "model" || hasEffort(agent),
  );
  return (
    <View className="gap-3">
      <Muted>{settingsWords(agent, agent.using)}</Muted>
      <View className="flex-row flex-wrap gap-3">
        {buttons.map((one) => (
          <Button
            key={one}
            title={`/${one}`}
            accessibilityState={{ expanded: open === one }}
            onPress={() => {
              setOpen(open === one ? undefined : one);
            }}
          />
        ))}
      </View>
      {open ? <Resume {...props} agent={agent} using={agent.using} /> : null}
    </View>
  );
}
/** The same, typed as a message to the session. */
export function TypedSetting({
  session,
  asked,
  onClose,
}: {
  session: SessionSummary;
  asked: Asked;
  onClose: () => void;
}) {
  const { data, error, refresh } = useControls(session.id);
  const [last, setLast] = useState("");
  const { stop, change } = data ?? {};
  return (
    <View className="gap-3 rounded-field border border-border bg-card p-3">
      {last ? (
        <Receipt id={last} here={session.id} />
      ) : stop && change ? (
        <Resume
          {...{ session, asked }}
          agent={change}
          using={change.using}
          replaces={stop}
          sent={setLast}
        />
      ) : (
        <Announce
          text={
            data
              ? notChangeable(session.agent)
              : error
                ? ""
                : "Asking what can be chosen…"
          }
        />
      )}
      <Problem text={error} retry={refresh} />
      <Button title={last ? "Close" : "Cancel"} onPress={onClose} />
    </View>
  );
}
function Resume({
  session,
  sent,
  agent,
  replaces,
  using,
  asked,
}: AgentProps & {
  /** The request whose agent runs, and what it was started with. */
  replaces?: string;
  using?: LaunchSettings;
  asked?: Asked;
}) {
  const { busy, note, send } = useLaunch();
  const choices = useChoices(agent, false, using && { using, asked });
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
          ? `${agentNames[session.agent]} is stopped and opens the same conversation again with what you choose here on ${session.machine.name}, and this session goes on. What it is doing right now is cut off.`
          : `${agentNames[session.agent]} opens the same conversation again on ${session.machine.name}, and this session goes on. What happened there in between is not shown.`}
      </Muted>
      <Choices {...{ agent, choices }} isChange={using !== undefined} />
      <Button
        title={busy ? "Sending…" : replaces ? "Apply" : "Resume"}
        look="primary"
        busy={busy}
        onPress={() => void resume()}
      />
      <Announce urgent text={note} />
    </View>
  );
}
