"use client";
import { useCallback, useState } from "react";
import Link from "next/link";
import { ArrowLeftIcon } from "lucide-react";
import { SESSIONS_PATH, type LaunchTarget } from "@matka/protocol";
import {
  agentNames,
  agentProblem,
  type Api,
  BY_ID,
  exactly,
  keptChoices,
  keptHelp,
  launchWords,
  readKept,
} from "@matka/client";
import { LiveStatus, useResource } from "../../Live";
import { Commands } from "../../Copy";
import { NothingYet } from "../../NothingYet";
import { FieldsSkeleton } from "../../Skeletons";
import { back, muted, textLink } from "../../look";
import { Button, PageHead, Problem, Select, TextField } from "../../ui";
import { WithApi } from "../../WithApi";
import { Choices, Receipt, useChoices, useLaunch } from "../Launch";

const ID = /^[0-9a-f-]{36}$/u;

export function NewAgent() {
  return (
    <WithApi live shape="form">
      {(api) => <NewAgentView api={api} />}
    </WithApi>
  );
}
const readQuery = (name: string) => {
  const value = new URLSearchParams(window.location.search).get(name) ?? "";
  return ID.test(value) ? value : "";
};

export function NewAgentView({ api }: { api: Api }) {
  const { data, error, refresh } = useResource(
    useCallback(
      (options: { signal: AbortSignal }) =>
        api.launches.targets.query(undefined, options),
      [api],
    ),
    ({ type }) => type === "devices",
  );
  // In the address, so that a reload shows what became of it.
  const [request, setRequest] = useState(() => readQuery("request"));
  const show = (id: string) => {
    setRequest(id);
    window.history.replaceState(
      window.history.state,
      "",
      window.location.pathname + (id ? `?request=${id}` : ""),
    );
  };
  return (
    <div className="w-full animate-arrive">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4">
        <Link href={SESSIONS_PATH} className={back}>
          <ArrowLeftIcon aria-hidden className="size-4" />
          All sessions
        </Link>
        <LiveStatus />
      </div>
      <PageHead
        title="New agent"
        lead="It runs on your own machine, in a folder that you allowed there."
      />
      <div className="grid gap-x-14 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0">
          {request ? (
            <div className="mt-8">
              <Receipt key={request} api={api} id={request} />
              <Button
                variant="secondary"
                className="mt-3"
                onClick={() => {
                  show("");
                }}
              >
                Start another
              </Button>
            </div>
          ) : (
            <>
              <Problem text={error} retry={refresh} />
              {!data && !error && (
                <>
                  <p role="status" className={"mt-8 " + muted}>
                    Looking for machines…
                  </p>
                  <FieldsSkeleton />
                </>
              )}
              {data?.items.length === 0 && <NoMachine />}
              {data && data.items.length > 0 && (
                <Form api={api} targets={data.items} onSent={show} />
              )}
            </>
          )}
        </div>
        <Recent api={api} except={request} />
      </div>
    </div>
  );
}

function NoMachine() {
  return (
    <NothingYet title="No connected machine allows starting agents">
      <p>
        Allow a folder on the machine. The command explains what that means and
        asks first.
      </p>
      <div className="mt-5 text-left text-foreground">
        <Commands
          text={`matka-cli launch allow --folder ~/your-project --answers
matka-cli --detach  # if Matka does not run there yet`}
        />
      </div>
      <p className="mt-5">
        A machine that sleeps or is offline is not listed.{" "}
        <Link href="/docs/start-agents" className={textLink}>
          How to start agents from elsewhere
        </Link>
      </p>
    </NothingYet>
  );
}

