"use client";
import { useCallback, useState } from "react";
import Link from "next/link";
import { SESSIONS_PATH, type AuditEntry } from "@matka/protocol";
import {
  agentNames,
  type Api,
  auditText,
  exactly,
  kindWords,
  readPages,
  reasonText,
} from "@matka/client";
import { LiveStatus, useResource } from "../Live";
import { Button, Problem } from "../ui";
import { WithApi } from "../WithApi";

export function Activity() {
  return <WithApi live>{(api) => <ActivityView api={api} />}</WithApi>;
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

export function ActivityView({ api }: { api: Api }) {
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
    <div className="w-full max-w-2xl">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h1 className="text-heading font-semibold tracking-tight">Activity</h1>
        <LiveStatus />
      </div>
      <p className="mt-1 text-body leading-5 text-muted-foreground">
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
              <p className="break-words text-muted-foreground">
                <Link
                  className="rounded-small underline underline-offset-2 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                  href={`${SESSIONS_PATH}/${entry.sessionId}`}
                >
                  {agentNames[entry.agent]} session
                </Link>{" "}
                on <span translate="no">{entry.machine.name}</span>
              </p>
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
    </div>
  );
}
