"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { FlaskConicalIcon, XIcon } from "lucide-react";
import { cn } from "cn";
import {
  SESSIONS_PATH,
  type ActivityEntry,
  type AuditEntry,
} from "@matka/protocol";
import { agentNames, type Api, exactly, readPages } from "@matka/client";
import { CountUp } from "../CountUp";
import { LiveStatus, useResource } from "../Live";
import { Loading } from "../Loading";
import { muted, textLink } from "../look";
import { Button, PageHead, Problem, Select, useNow } from "../ui";
import { WithApi } from "../WithApi";
import { kindColors, periodName, Speeds, Steps } from "./Charts";
import {
  duration,
  exampleFacts,
  kindNames,
  kinds,
  median,
  rangeKeys,
  ranges,
  toAsks,
  toBuckets,
  toShares,
  toSpeeds,
  toSteps,
  within,
  type Kind,
} from "@matka/client";
import { Answers, Card, Choice, Shares, Tile, Week } from "./parts";
import type { View } from "./view";

/** Each page has 100 entries. More would take too long to read. */
const PAGES = 6;
const READ_AGAIN_MS = 30_000;

export function Dashboard({ view }: { view: View }) {
  return (
    <WithApi live>{(api) => <DashboardView api={api} start={view} />}</WithApi>
  );
}

const oldest = (times: readonly string[]) =>
  Math.min(...times.map((time) => Date.parse(time)));

/** What the graphs need, and since when all of it was read. */
async function read(api: Api, signal: AbortSignal) {
  const [activity, audit, open] = await Promise.all([
    readPages<ActivityEntry>(PAGES, (cursor) =>
      api.sessions.activity.query({ cursor, limit: 100 }, { signal }),
    ),
    readPages<AuditEntry>(PAGES, (cursor) =>
      api.interventions.audit.query({ cursor, limit: 100 }, { signal }),
    ),
    api.interventions.list.query({ scope: "open", limit: 100 }, { signal }),
  ]);
  return {
    steps: toSteps(activity.items),
    asks: toAsks(audit.items),
    waiting: open.items.filter(({ request }) => request.kind !== "reply")
      .length,
    since: Math.max(
      activity.more ? oldest(activity.items.map((e) => e.occurredAt)) : 0,
      audit.more ? oldest(audit.items.map(({ at }) => at)) : 0,
    ),
  };
}

