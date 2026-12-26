"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  SESSIONS_PATH,
  type ActivityEntry,
  type AuditEntry,
} from "@matka/protocol";
import {
  agentNames,
  type Api,
  auditText,
  eventWords,
  exactly,
  kindWords,
  readPages,
  reasonText,
  sessionName,
} from "@matka/client";
import { LiveStatus, useResource } from "../Live";
import { Button, Problem, Select } from "../ui";
import { WithApi } from "../WithApi";
import type { View } from "./view";

export function Activity({ view }: { view: View }) {
  return (
    <WithApi live>{(api) => <ActivityView api={api} start={view} />}</WithApi>
  );
}
const outcomes = { approve: "Approved", deny: "Denied" };
const what = (entry: AuditEntry) =>
  [
    entry.outcome
      ? outcomes[entry.outcome] +
        (entry.actor === "supervisor" ? " by a connected agent" : "")
      : auditText(entry),
    reasonText(entry.reason),
  ]
    .filter(Boolean)
    .join(". ");

export function ActivityView({ api, start }: { api: Api; start: View }) {
  const [view, setView] = useState(start);
  useEffect(() => {
    const query = new URLSearchParams(
      view.show === "events"
        ? {
            show: "events",
            ...(view.machine ? { machine: view.machine } : {}),
          }
        : {},
    ).toString();
    window.history.replaceState(
      window.history.state,
      "",
      window.location.pathname + (query ? `?${query}` : ""),
    );
  }, [view]);
  const devices = useResource(
    useCallback(
      (options: { signal: AbortSignal }) =>
        api.devices.list.query(undefined, options),
      [api],
    ),
    ({ type }) => type === "devices",
  );
  return (
    <div className="w-full max-w-2xl">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h1 className="text-heading font-semibold tracking-tight">Activity</h1>
        <LiveStatus />
      </div>
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Select
          label="Show"
          value={view.show}
          onChange={(show) => {
            setView({
              ...view,
              show: show === "events" ? "events" : "questions",
            });
          }}
          options={[
            ["questions", "Questions, answers and messages"],
            ["events", "What the agents did"],
          ]}
        />
        {view.show === "events" && (
          <Select
            label="Machine"
            value={view.machine}
            onChange={(machine) => {
              setView({ ...view, machine });
            }}
            options={[
              ["", "Any machine"],
              ...(devices.data ?? []).map(
                ({ id, name }) => [id, name] as const,
              ),
            ]}
          />
        )}
      </div>
      {view.show === "events" ? (
        <Events key={view.machine} api={api} machine={view.machine} />
      ) : (
        <Questions api={api} />
      )}
    </div>
  );
}

function Events({ api, machine }: { api: Api; machine: string }) {
  const [pages, setPages] = useState(1);
  const { data, error, refresh } = useResource(
    useCallback(
      ({ signal }: { signal: AbortSignal }) =>
        readPages<ActivityEntry>(pages, (cursor) =>
          api.sessions.activity.query(
            { cursor, limit: 50, ...(machine ? { deviceId: machine } : {}) },
            { signal },
          ),
        ),
      [api, pages, machine],
    ),
    ({ type }) => type === "session",
  );
  return (
    <>
      <p className="mt-3 text-body leading-5 text-muted-foreground">
        Events of all shared sessions, newest first. Matka receives what
        happened, not what was said.
      </p>
      <Problem text={error} retry={refresh} />
      {!data && !error && (
        <p role="status" className="mt-6 text-body text-muted-foreground">
          Loading events…
        </p>
      )}
      {data?.items.length === 0 && (
        <p className="mt-6 rounded-panel border border-border bg-card p-6 text-body leading-5">
          No events yet. They appear once a session is shared.
        </p>
      )}
      {data && data.items.length > 0 && (
        <ul className="mt-3 divide-y divide-border rounded-panel border border-border bg-card">
          {data.items.map((entry) => (
            <li key={entry.id} className="px-4 py-2 text-body leading-5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                <p>
                  {entry.event ? eventWords(entry.event) : "Unreadable event"}
                </p>
                <time
                  dateTime={entry.receivedAt}
                  className="text-muted-foreground tabular-nums"
                >
                  {exactly(entry.receivedAt)}
                </time>
              </div>
              <Place entry={entry} />
            </li>
          ))}
        </ul>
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
    </>
  );
}

function Place({
  entry,
}: {
  entry: Pick<ActivityEntry, "sessionId" | "agent" | "machine"> & {
    agentSessionId?: string;
  };
}) {
  const { agent, agentSessionId } = entry;
  return (
    <p className="break-words text-muted-foreground">
      <Link
        className="rounded-small underline underline-offset-2 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        href={`${SESSIONS_PATH}/${entry.sessionId}`}
      >
        {agentSessionId
          ? sessionName({ agent, agentSessionId })
          : `${agentNames[agent]} session`}
      </Link>{" "}
      on <span translate="no">{entry.machine.name}</span>
    </p>
  );
}

function Questions({ api }: { api: Api }) {
  const [pages, setPages] = useState(1);
  const { data, error, refresh } = useResource(
    useCallback(
      ({ signal }: { signal: AbortSignal }) =>
        readPages<AuditEntry>(pages, (cursor) =>
          api.interventions.audit.query({ cursor, limit: 50 }, { signal }),
        ),
      [api, pages],
    ),
    ({ type }) => type === "intervention",
  );
  return (
    <>
      <p className="mt-3 text-body leading-5 text-muted-foreground">
        Every question asked through Matka and what became of it.
      </p>
      <Problem text={error} retry={refresh} />
      {!data && !error && (
        <p role="status" className="mt-6 text-body text-muted-foreground">
          Loading activity…
        </p>
      )}
      {data?.items.length === 0 && (
        <p className="mt-6 rounded-panel border border-border bg-card p-6 text-body leading-5">
          Nothing yet. Questions appear here once a session has remote answers
          turned on.
        </p>
      )}
      {data && data.items.length > 0 && (
        <ul className="mt-6 divide-y divide-border rounded-panel border border-border bg-card">
          {data.items.map((entry) => (
            <li key={entry.id} className="px-4 py-3 text-body leading-5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                <p>
                  <span className="font-medium">{kindWords[entry.kind]}: </span>
                  {what(entry)}
                </p>
                <time
                  dateTime={entry.at}
                  className="text-muted-foreground tabular-nums"
                >
                  {exactly(entry.at)}
                </time>
              </div>
              <Place entry={entry} />
            </li>
          ))}
        </ul>
      )}
      {data?.more && (
        <Button
          variant="secondary"
          className="mt-3"
          onClick={() => {
            setPages((old) => old + 1);
          }}
        >
          Show older activity
        </Button>
      )}
    </>
  );
}
