"use client";
import { useCallback, useState } from "react";
import Link from "next/link";
import { ArrowLeftIcon } from "lucide-react";
import { cn } from "cn";
import { errorCode } from "@matka/trpc/client";
import {
  remoteSupport,
  SESSIONS_PATH,
  type InterventionView,
  type SessionAgent,
  type SessionSummary,
  type TimelineEvent,
} from "@matka/protocol";
import {
  agentNames,
  ago,
  type Api,
  clock,
  eventWords,
  exactly,
  machineWords,
  moment,
  readPages,
  requestTitle,
  sessionName,
  sessionState,
  stateWords,
} from "@matka/client";
import { LiveStatus, useResource } from "../../Live";
import { OpenQuestions } from "../../Questions";
import { Missing } from "../../Missing";
import { RowsSkeleton, SessionSkeleton } from "../../Skeletons";
import { back, muted, panel } from "../../look";
import { More, PageHead, Problem, State, useNow } from "../../ui";
import { toneOf } from "../tone";
import { buttonVariants } from "@/components/ui/button";
import { WithApi } from "../../WithApi";
import { LaunchControls } from "../Launch";
import { Messages } from "./Messages";
import { Steer } from "./Steer";
import { Subagents } from "./Subagents";
import { Terminal } from "./Terminal";

export function Session({ id }: { id: string }) {
  return (
    <WithApi live shape="session">
      {(api) => <SessionView api={api} id={id} />}
    </WithApi>
  );
}

export function SessionView({ api, id }: { api: Api; id: string }) {
  const { data, error, readAt, refresh } = useResource(
    useCallback(
      (options: { signal: AbortSignal }) =>
        api.sessions.get
          .query({ sessionId: id }, options)
          .catch((cause: unknown) => {
            // An answer of its own, and not a failure to read.
            if (errorCode(cause) === "NOT_FOUND") return null;
            throw cause;
          }),
      [api, id],
    ),
    (signal) =>
      signal.type === "devices" ||
      ("sessionId" in signal && signal.sessionId === id),
  );
  if (data === null) return <NoSession />;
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
        title={
          data ? <span translate="no">{sessionName(data)}</span> : "Session"
        }
      />
      <Problem text={error} retry={refresh}>
        {data && readAt && `Shown as of ${clock(readAt)}.`}
      </Problem>
      {!data && !error && (
        <>
          <p role="status" className="sr-only">
            Loading session…
          </p>
          <SessionSkeleton />
        </>
      )}
      {data && (
        // The questions come first. On a wide page the facts stand beside them.
        <div className="mt-2 grid gap-x-12 lg:grid-cols-[minmax(0,1fr)_20rem] lg:grid-rows-[auto_1fr]">
          <div className="min-w-0">
            {data.tracking === "active" ? (
              <>
                <OpenQuestions
                  api={api}
                  sessionId={id}
                  quiet={Boolean(error)}
                />
                <Steer api={api} session={data} onSent={refresh} />
              </>
            ) : null}
          </div>
          <aside
            aria-label="About this session"
            className="mt-10 min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1"
          >
            <Facts session={data} />
            <LaunchControls api={api} session={data} />
            {data.tracking === "active" ? <Support session={data} /> : null}
          </aside>
          <div className="min-w-0">
            <Messages
              api={api}
              id={id}
              open={data.tracking === "active" && data.status !== "ended"}
              quiet={Boolean(error)}
            />
            <Terminal api={api} session={data} />
            <Subagents api={api} session={data} quiet={Boolean(error)} />
            <Timeline api={api} id={id} quiet={Boolean(error)} />
            <Answers api={api} id={id} quiet={Boolean(error)} />
          </div>
        </div>
      )}
    </div>
  );
}

/** The address of a session that is gone, or that another account has. */
function NoSession() {
  return (
    <Missing
      title="This session is not here"
      text="It no longer exists, or it belongs to another account. Check that you signed in with the right one."
    >
      <Link href={SESSIONS_PATH} className={buttonVariants()}>
        All sessions
      </Link>
    </Missing>
  );
}

