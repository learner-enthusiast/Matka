"use client";
import { useCallback, useId, useRef, useState } from "react";
import Link from "next/link";
import {
  MAX_MESSAGE_LENGTH,
  SESSIONS_PATH,
  type LaunchAgent,
  type LaunchControls as Controls,
  type LaunchInput,
  type LaunchMode,
  type LaunchSettings,
  type SessionSummary,
} from "@matka/protocol";
import {
  agentNames,
  type Api,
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
import { TextArea } from "../Intervention";
import { useResource } from "../Live";
import { failed } from "../notify";
import { label as labelLook, muted, textLink } from "../look";
import { Button, Problem, Select, TextField } from "../ui";

/**
 * Sends a request. Without an answer from the server it may have been stored
 * all the same, so the same request again has the same key and is one request.
 */
export function useLaunch(api: Api) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const attempt = useRef<{ key: string; text: string }>(undefined);
  const sending = useRef(false);
  const send = async (
    deviceId: string,
    request: LaunchInput["request"],
  ): Promise<string | undefined> => {
    // Two clicks can come before the button is drawn as disabled.
    if (sending.current) return undefined;
    sending.current = true;
    const text = JSON.stringify([deviceId, request]);
    if (attempt.current?.text !== text)
      attempt.current = { key: crypto.randomUUID(), text };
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
      setNote(failed("The request was not confirmed", refusal(error)));
      return undefined;
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };
  return { busy, note, setNote, send };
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
  const id = useId();
  const { text, setText, mode, setMode, wrong, isNeeded } = choices;
  const { models, listed, setPicked, isTyped, typed, setTyped } = choices;
  const { wrongModel, model, efforts, effort, setLevel, wrongEffort } = choices;
  const label = isChange ? "Model" : "Model, if you want";
  const help = effortHelp(agent, model);
  return (
    <>
      <div>
        <label htmlFor={id} className={labelLook}>
          {isNeeded ? "First message" : "First message, if you want"}
        </label>
        <TextArea
          id={id}
          value={text}
          max={MAX_MESSAGE_LENGTH}
          invalid={wrong !== ""}
          error={wrong}
          onChange={setText}
        />
      </div>
      {models && (
        <div>
          <Select
            label={label}
            value={listed}
            options={models}
            onChange={setPicked}
          />
          <p className={"mt-1 " + muted}>
            {!isTyped && wrongModel && (
              <strong role="alert" className="text-fail">
                {wrongModel}{" "}
              </strong>
            )}
            {modelHelp(agent)}
          </p>
        </div>
      )}
      {isTyped && (
        <TextField
          label={models ? "Name of the model" : label}
          value={typed}
          max={200}
          error={wrongModel}
          help={models ? "As the agent writes it." : modelHelp(agent)}
          onChange={setTyped}
        />
      )}
      {(efforts ?? help) && (
        <div>
          {efforts && (
            <Select
              label={isChange ? "Effort" : "Effort, if you want"}
              value={effort}
              options={efforts}
              onChange={setLevel}
            />
          )}
          <p className={(efforts ? "mt-1 " : "") + muted}>{help}</p>
        </div>
      )}
      <p
        role="alert"
        className="text-body leading-6 font-medium text-fail empty:hidden"
      >
        {wrongEffort}
      </p>
      {agent.modes.length > 0 && (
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
      )}
    </>
  );
}

/** How far a request got, from what the server stored about it. */
export function Receipt({
  api,
  id,
  here,
}: {
  api: Api;
  id: string;
  /** The session of this page, which needs no link to itself. */
  here?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const { data, error, refresh } = useResource(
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
      setNote(failed("It could not be withdrawn", refusal(cause)));
    } finally {
      setBusy(false);
      await refresh();
    }
  };
  return (
    <div className="rounded-panel border border-border bg-card p-5">
      <p role="status" className="text-body leading-6 font-medium">
        {data ? launchWords(data) : error ? "" : "Reading the request…"}
      </p>
      <Problem text={error} retry={refresh} />
      {data && (
        <p className={"mt-1 " + muted}>
          {agentNames[data.agent]} on{" "}
          <span translate="no">{data.machine.name}</span>
          {data.project && (
            <>
              {" in "}
              <span translate="no">{data.project}</span>
            </>
          )}
        </p>
      )}
      {data?.sessionId && data.sessionId !== here && (
        <p className="mt-2 text-body">
          <Link
            className={textLink}
            href={`${SESSIONS_PATH}/${data.sessionId}`}
          >
            Open the session
          </Link>
        </p>
      )}
      {data?.state === "requested" && (
        <Button
          variant="secondary"
          className="mt-3"
          pending={busy}
          onClick={() => void cancel()}
        >
          Withdraw
        </Button>
      )}
      <p
        role="alert"
        className="text-body leading-6 font-medium text-fail [&:not(:empty)]:mt-2"
      >
        {note}
      </p>
      {data && isLaunchOpen(data) && (
        <p className={"mt-2 " + muted}>
          You can close this page. The agent does not depend on it.
        </p>
      )}
    </div>
  );
}

const useControls = (api: Api, sessionId: string) =>
  useResource(
    useCallback(
      (options: { signal: AbortSignal }) =>
        api.launches.controls.query({ sessionId }, options),
      [api, sessionId],
    ),
    (signal) =>
      ["devices", "launch"].includes(signal.type) ||
      (signal.type === "session" && signal.sessionId === sessionId),
  );

