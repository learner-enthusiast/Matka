"use client";
import { useCallback, useState } from "react";
import Link from "next/link";
import {
  remoteSupport,
  SESSIONS_PATH,
  type InterventionView,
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
import { Button, Problem, useNow } from "../../ui";
import { WithApi } from "../../WithApi";
import { LaunchControls } from "../Launch";
import { Messages } from "./Messages";
import { Steer } from "./Steer";
import { Subagents } from "./Subagents";
import { Terminal } from "./Terminal";

const muted = "text-body leading-5 text-muted-foreground";

export function Session({ id }: { id: string }) {
  return <WithApi live>{(api) => <SessionView api={api} id={id} />}</WithApi>;
}

export function SessionView({ api, id }: { api: Api; id: string }) {
  const { data, error, readAt, refresh } = useResource(
    useCallback(
      (options: { signal: AbortSignal }) =>
        api.sessions.get.query({ sessionId: id }, options),
      [api, id],
    ),
    (signal) =>
      signal.type === "devices" ||
      ("sessionId" in signal && signal.sessionId === id),
  );
  return (
    <div className="w-full max-w-2xl">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <Link
          href={SESSIONS_PATH}
          className="rounded-small text-body text-muted-foreground underline underline-offset-2 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          All sessions
        </Link>
        <LiveStatus />
      </div>
      <h1 className="mt-2 text-heading font-semibold tracking-tight break-words">
        {data ? <span translate="no">{sessionName(data)}</span> : "Session"}
      </h1>
      <Problem text={error} retry={refresh}>
        {data && readAt && `Shown as of ${clock(readAt)}.`}
      </Problem>
      {!data && !error && (
        <p role="status" className={"mt-3 " + muted}>
          Loading session…
        </p>
      )}
      {data && (
        <>
          <Facts session={data} />
          <LaunchControls api={api} session={data} />
          {data.tracking === "active" ? (
            <>
              <OpenQuestions api={api} sessionId={id} quiet={Boolean(error)} />
              <Steer api={api} session={data} onSent={refresh} />
              <Support session={data} />
            </>
          ) : null}
          <Messages
            api={api}
            id={id}
            open={data.tracking === "active" && data.status !== "ended"}
            quiet={Boolean(error)}
          />
          <Subagents api={api} session={data} quiet={Boolean(error)} />
          <Terminal api={api} session={data} />
          <Timeline api={api} id={id} quiet={Boolean(error)} />
          <Answers api={api} id={id} quiet={Boolean(error)} />
        </>
      )}
    </div>
  );
}

function Facts({ session }: { session: SessionSummary }) {
  const now = useNow();
  const { machine } = session;
  const facts: [string, React.ReactNode][] = [
    ["Status", sessionState(session)],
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
      <span key="id" translate="no" className="break-all">
        {session.agentSessionId}
      </span>,
    ],
  ];
  return (
    <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-body leading-5">
      {facts.map(([name, value]) => (
        <div key={name} className="contents">
          <dt className="text-muted-foreground">{name}</dt>
          <dd className="min-w-0 break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Says what cannot be done here, instead of hiding it. */
function Support({ session: { agent } }: { session: SessionSummary }) {
  const { question, reply } = remoteSupport[agent];
  return (
    <details className="mt-3">
      <summary className="min-h-8 cursor-pointer rounded-small text-body text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
        What can be answered here?
      </summary>
      <ul className={"mt-1 list-disc pl-5 " + muted}>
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
    <section aria-labelledby="events" className="mt-8">
      <h2 id="events" className="text-body font-semibold">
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
      {data && (
        <ol
          reversed
          className="mt-3 divide-y divide-border rounded-panel border border-border bg-card"
        >
          {data.items.map((item) => (
            <li
              key={item.id}
              value={Number(item.seq)}
              className="flex flex-wrap items-baseline justify-between gap-x-4 px-4 py-2 text-body leading-5"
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
        <Button
          variant="secondary"
          className="mt-3"
          onClick={() => {
            setPages((old) => old + 1);
          }}
        >
          Show older events
        </Button>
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
    <section aria-labelledby="past" className="mt-8">
      <h2 id="past" className="text-body font-semibold">
        Earlier questions
      </h2>
      {!quiet && <Problem text={error} retry={refresh} />}
      <ul className="mt-3 divide-y divide-border rounded-panel border border-border bg-card">
        {past.map((item) => (
          <li key={item.id} className="px-4 py-3 text-body leading-5">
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
