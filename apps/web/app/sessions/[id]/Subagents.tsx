"use client";
import { useCallback } from "react";
import type { SessionSummary } from "@matka/protocol";
import {
  type Api,
  coverageText,
  exactly,
  type SubagentNode,
  subagentName,
  subagentNotes,
  subagentStates,
  subagentTools,
  subagentTree,
} from "@matka/client";
import { useResource } from "../../Live";
import { muted } from "../../look";
import { Problem } from "../../ui";

/** What the session's agent said about the agents that it started. */
export function Subagents({
  api,
  session,
  quiet,
}: {
  api: Api;
  session: SessionSummary;
  quiet: boolean;
}) {
  const { id } = session;
  const { data, error, refresh } = useResource(
    useCallback(
      (options: { signal: AbortSignal }) =>
        api.sessions.subagents.query({ sessionId: id }, options),
      [api, id],
    ),
    (signal) => signal.type === "session" && signal.sessionId === id,
  );
  if (!data && (quiet || !error)) return null;
  const tree = data && subagentTree(data);
  return (
    <section aria-labelledby="subagents" className="mt-12">
      <h2 id="subagents" className="text-heading leading-7 font-bold">
        Subagents
      </h2>
      {data && (
        <p className={"mt-1 " + muted}>
          {coverageText(session, data)}
          {data.items.length > 0 &&
            " They can only be watched here. Messages go to the session itself."}
        </p>
      )}
      {!quiet && <Problem text={error} retry={refresh} />}
      {data?.coverage !== "none" && data?.items.length === 0 && (
        <p className={"mt-3 " + muted}>None were reported.</p>
      )}
      {tree && <Level nodes={tree.own} label="Started by the session" top />}
      {tree && tree.loose.length > 0 && (
        <>
          {tree.own.length > 0 && (
            <h3 className={"mt-4 " + muted}>Not known who started them</h3>
          )}
          <Level nodes={tree.loose} label="Not known who started them" top />
        </>
      )}
      {data &&
        subagentNotes(data).map((note) => (
          <p key={note} className={"mt-2 " + muted}>
            {note}
          </p>
        ))}
    </section>
  );
}

function Level({
  nodes,
  label,
  top = false,
}: {
  nodes: SubagentNode[];
  label: string;
  top?: boolean;
}) {
  if (!nodes.length) return null;
  return (
    <ul
      aria-label={label}
      className={
        top
          ? "mt-3 divide-y divide-border rounded-panel border border-border bg-card"
          : "ml-7 border-l-2 border-border"
      }
    >
      {nodes.map((node) => (
        <li key={node.item.id}>
          <One node={node} />
          <Level
            nodes={node.children}
            label={`Started by subagent ${String(node.number)}`}
          />
        </li>
      ))}
    </ul>
  );
}

function One({ node }: { node: SubagentNode }) {
  const { item } = node;
  const time = (at: string | null) =>
    at ? <time dateTime={at}>{exactly(at)}</time> : "Not reported";
  const facts: [string, React.ReactNode][] = [
    ["Started", time(item.startedAt)],
    ...(item.starts > 1
      ? [["Times started", String(item.starts)] as [string, string]]
      : []),
    ["Ended", time(item.finishedAt)],
    ["Last event", time(item.lastEventAt)],
    ...(item.tools.length
      ? [["Tools", subagentTools(item)] as [string, string]]
      : []),
    [
      "ID",
      <span key="id" translate="no" className="break-all">
        {item.id}
      </span>,
    ],
  ];
  return (
    <details className="more px-5 py-2.5 text-body leading-6">
      <summary className="min-h-9 rounded-small font-medium">
        {subagentName(node)}
        <span
          className={
            item.state === "working" ? " text-work" : " text-muted-foreground"
          }
        >
          {` · ${subagentStates[item.state]}`}
        </span>
      </summary>
      <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        {facts.map(([name, value]) => (
          <div key={name} className="contents">
            <dt className="text-muted-foreground">{name}</dt>
            <dd className="min-w-0 break-words tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