/** Stops or resumes the agent of one session, where its machine allows that. */
export function LaunchControls({
  api,
  session,
}: {
  api: Api;
  session: SessionSummary;
}) {
  const { data, refresh } = useControls(api, session.id);
  const [last, setLast] = useState("");
  const { stop, resume, change } = data ?? {};
  if (!stop && !resume && !last) return null;
  const sent = (id: string) => {
    setLast(id);
    void refresh();
  };
  return (
    <section aria-labelledby="control" className="mt-12">
      <h2 id="control" className="text-heading leading-7 font-bold">
        {resume ? "Go on with this session" : "Agent on the machine"}
      </h2>
      {last && (
        <div className="mt-3">
          <Receipt
            key={"receipt" + last}
            api={api}
            id={last}
            here={session.id}
          />
        </div>
      )}
      {stop && <Stop key={stop} {...{ api, session, sent }} id={stop} />}
      {stop && change && (
        <Settings
          key={"change" + stop}
          {...{ api, session, sent }}
          agent={change}
          replaces={stop}
        />
      )}
      {resume && <Resume {...{ api, session, sent }} agent={resume} />}
    </section>
  );
}
type ControlProps = {
  api: Api;
  session: SessionSummary;
  sent: (id: string) => void;
};
function Stop({ api, session, id, sent }: ControlProps & { id: string }) {
  const [confirming, setConfirming] = useState(false);
  const { busy, note, send } = useLaunch(api);
  const { machine } = session;
  const name = agentNames[session.agent];
  const stop = async () => {
    const receipt = await send(machine.id, { type: "stop", launchId: id });
    if (!receipt) return;
    setConfirming(false);
    sent(receipt);
  };
  return (
    <div className="mt-3">
      {confirming ? (
        <div role="group" aria-label={`Confirm stopping ${name}`}>
          <p className="text-body leading-6">
            Stop {name} on <span translate="no">{machine.name}</span>? What it
            is doing right now is cut off. The conversation is kept.
          </p>
          <div className="mt-3 flex gap-3">
            <Button
              variant="secondary"
              autoFocus
              disabled={busy}
              onClick={() => {
                setConfirming(false);
              }}
            >
              Let it run
            </Button>
            <Button variant="danger" pending={busy} onClick={() => void stop()}>
              {busy ? "Sending…" : "Stop agent"}
            </Button>
          </div>
        </div>
      ) : (
        <Button
          variant="secondary"
          onClick={() => {
            setConfirming(true);
          }}
        >
          Stop {name}…
        </Button>
      )}
      <p
        role="alert"
        className="text-body leading-6 font-medium text-fail [&:not(:empty)]:mt-2"
      >
        {note}
      </p>
    </div>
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
    <div className="mt-3">
      <p className={muted}>{settingsWords(agent, agent.using)}</p>
      <div className="mt-2 flex flex-wrap gap-3">
        {buttons.map((one) => (
          <Button
            key={one}
            variant="secondary"
            aria-expanded={open === one}
            onClick={() => {
              setOpen(open === one ? undefined : one);
            }}
          >
            /{one}
          </Button>
        ))}
      </div>
      {open && (
        <div className="mt-3">
          <Resume {...props} agent={agent} using={agent.using} />
        </div>
      )}
    </div>
  );
}
/** The same, typed as a message to the session. */
export function TypedSetting({
  api,
  session,
  asked,
  onClose,
}: {
  api: Api;
  session: SessionSummary;
  asked: Asked;
  onClose: () => void;
}) {
  const { data, error, refresh } = useControls(api, session.id);
  const [last, setLast] = useState("");
  const { stop, change } = data ?? {};
  return (
    <div
      role="group"
      aria-label={`/${asked.setting}`}
      className="mt-3 rounded-panel border border-strong bg-card p-5"
    >
      {last ? (
        <Receipt api={api} id={last} here={session.id} />
      ) : stop && change ? (
        <Resume
          {...{ api, session, asked }}
          agent={change}
          using={change.using}
          replaces={stop}
          sent={setLast}
        />
      ) : (
        <p role="status" className="text-body leading-6">
          {data
            ? notChangeable(session.agent)
            : error
              ? ""
              : "Asking what can be chosen…"}
        </p>
      )}
      <Problem text={error} retry={refresh} />
      <Button variant="secondary" className="mt-3" onClick={onClose}>
        {last ? "Close" : "Cancel"}
      </Button>
    </div>
  );
}
function Resume({
  api,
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
  const { busy, note, send } = useLaunch(api);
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
    <form
      className="mt-2 grid gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        void resume();
      }}
    >
      <p className={muted}>
        {replaces
          ? `${agentNames[session.agent]} is stopped and opens the same conversation again with what you choose here on `
          : `${agentNames[session.agent]} opens the same conversation again on `}
        <span translate="no">{session.machine.name}</span>, and this session
        goes on.{" "}
        {replaces
          ? "What it is doing right now is cut off."
          : "What happened there in between is not shown."}
      </p>
      <Choices {...{ agent, choices }} isChange={using !== undefined} />
      <div>
        <Button type="submit" pending={busy}>
          {busy ? "Sending…" : replaces ? "Apply" : "Resume"}
        </Button>
      </div>
      <p role="alert" className="text-body leading-6 font-medium text-fail">
        {note}
      </p>
    </form>
  );
}