function Facts({ session }: { session: SessionSummary }) {
  const now = useNow();
  const { machine } = session;
  const facts: [string, React.ReactNode][] = [
    [
      "Status",
      <State key="status" tone={toneOf(session)} className="font-medium">
        {sessionState(session)}
      </State>,
    ],
    [
      "Machine",
      <>
        <span translate="no">{machine.name}</span>
        {`, ${machineWords(session)}`}
      </>,
    ],
    [
      "Last event",
      <time key="last" dateTime={session.lastEventAt}>
        {`${ago(session.lastEventAt, now)}, ${exactly(session.lastEventAt)}`}
      </time>,
    ],
    ["Shared since", moment(session.startedAt)],
    [
      "Session ID",
      <span key="id" translate="no" className="font-mono text-sm break-all">
        {session.agentSessionId}
      </span>,
    ],
  ];
  return (
    <dl
      className={cn(panel, "divide-y divide-border px-5 text-body leading-6")}
    >
      {facts.map(([name, value]) => (
        <div key={name} className="py-3">
          <dt className="text-sm text-muted-foreground">{name}</dt>
          <dd className="min-w-0 break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** What `matka-cli run` calls the agents that Matka has to start. */
const runWords: Partial<Record<SessionAgent, string>> = {
  ...{ grok: "grok", cursor: "cursor", copilot: "copilot" },
  ...{ antigravity: "agy", gemini: "gemini" },
};

/** Says what cannot be done here, instead of hiding it. */
function Support({ session: { agent } }: { session: SessionSummary }) {
  const { permission, question, reply } = remoteSupport[agent];
  const word = runWords[agent];
  // These ask only the program that started them, so that has to be Matka.
  const hosted = permission && word !== undefined;
  return (
    <details className="more mt-6">
      <summary className="min-h-9 rounded-small text-body font-medium text-muted-foreground hover:text-foreground">
        What can be answered here?
      </summary>
      <ul className={"mt-2 flex list-disc flex-col gap-2 pl-5 " + muted}>
        {hosted && (
          <li>
            Only sessions that Matka starts can be answered. On the machine, run{" "}
            <code translate="no">matka-cli run {word} --answers</code>.
          </li>
        )}
        <li>
          Only sessions with remote answers turned on ask here. On the machine,
          run <code translate="no">matka-cli remote</code>.
        </li>
        <li>Permission requests can be approved or denied.</li>
        <li>
          {question
            ? "Its questions can be answered with your own words."
            : `${agentNames[agent]} offers no supported way to answer its questions from outside. Answer them on the machine.`}
        </li>
        <li>
          {reply
            ? "It can be sent a message while it is idle and runs in Codex's shared local server."
            : hosted
              ? "It gets a message once its turn is over."
              : `${agentNames[agent]} offers no supported way to wake an idle session from outside.`}
        </li>
        <li>
          To send it messages at any time, run{" "}
          <code translate="no">matka-cli remote</code> with{" "}
          <code translate="no">--prompts</code>.
        </li>
      </ul>
    </details>
  );
}

/** `quiet`: the page already says that the server cannot be read. */
type Part = { api: Api; id: string; quiet: boolean };

function Timeline({ api, id, quiet }: Part) {
  const [pages, setPages] = useState(1);
  const { data, error, refresh } = useResource(
    useCallback(
      ({ signal }: { signal: AbortSignal }) =>
        readPages<TimelineEvent>(pages, (cursor) =>
          api.sessions.events.query(
            { sessionId: id, cursor, limit: 50 },
            { signal },
          ),
        ),
      [api, id, pages],
    ),
    (signal) => signal.type === "session" && signal.sessionId === id,
  );
  return (
    <section aria-labelledby="events" className="mt-12">
      <h2 id="events" className="text-heading leading-7 font-bold">
        Events
      </h2>
      <p className={"mt-1 " + muted}>
        Newest first. Matka receives what happened, not what was said.
      </p>
      {!quiet && <Problem text={error} retry={refresh} />}
      {!data && !error && (
        <p role="status" className={"mt-3 " + muted}>
          Loading events…
        </p>
      )}
      {!data && !error && (
        <div className="mt-3">
          <RowsSkeleton rows={6} />
        </div>
      )}
      {data && (
        <ol
          reversed
          className="mt-3 divide-y divide-border rounded-panel border border-border bg-card"
        >
          {data.items.map((item) => (
            <li
              key={item.id}
              value={Number(item.seq)}
              className="flex flex-wrap items-baseline justify-between gap-x-4 px-4 py-2 text-body leading-6"
            >
              <span>
                {item.event ? eventWords(item.event) : "Unreadable event"}
              </span>
              <time
                dateTime={item.occurredAt}
                className="text-muted-foreground tabular-nums"
              >
                {exactly(item.occurredAt)}
              </time>
            </li>
          ))}
        </ol>
      )}
      {data?.more && (
        <More
          shown={data.items.length}
          failed={error !== ""}
          onClick={() => {
            setPages((old) => old + 1);
          }}
        >
          Show older events
        </More>
      )}
    </section>
  );
}

function answerText({ decision }: InterventionView) {
  if (decision?.kind === "permission")
    return decision.action === "approve" ? "Approved" : "Denied";
  return decision ? "Answered" : "";
}
function Answers({ api, id, quiet }: Part) {
  const { data, error, refresh } = useResource(
    useCallback(
      (options: { signal: AbortSignal }) =>
        api.interventions.list.query(
          { scope: "all", sessionId: id, limit: 50 },
          options,
        ),
      [api, id],
    ),
    (signal) => signal.type === "intervention" && signal.sessionId === id,
  );
  // Offers to an idle session that nobody used are not worth reading.
  const past = (data?.items ?? []).filter(
    ({ state, request, decision }) =>
      state !== "waiting" && (request.kind !== "reply" || decision),
  );
  if ((!error || quiet) && !past.length) return null;
  return (
    <section aria-labelledby="past" className="mt-12">
      <h2 id="past" className="text-heading leading-7 font-bold">
        Earlier questions
      </h2>
      {!quiet && <Problem text={error} retry={refresh} />}
      <ul className="mt-3 divide-y divide-border rounded-panel border border-border bg-card">
        {past.map((item) => (
          <li key={item.id} className="px-4 py-3 text-body leading-6">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4">
              <h3 className="font-medium">{requestTitle(item.request)}</h3>
              <time
                dateTime={item.createdAt}
                className="text-muted-foreground tabular-nums"
              >
                {exactly(item.createdAt)}
              </time>
            </div>
            <p className="text-muted-foreground">
              {[
                answerText(item),
                stateWords(item.state, agentNames[item.agent], item.reason),
              ]
                .filter(Boolean)
                .join(". ")}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
