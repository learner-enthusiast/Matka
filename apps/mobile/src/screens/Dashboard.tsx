import { useCallback, useMemo, useState, type ReactNode } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from "react-native";
import {
  agentNames,
  duration,
  endNames,
  ends,
  exactly,
  exampleFacts,
  kindNames,
  kinds,
  median,
  rangeKeys,
  ranges,
  readPages,
  toAsks,
  toBuckets,
  toShares,
  toSpeeds,
  toSteps,
  toWeek,
  within,
  type Api,
  type Ask,
  type Bucket,
  type End,
  type Kind,
  type Range,
  type Share,
} from "@matka/client";
import { nativeColors as colors } from "@matka/design-tokens";
import type { ActivityEntry, AuditEntry } from "@matka/protocol";
import { useAccount } from "../lib/account";
import { useScreenResource } from "../lib/live";
import { Badge, Button, Card, Heading, Muted, Problem, useNow } from "../ui";
import { Loading } from "../ui/Mark";

/** Each page has 100 entries. More would take too long on a phone. */
const PAGES = 4;
const READ_AGAIN_MS = 30_000;
const kindColors: Record<Kind, string> = {
  ...{ read: colors["chart-read"], edit: colors["chart-edit"] },
  ...{ run: colors["chart-run"], ask: colors["chart-ask"] },
};
const endColors: Record<End, string> = {
  ...{ approved: colors["chart-read"], denied: colors["chart-no"] },
  ...{ written: colors["chart-edit"], missed: colors["chart-none"] },
};
const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const oldest = (times: readonly string[]) =>
  Math.min(...times.map((time) => Date.parse(time)));

/** What the graphs need, and since when all of it was read. */
async function read(api: Api, signal: AbortSignal) {
  const [activity, audit] = await Promise.all([
    readPages<ActivityEntry>(PAGES, (cursor) =>
      api.sessions.activity.query({ cursor, limit: 100 }, { signal }),
    ),
    readPages<AuditEntry>(PAGES, (cursor) =>
      api.interventions.audit.query({ cursor, limit: 100 }, { signal }),
    ),
  ]);
  return {
    steps: toSteps(activity.items),
    asks: toAsks(audit.items),
    since: Math.max(
      activity.more ? oldest(activity.items.map((e) => e.occurredAt)) : 0,
      audit.more ? oldest(audit.items.map(({ at }) => at)) : 0,
    ),
  };
}