export function DashboardView({ api, start }: { api: Api; start: View }) {
  const [view, setView] = useState(start);
  const [chosen, setChosen] = useState<"own" | "example">();
  const [picked, setPicked] = useState<number | null>(null);
  const [hidden, setHidden] = useState<readonly Kind[]>([]);
  const now = useNow(60_000);
  useEffect(() => {
    const query = new URLSearchParams(
      Object.entries(view).filter(
        ([key, value]) => value && !(key === "range" && value === "week"),
      ),
    ).toString();
    window.history.replaceState(
      window.history.state,
      "",
      window.location.pathname + (query ? `?${query}` : ""),
    );
  }, [view]);
  const { data, error, refresh } = useResource(
    useCallback(
      ({ signal }: { signal: AbortSignal }) => read(api, signal),
      [api],
    ),
    ({ type }) => type === "session" || type === "intervention",
    READ_AGAIN_MS,
  );
  const nothing = data?.steps.length === 0 && data.asks.length === 0;
  const source = chosen ?? (nothing ? "example" : "own");
  const isExample = source === "example";
  // Made once, so that the numbers stay while the clock goes on.
  const [example] = useState(() => ({
    ...exampleFacts(Date.now()),
    ...{ waiting: 2, since: 0 },
  }));
  const facts = isExample ? example : data;

  const change = (next: Partial<View>) => {
    setPicked(null);
    setView({ ...view, ...next });
  };
  const shown = kinds.filter((kind) => !hidden.includes(kind));
  const machines = useMemo(
    () =>
      new Map(
        [...(facts?.steps ?? []), ...(facts?.asks ?? [])].map(
          ({ machine }) => [machine.id, machine.name] as const,
        ),
      ),
    [facts],
  );
  const slice = useMemo(() => {
    if (!facts) return undefined;
    const start = toBuckets([], view.range, now)[0]?.at ?? 0;
    const from = Math.max(start, facts.since);
    const steps = within(facts.steps, view, from);
    const buckets = toBuckets(steps, view.range, now).filter(
      ({ until }) => until > from,
    );
    const bucket = buckets.find(({ at }) => at === picked);
    const inside = <T extends { at: number }>(items: T[]) =>
      bucket
        ? items.filter(({ at }) => at >= bucket.at && at < bucket.until)
        : items;
    return {
      ...{ buckets, bucket, steps },
      // What was read does not reach back to the start of the period.
      cut: facts.since > start,
      current: inside(steps),
      asks: inside(within(facts.asks, view, from)),
      // All are listed, so that another one can be chosen.
      byAgent: inside(within(facts.steps, { ...view, agent: "" }, from)),
      byMachine: inside(within(facts.steps, { ...view, machine: "" }, from)),
    };
  }, [facts, view, now, picked]);

  return (
    <div className="arrive w-full">
      <PageHead
        title="Dashboard"
        lead="What your agents did, and how you answered them."
        side={<LiveStatus />}
      />
      <div className="mt-8 flex flex-wrap items-end gap-4">
        <Choice
          label="Period"
          value={view.range}
          options={rangeKeys.map(
            (range) => [range, ranges[range].name] as const,
          )}
          onChange={(range) => {
            change({ range });
          }}
        />
        <div className="grid flex-1 basis-72 grid-cols-2 gap-3 sm:max-w-sm">
          <Select
            label="Agent"
            value={view.agent}
            onChange={(agent) => {
              change({ agent });
            }}
            options={[["", "Any agent"], ...Object.entries(agentNames)]}
          />
          <Select
            label="Machine"
            value={machines.has(view.machine) ? view.machine : ""}
            onChange={(machine) => {
              change({ machine });
            }}
            options={[["", "Any machine"], ...machines]}
          />
        </div>
        <div className="lg:ml-auto">
          <Choice
            label="Numbers from"
            value={source}
            options={[
              ["own", "Your sessions"],
              ["example", "Example"],
            ]}
            onChange={(next) => {
              setChosen(next);
              change({ agent: "", machine: "" });
            }}
          />
        </div>
      </div>
      {isExample && (
        <p className="mt-5 flex gap-3 rounded-control border border-dashed border-strong px-4 py-3 text-body leading-6">
          <FlaskConicalIcon aria-hidden className="mt-0.5 size-5 shrink-0" />
          <span>
            <strong>These numbers are invented.</strong> They show what this
            page can tell you.{" "}
            {nothing && "Yours appear here once you share a session. "}
            <Link href="/docs/setup" className={textLink}>
              How to share a session
            </Link>
          </span>
        </p>
      )}
      {!isExample && <Problem text={error} retry={refresh} />}
      {!slice && !error && <Loading>Counting what your agents did…</Loading>}
      {facts && slice && (
        <>
          {slice.cut && (
            <p className={"mt-5 " + muted}>
              Counts your newest activity, back to{" "}
              {exactly(new Date(facts.since).toISOString())}. What is older is
              on the Activity page.
            </p>
          )}
          {slice.steps.length + slice.asks.length === 0 && (
            <p className={"mt-5 " + muted}>
              Nothing happened in this period. Choose a longer one, or another
              agent or machine.
            </p>
          )}
          <Tiles
            {...{ facts, isExample }}
            {...{ steps: slice.current, asks: slice.asks }}
          />
          <div className="mt-4 grid gap-4 lg:grid-cols-3">
            <Card
              title="What they did"
              example={isExample}
              className="lg:col-span-2"
              table={{
                head: ["When", ...shown.map((kind) => kindNames[kind])],
                rows: slice.buckets.toReversed().map((bucket) => [
                  <button
                    key="pick"
                    type="button"
                    className={cn(textLink, "min-h-8 text-left")}
                    onClick={() => {
                      setPicked(bucket.at);
                    }}
                  >
                    {periodName(bucket, view.range)}
                  </button>,
                  ...shown.map((kind) => bucket[kind].toLocaleString()),
                ]),
              }}
            >
              <div
                role="group"
                aria-label="Shown in the graph"
                className="mb-4 flex flex-wrap gap-2"
              >
                {kinds.map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    aria-pressed={shown.includes(kind)}
                    // The last one stays, so the graph is never empty.
                    disabled={shown.length === 1 && shown[0] === kind}
                    onClick={() => {
                      setHidden(
                        hidden.includes(kind)
                          ? hidden.filter((other) => other !== kind)
                          : [...hidden, kind],
                      );
                    }}
                    className="inline-flex min-h-8 items-center gap-2 rounded-full border border-border px-3 text-sm leading-5 transition-colors hover:border-strong aria-[pressed=false]:text-muted-foreground aria-[pressed=false]:line-through pointer-coarse:min-h-11"
                  >
                    <span
                      aria-hidden
                      className="size-2.5 rounded-[3px]"
                      style={{
                        background: kindColors[kind],
                        opacity: shown.includes(kind) ? 1 : 0.3,
                      }}
                    />
                    {kindNames[kind]}
                  </button>
                ))}
              </div>
              <Steps
                buckets={slice.buckets}
                range={view.range}
                shown={shown}
                picked={slice.bucket?.at ?? null}
                onPick={(at) => {
                  setPicked(at === picked ? null : at);
                }}
              />
              <div
                role="status"
                className="mt-3 flex min-h-10 flex-wrap items-center gap-x-3 gap-y-2"
              >
                {slice.bucket ? (
                  <>
                    <p>
                      Everything but the week below is about{" "}
                      <strong>{periodName(slice.bucket, view.range)}</strong>.
                    </p>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setPicked(null);
                      }}
                    >
                      <XIcon aria-hidden data-icon="inline-start" />
                      Show the whole period
                    </Button>
                  </>
                ) : (
                  <p className={muted}>
                    Choose a column to see only that time.
                  </p>
                )}
              </div>
            </Card>
            <Answers asks={slice.asks} example={isExample} />
            <Week
              steps={slice.steps}
              example={isExample}
              className="lg:col-span-2"
            />
            <Card
              title="Answer speed"
              example={isExample}
              table={{
                head: ["Time", "Answers"],
                rows: toSpeeds(slice.asks).map(({ name, count }) => [
                  name,
                  count,
                ]),
              }}
            >
              <Speeds speeds={toSpeeds(slice.asks)} />
            </Card>
          </div>
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <Shares
              title="By agent"
              example={isExample}
              chosen={view.agent}
              rows={toShares(slice.byAgent, ({ agent }) => [
                agent,
                agentNames[agent],
              ])}
              onChoose={(agent) => {
                setView({ ...view, agent });
              }}
            />
            <Shares
              title="By machine"
              example={isExample}
              chosen={view.machine}
              rows={toShares(slice.byMachine, ({ machine }) => [
                machine.id,
                machine.name,
              ])}
              onChoose={(machine) => {
                setView({ ...view, machine });
              }}
            />
          </div>
        </>
      )}
    </div>
  );
}