function Form({
  api,
  targets,
  onSent,
}: {
  api: Api;
  targets: LaunchTarget[];
  onSent: (id: string) => void;
}) {
  const [kind, setKind] = useState<"start" | "resume">("start");
  const [asked] = useState(() => readQuery("machine"));
  const [machineId, setMachine] = useState(asked);
  const [projectId, setProject] = useState("");
  const [agentKind, setAgent] = useState("");
  const [picked, setPicked] = useState("");
  const [native, setNative] = useState("");
  const [wrongId, setWrongId] = useState("");
  const { busy, note, send } = useLaunch(api);
  // What was chosen may be gone, since machines and folders come and go.
  const target =
    targets.find(({ machine }) => machine.id === machineId) ?? targets[0];
  const offer = target?.offer;
  const project =
    offer?.projects.find(({ id }) => id === projectId) ?? offer?.projects[0];
  const agent =
    offer?.agents.find((one) => one.agent === agentKind) ??
    offer?.agents.find(({ state }) => state === "ready") ??
    offer?.agents[0];
  const isStart = kind === "start";
  const choices = useChoices(agent, isStart);
  if (!target || !offer || !agent || !project) return <NoMachine />;
  const kept = keptChoices(offer, agent.agent);
  const isListed = kept?.some(([id]) => id === picked);
  const isFull = offer.running.length >= offer.limit;
  const why =
    agentProblem(agent) ||
    (isFull ? "As many agents run there as the machine allows." : "");
  const name = agentNames[agent.agent];

  const submit = async () => {
    const one = isStart ? undefined : readKept(kept, picked, native);
    setWrongId(one && "problem" in one ? one.problem : "");
    const chosen = choices.read();
    if (!chosen || (one && "problem" in one)) return;
    const wanted = { ...chosen, agent: agent.agent, policy: offer.policy };
    const receipt = await send(
      target.machine.id,
      one
        ? { type: "resume_native", agentSessionId: one.id, ...wanted }
        : { type: "start", projectId: project.id, ...wanted },
    );
    if (receipt) onSent(receipt);
  };
  return (
    <form
      className="mt-8 grid gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      {asked && !targets.some(({ machine }) => machine.id === asked) && (
        <p role="status" className="text-body leading-6">
          The machine that you came from does not allow starting agents, or is
          not connected. Choose another one here.
        </p>
      )}
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="sr-only">What to do</legend>
        {(
          [
            ["start", "Start a new session"],
            ["resume", "Go on with an earlier one"],
          ] as const
        ).map(([value, label]) => (
          <label
            key={value}
            className="flex min-h-12 cursor-pointer items-center gap-3 rounded-control border border-border px-4 text-body font-medium transition-colors hover:border-strong has-checked:border-foreground has-checked:bg-input has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring"
          >
            <input
              type="radio"
              name="kind"
              className="outline-none"
              checked={kind === value}
              onChange={() => {
                setKind(value);
              }}
            />
            {label}
          </label>
        ))}
      </fieldset>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Select
          label="Machine"
          value={target.machine.id}
          options={targets.map(({ machine }) => [machine.id, machine.name])}
          onChange={setMachine}
        />
        <Select
          label="Agent"
          value={agent.agent}
          options={offer.agents.map((one) => [
            one.agent,
            agentNames[one.agent] +
              (one.state === "ready" ? "" : " (not ready)"),
          ])}
          onChange={setAgent}
        />
        {isStart && (
          <Select
            label="Folder"
            value={project.id}
            options={offer.projects.map(({ id, name }) => [id, name])}
            onChange={setProject}
          />
        )}
      </div>
      {!isStart && (
        <div className="grid gap-3">
          {kept && (
            <Select
              label="Earlier session"
              value={isListed ? picked : ""}
              options={kept}
              onChange={setPicked}
            />
          )}
          {!kept || picked === BY_ID ? (
            <TextField
              label="Session ID"
              value={native}
              max={200}
              error={wrongId}
              help={`${name}'s own ID, in full.`}
              onChange={setNative}
            />
          ) : (
            <p
              role="alert"
              className="text-body leading-6 font-medium text-fail empty:hidden"
            >
              {wrongId}
            </p>
          )}
          <p className={muted}>
            {keptHelp(offer, kept)} It opens the same conversation, in its own
            folder, which has to be allowed. If Matka did not follow it before,
            only what happens from now on is shown. Sessions that you see under{" "}
            <Link className={textLink} href={SESSIONS_PATH}>
              Sessions
            </Link>{" "}
            can be resumed there.
          </p>
        </div>
      )}
      <Choices agent={agent} choices={choices} />
      <p className={muted}>
        {`${name} runs on `}
        <span translate="no">{target.machine.name}</span>
        {isStart && (
          <>
            {" in "}
            <span translate="no">{project.name}</span>
          </>
        )}
        {` as the owner of that machine, with its own settings and permissions, and may cost what it costs there. It goes on when you close this page. `}
        {offer.answers
          ? "Its questions can be answered here where the agent supports that."
          : "Its permission requests can only be answered on the machine."}
      </p>
      <div>
        <Button
          type="submit"
          size="lg"
          className="w-full sm:w-auto"
          pending={busy}
          disabled={why !== ""}
        >
          {busy ? "Sending…" : isStart ? `Start ${name}` : `Resume ${name}`}
        </Button>
        <p
          role="alert"
          className="text-body leading-6 font-medium text-fail [&:not(:empty)]:mt-2"
        >
          {note || why}
        </p>
      </div>
    </form>
  );
}

function Recent({ api, except }: { api: Api; except: string }) {
  const { data } = useResource(
    useCallback(
      (options: { signal: AbortSignal }) =>
        api.launches.list.query({ limit: 10 }, options),
      [api],
    ),
    ({ type }) => type === "launch",
  );
  const items = data?.items.filter(({ id }) => id !== except) ?? [];
  if (!items.length) return null;
  return (
    <section aria-labelledby="recent" className="mt-12">
      <h2 id="recent" className="text-heading leading-7 font-bold">
        Recent requests
      </h2>
      <ul className="mt-3 divide-y divide-border rounded-panel border border-border bg-card">
        {items.map((launch) => (
          <li key={launch.id} className="px-5 py-4 text-body leading-6">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4">
              <h3 className="font-semibold">
                {{ start: "Start", resume: "Resume", stop: "Stop" }[
                  launch.kind
                ] + ` ${agentNames[launch.agent]} on `}
                <span translate="no">{launch.machine.name}</span>
              </h3>
              <time
                dateTime={launch.createdAt}
                className="text-muted-foreground tabular-nums"
              >
                {exactly(launch.createdAt)}
              </time>
            </div>
            <p className="text-muted-foreground">
              {launchWords(launch)}{" "}
              {launch.sessionId && (
                <Link
                  className={textLink}
                  href={`${SESSIONS_PATH}/${launch.sessionId}`}
                >
                  Open the session
                </Link>
              )}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
