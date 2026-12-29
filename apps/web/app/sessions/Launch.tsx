"use client";
import { useCallback, useId, useRef, useState } from "react";
import Link from "next/link";
import {
  MAX_MESSAGE_LENGTH,
  SESSIONS_PATH,
  type LaunchAgent,
  type LaunchInput,
  type LaunchMode,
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
  modelChoices,
  modelHelp,
  modeWords,
  refusal,
  SOON_MS,
} from "@matka/client";
import { TextArea } from "../Intervention";
import { useResource } from "../Live";
import { Button, Problem, Select, TextField } from "../ui";

const muted = "text-body leading-5 text-muted-foreground";
const link =
  "rounded-small text-foreground underline underline-offset-2 focus-visible:ring-2 focus-visible:ring-ring";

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
      setNote(refusal(error));
      return undefined;
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };
  return { busy, note, setNote, send };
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
  const id = useId();
  const { text, setText, mode, setMode, wrong, isNeeded } = choices;
  const { models, listed, setPicked, isTyped, typed, setTyped } = choices;
  const { wrongModel, needsModel } = choices;
  const label = needsModel ? "Model" : "Model, if you want";
  return (
    <>
      <div>
        <label htmlFor={id} className={"block " + muted}>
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
              <strong role="alert" className="text-foreground">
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
      setNote(refusal(cause));
    } finally {
      setBusy(false);
      await refresh();
    }
  };
  return (
    <div className="rounded-panel border border-border bg-card p-4">
      <p role="status" className="text-body leading-5">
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
          <Link className={link} href={`${SESSIONS_PATH}/${data.sessionId}`}>
            Open the session
          </Link>
        </p>
      )}
      {data?.state === "requested" && (
        <Button
          variant="secondary"
          className="mt-3"
          disabled={busy}
          onClick={() => void cancel()}
        >
          Withdraw
        </Button>
      )}
      <p role="alert" className="text-body leading-5 [&:not(:empty)]:mt-2">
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

/** Stops or resumes the agent of one session, where its machine allows that. */
export function LaunchControls({
  api,
  session,
}: {
  api: Api;
  session: SessionSummary;
}) {
  const { data, refresh } = useResource(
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
    <section aria-labelledby="control" className="mt-8">
      <h2 id="control" className="text-body font-semibold">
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
        <ChangeModel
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
          <p className="text-body leading-5">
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
            <Button disabled={busy} onClick={() => void stop()}>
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
      <p role="alert" className="text-body leading-5 [&:not(:empty)]:mt-2">
        {note}
      </p>
    </div>
  );
}
type AgentProps = ControlProps & { agent: LaunchAgent & { policy: string } };
/** The same conversation with another model, which takes a new start. */
function ChangeModel(props: AgentProps & { replaces: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-3">
      <Button
        variant="secondary"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
        }}
      >
        {open ? "Keep the model" : "Change model…"}
      </Button>
      {open && (
        <div className="mt-3">
          <Resume {...props} />
        </div>
      )}
    </div>
  );
}
function Resume({
  api,
  session,
  sent,
  agent,
  replaces,
}: AgentProps & { replaces?: string }) {
  const { busy, note, send } = useLaunch(api);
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
    <form
      className="mt-1 grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        void resume();
      }}
    >
      <p className={muted}>
        {replaces
          ? `${agentNames[session.agent]} is stopped and opens the same conversation again with that model on `
          : `${agentNames[session.agent]} opens the same conversation again on `}
        <span translate="no">{session.machine.name}</span>, and this session
        goes on.{" "}
        {replaces
          ? "What it is doing right now is cut off."
          : "What happened there in between is not shown."}
      </p>
      <Choices agent={agent} choices={choices} />
      <div>
        <Button type="submit" disabled={busy}>
          {busy ? "Sending…" : replaces ? "Go on with this model" : "Resume"}
        </Button>
      </div>
      <p role="alert" className="text-body leading-5">
        {note}
      </p>
    </form>
  );
}