function Tiles({
  facts,
  isExample,
  steps,
  asks,
}: {
  facts: { waiting: number };
  isExample: boolean;
  steps: ReturnType<typeof toSteps>;
  asks: ReturnType<typeof toAsks>;
}) {
  const sessions = new Set(steps.map(({ session }) => session)).size;
  const machines = new Set(steps.map(({ machine }) => machine.id)).size;
  return (
    <dl className="arrive mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
      <Tile
        name="Waiting for you now"
        value={<CountUp value={facts.waiting} />}
        ask={facts.waiting > 0}
      >
        {isExample ? (
          "In any session"
        ) : (
          <Link href={SESSIONS_PATH} className={textLink}>
            Open sessions
          </Link>
        )}
      </Tile>
      <Tile name="Sessions" value={<CountUp value={sessions} />}>
        On {machines} {machines === 1 ? "machine" : "machines"}
      </Tile>
      <Tile
        name="Steps by agents"
        value={
          <CountUp
            value={
              steps.filter(({ kind }) => kind !== null && kind !== "ask").length
            }
          />
        }
      >
        Each use of a tool
      </Tile>
      <Tile
        name="Your usual answer time"
        value={duration(median(asks.flatMap(({ seconds }) => seconds ?? [])))}
      >
        Half were faster
      </Tile>
    </dl>
  );
}