export function Dashboard() {
  const { api } = useAccount();
  const [range, setRange] = useState<Range>("week");
  const [agent, setAgent] = useState("");
  const [example, setExample] = useState(false);
  const now = useNow(60_000);
  const { data, error, refresh } = useScreenResource(
    useCallback(
      ({ signal }: { signal: AbortSignal }) => read(api, signal),
      [api],
    ),
    ({ type }) => type === "session" || type === "intervention",
    READ_AGAIN_MS,
  );
  const facts = useMemo(
    () => (example ? { ...exampleFacts(Date.now()), since: 0 } : data),
    [example, data],
  );
  const shown = useMemo(() => {
    if (!facts) return undefined;
    const start = toBuckets([], range, now)[0]?.at ?? 0;
    const from = Math.max(start, facts.since);
    const all = within(facts.steps, { agent: "", machine: "" }, from);
    const steps = within(all, { agent, machine: "" });
    return {
      ...{ steps, cut: facts.since > start },
      asks: within(facts.asks, { agent, machine: "" }, from),
      buckets: toBuckets(steps, range, now),
      byAgent: toShares(all, (step) => [step.agent, agentNames[step.agent]]),
      byMachine: toShares(steps, ({ machine }) => [machine.id, machine.name]),
    };
  }, [facts, range, agent, now]);
  const nothing = data && !data.steps.length && !data.asks.length;
  return (
    <ScrollView
      contentContainerStyle={{ padding: 16, gap: 12 }}
      refreshControl={
        <RefreshControl
          refreshing={false}
          tintColor={colors.foreground}
          onRefresh={() => void refresh()}
        />
      }
    >
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel="Period"
        className="flex-row gap-1 rounded-control border border-border bg-well p-1"
      >
        {rangeKeys.map((key) => (
          <Pressable
            key={key}
            accessibilityRole="radio"
            accessibilityState={{ checked: key === range }}
            className={`min-h-12 flex-1 items-center justify-center rounded-control px-2 ${key === range ? "bg-foreground" : "active:bg-hover"}`}
            onPress={() => {
              setRange(key);
            }}
          >
            <Text
              maxFontSizeMultiplier={1.4}
              className={`text-body font-semibold ${key === range ? "text-background" : "text-muted-foreground"}`}
            >
              {ranges[key].name}
            </Text>
          </Pressable>
        ))}
      </View>
      {example ? null : <Problem text={error} retry={refresh} />}
      {!shown && !error ? (
        <Loading>Counting what your agents did…</Loading>
      ) : null}
      {nothing || example ? (
        <Card className="gap-3">
          <Text className="text-body text-foreground">
            {example
              ? "These numbers are invented. They show what this page can tell you."
              : "Nothing to count yet. Your numbers appear here once you share a session."}
          </Text>
          <Button
            title={example ? "Show my sessions" : "Show an example"}
            className="self-start"
            onPress={() => {
              setAgent("");
              setExample(!example);
            }}
          />
        </Card>
      ) : null}
      {shown && facts && (!nothing || example) ? (
        <>
          {shown.cut ? (
            <Muted>
              Counts your newest activity, back to{" "}
              {exactly(new Date(facts.since).toISOString())}.
            </Muted>
          ) : null}
          {agent ? (
            <Button
              title={`Only ${shown.byAgent.find(({ id }) => id === agent)?.name ?? agent}. Show all agents`}
              className="self-start"
              onPress={() => {
                setAgent("");
              }}
            />
          ) : null}
          <View className="flex-row gap-3">
            <Tile
              name="Steps by agents"
              value={shown.steps
                .filter(({ kind }) => kind && kind !== "ask")
                .length.toLocaleString()}
            />
            <Tile
              name="Your usual answer time"
              value={duration(
                median(shown.asks.flatMap(({ seconds }) => seconds ?? [])),
              )}
            />
          </View>
          <Graph title="What they did" example={example}>
            <Steps buckets={shown.buckets} />
          </Graph>
          <Graph title="Your answers" example={example}>
            <Answers asks={shown.asks} />
          </Graph>
          <Graph title="Answer speed" example={example}>
            <Bars
              rows={toSpeeds(shown.asks).map((row) => ({
                ...{ ...row, id: row.name },
              }))}
              color={colors["chart-read"]}
            />
          </Graph>
          <Graph title="When they work" example={example}>
            <Week week={toWeek(shown.steps)} />
          </Graph>
          <Graph title="By agent" example={example}>
            <Bars
              rows={shown.byAgent}
              color={colors["chart-edit"]}
              chosen={agent}
              onChoose={(id) => {
                setAgent(id === agent ? "" : id);
              }}
            />
          </Graph>
          <Graph title="By machine" example={example}>
            <Bars rows={shown.byMachine} color={colors["chart-edit"]} />
          </Graph>
        </>
      ) : null}
    </ScrollView>
  );
}

const Tile = ({ name, value }: { name: string; value: string }) => (
  <View
    accessible
    className="flex-1 justify-between gap-2 rounded-panel border border-border bg-card p-4"
  >
    <Muted>{name}</Muted>
    <Text
      numberOfLines={1}
      adjustsFontSizeToFit
      className="font-display text-title text-foreground"
    >
      {value}
    </Text>
  </View>
);

const Graph = ({
  title,
  example,
  children,
}: {
  title: string;
  example: boolean;
  children: ReactNode;
}) => (
  <Card className="gap-4">
    <View className="flex-row flex-wrap items-center gap-3">
      <Heading>{title}</Heading>
      {example ? <Badge tone="rest">Example</Badge> : null}
    </View>
    {children}
  </Card>
);

const Legend = ({
  rows,
}: {
  rows: readonly (readonly [color: string, name: string, count: number])[];
}) => (
  <View className="gap-2">
    {rows.map(([color, name, count]) => (
      <View key={name} accessible className="flex-row items-center gap-2">
        <View
          className="h-3 w-3 rounded-small"
          style={{ backgroundColor: color }}
        />
        <Text className="shrink grow text-body text-foreground">{name}</Text>
        <Text className="text-body font-semibold text-foreground">
          {count.toLocaleString()}
        </Text>
      </View>
    ))}
  </View>
);

