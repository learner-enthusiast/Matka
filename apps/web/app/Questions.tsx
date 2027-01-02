"use client";
import { useCallback, useEffect, useRef } from "react";
import { cn } from "cn";
import type { InterventionView } from "@matka/protocol";
import { SOON_MS, type Api } from "@matka/client";
import { Intervention, useAnswered } from "./Intervention";
import { useResource } from "./Live";
import { PotSkeleton } from "./Skeletons";
import { muted } from "./look";
import { Problem } from "./ui";

const final = new Set(["handed_off", "uncertain", "not_delivered"]);

/** Shows nothing. Keeps an answered question up to date until its end. */
function Follow({
  id,
  api,
  onChange,
}: {
  id: string;
  api: Api;
  onChange: (item: InterventionView) => void;
}) {
  const load = useCallback(
    (options: { signal: AbortSignal }) =>
      api.interventions.get.query({ id }, options),
    [api, id],
  );
  const { data } = useResource(
    load,
    (signal) => signal.type === "intervention" && signal.id === id,
    SOON_MS,
  );
  const change = useRef(onChange);
  useEffect(() => {
    change.current = onChange;
  });
  useEffect(() => {
    if (data) change.current(data);
  }, [data]);
  return null;
}

/** Questions that wait for a person, for all sessions or for one. */
export function OpenQuestions({
  api,
  sessionId,
  quiet = false,
}: {
  api: Api;
  sessionId?: string;
  /** The page already says that the server cannot be read. */
  quiet?: boolean;
}) {
  const load = useCallback(
    (options: { signal: AbortSignal }) =>
      api.interventions.list.query(
        { limit: 50, ...(sessionId ? { sessionId } : {}) },
        options,
      ),
    [api, sessionId],
  );
  const { data, error, refresh } = useResource(
    load,
    (signal) =>
      signal.type === "intervention" &&
      (!sessionId || signal.sessionId === sessionId),
    SOON_MS,
  );
  const { answered, keep, hide } = useAnswered();
  const mine = new Set(answered.map(({ id }) => id));
  // Oldest first: it runs out first and has blocked its agent the longest.
  const waiting = (data?.items ?? [])
    .filter(({ id }) => !mine.has(id))
    .reverse();
  const blocking = waiting.filter(({ request }) => request.kind !== "reply");
  const idle = waiting.filter(({ request }) => request.kind === "reply");
  const card = (item: InterventionView) => (
    <li key={item.id}>
      <Intervention
        item={item}
        api={api}
        showSession={!sessionId}
        onChange={(next) => {
          keep(next);
          void refresh();
        }}
        onHide={
          mine.has(item.id)
            ? () => {
                hide(item.id);
              }
            : undefined
        }
      />
    </li>
  );
  const count = blocking.length;
  // Two next to each other where a page shows those of all sessions.
  const cards = cn(
    "mt-4 grid items-start gap-5",
    !sessionId && "lg:grid-cols-2",
  );
  return (
    <section aria-labelledby="questions" className="mt-10">
      <h2 id="questions" className="text-heading leading-7 font-bold">
        Needs your answer
      </h2>
      <p role="status" className={"mt-1 " + muted}>
        {!data && !error && "Loading questions…"}
        {data &&
          (count
            ? `${String(count)} ${count === 1 ? "question is" : "questions are"} waiting.`
            : "Nothing is waiting for you.")}
      </p>
      {!data && !error && (
        <div className="mt-4 lg:w-1/2">
          <PotSkeleton />
        </div>
      )}
      {!quiet && <Problem text={error} retry={refresh} />}
      {answered.map(
        ({ id, state }) =>
          !final.has(state) && (
            <Follow key={id} id={id} api={api} onChange={keep} />
          ),
      )}
      {answered.length + blocking.length > 0 && (
        <ul className={cards}>{[...answered, ...blocking].map(card)}</ul>
      )}
      {idle.length > 0 && (
        <details className="more mt-5" open={Boolean(sessionId)}>
          <summary className="min-h-9 rounded-small text-body font-medium text-muted-foreground hover:text-foreground">
            {String(idle.length)} idle{" "}
            {idle.length === 1 ? "session" : "sessions"} can take a message
          </summary>
          <ul className={cards}>{idle.map(card)}</ul>
        </details>
      )}
    </section>
  );
}