/** One column for each part of the period. The legend says the same. */
function Steps({ buckets }: { buckets: readonly Bucket[] }) {
  const total = (bucket: Bucket) =>
    kinds.reduce((sum, kind) => sum + bucket[kind], 0);
  const highest = Math.max(1, ...buckets.map(total));
  const first = buckets[0];
  const when = (at: number) =>
    new Date(at).toLocaleDateString(undefined, {
      ...{ weekday: "short", day: "numeric", month: "short" },
    });
  return (
    <>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`At most ${String(highest)} steps at a time`}
        className="gap-1"
      >
        <View
          className="flex-row items-end border-b border-strong"
          style={{ height: 150, gap: 2 }}
        >
          {buckets.map((bucket) => (
            <View
              key={bucket.at}
              className="flex-1 flex-col-reverse overflow-hidden"
              style={{
                height: `${(total(bucket) / highest) * 100}%`,
                borderTopLeftRadius: 3,
                borderTopRightRadius: 3,
              }}
            >
              {kinds.map((kind) => (
                <View
                  key={kind}
                  style={{
                    flex: bucket[kind],
                    backgroundColor: kindColors[kind],
                  }}
                />
              ))}
            </View>
          ))}
        </View>
        <View className="flex-row justify-between">
          <Text className="text-caption text-muted-foreground">
            {first ? when(first.at) : ""}
          </Text>
          <Text className="text-caption text-muted-foreground">Now</Text>
        </View>
      </View>
      <Legend
        rows={kinds.map((kind) => [
          kindColors[kind],
          kindNames[kind],
          buckets.reduce((sum, bucket) => sum + bucket[kind], 0),
        ])}
      />
    </>
  );
}

function Answers({ asks }: { asks: readonly Ask[] }) {
  const over = asks.filter(({ end }) => end);
  if (!over.length) return <Muted>No question was settled in this time.</Muted>;
  const count = (wanted: End) =>
    over.filter(({ end }) => end === wanted).length;
  return (
    <>
      <View
        accessible={false}
        className="h-6 flex-row overflow-hidden rounded-control"
        style={{ gap: 2 }}
      >
        {ends.map((end) => (
          <View
            key={end}
            style={{ flex: count(end), backgroundColor: endColors[end] }}
          />
        ))}
      </View>
      <Legend
        rows={ends.map((end) => [endColors[end], endNames[end], count(end)])}
      />
    </>
  );
}

function Bars({
  rows,
  color,
  chosen,
  onChoose,
}: {
  rows: readonly Share[];
  color: string;
  chosen?: string;
  onChoose?: (id: string) => void;
}) {
  const highest = Math.max(1, ...rows.map(({ count }) => count));
  if (!rows.length) return <Muted>Nothing in this time.</Muted>;
  return (
    <View className="gap-2">
      {rows.map(({ id, name, count }) => (
        <Pressable
          key={id}
          disabled={!onChoose}
          accessibilityRole={onChoose ? "button" : undefined}
          accessibilityLabel={`${name}: ${String(count)}`}
          accessibilityHint={onChoose ? "Shows only this one" : undefined}
          accessibilityState={onChoose ? { selected: id === chosen } : {}}
          className={`justify-center gap-1 ${onChoose ? "min-h-12 active:opacity-60" : ""}`}
          style={chosen && id !== chosen ? { opacity: 0.45 } : undefined}
          onPress={() => onChoose?.(id)}
        >
          <View className="flex-row justify-between gap-3">
            <Text className="shrink text-body text-foreground">{name}</Text>
            <Text className="text-body font-semibold text-foreground">
              {count.toLocaleString()}
            </Text>
          </View>
          <View className="h-2 overflow-hidden rounded-full bg-well">
            <View
              className="h-2 rounded-full"
              style={{
                width: `${(count / highest) * 100}%`,
                backgroundColor: color,
              }}
            />
          </View>
        </Pressable>
      ))}
    </View>
  );
}

/** Rows are days, columns are hours. The busiest hour is the brightest. */
function Week({ week }: { week: readonly (readonly number[])[] }) {
  const highest = Math.max(1, ...week.flat());
  const sums = week.map((row) => row.reduce((sum, count) => sum + count, 0));
  const busiest = sums.indexOf(Math.max(...sums));
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={
        sums[busiest]
          ? `Most happened on ${days[busiest] ?? ""}`
          : "Nothing in this time"
      }
      style={{ gap: 3 }}
    >
      {week.map((row, day) => (
        <View
          key={days[day]}
          className="flex-row items-center"
          style={{ gap: 2 }}
        >
          <Text
            maxFontSizeMultiplier={1.1}
            className="text-caption text-muted-foreground"
            style={{ width: 36 }}
          >
            {days[day]}
          </Text>
          {row.map((count, hour) => (
            <View
              key={hour}
              className="flex-1 bg-input"
              style={{
                ...{ height: 18, borderRadius: 3 },
                ...(count
                  ? {
                      backgroundColor: colors["chart-read"],
                      opacity: 0.3 + (0.7 * count) / highest,
                    }
                  : {}),
              }}
            />
          ))}
        </View>
      ))}
      <View className="flex-row justify-between" style={{ paddingLeft: 38 }}>
        {["0:00", "6:00", "12:00", "18:00", "24:00"].map((hour) => (
          <Text
            key={hour}
            maxFontSizeMultiplier={1.1}
            className="text-caption text-muted-foreground"
          >
            {hour}
          </Text>
        ))}
      </View>
    </View>
  );
}
