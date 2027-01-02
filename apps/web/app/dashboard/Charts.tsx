"use client";
import { useSyncExternalStore, type ReactNode } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  endNames,
  ends,
  kindNames,
  kinds,
  type Bucket,
  type End,
  type Kind,
  type Range,
} from "@matka/client";

export const kindColors: Record<Kind, string> = {
  read: "var(--color-chart-read)",
  edit: "var(--color-chart-edit)",
  run: "var(--color-chart-run)",
  ask: "var(--color-chart-ask)",
};
export const endColors: Record<End, string> = {
  approved: "var(--color-chart-read)",
  denied: "var(--color-chart-no)",
  written: "var(--color-chart-edit)",
  missed: "var(--color-chart-none)",
};

const still = "(prefers-reduced-motion: reduce)";
/** Whether graphs may move. */
const useMotion = () =>
  useSyncExternalStore(
    (changed) => {
      const media = window.matchMedia(still);
      media.addEventListener("change", changed);
      return () => {
        media.removeEventListener("change", changed);
      };
    },
    () => !window.matchMedia(still).matches,
    () => false,
  );

const clock = new Intl.DateTimeFormat(undefined, { timeStyle: "short" });
const weekday = new Intl.DateTimeFormat(undefined, { weekday: "short" });
const date = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
});
const long = new Intl.DateTimeFormat(undefined, {
  ...{ weekday: "short", month: "short", day: "numeric" },
});
export const periodName = ({ at, until }: Bucket, range: Range) =>
  range === "month"
    ? long.format(at)
    : `${long.format(at)}, ${clock.format(at)} to ${clock.format(until)}`;

const axis = {
  tick: { fill: "var(--color-muted-foreground)", fontSize: 14 },
  ...{ tickLine: false, axisLine: false },
};

/** What a graph says about the place under the pointer. */
function Note({
  title,
  rows,
}: {
  title: string;
  rows: readonly (readonly [name: string, value: number, color: string])[];
}) {
  return (
    <div className="rounded-control border border-strong bg-background px-3.5 py-2.5 text-sm leading-6 shadow-[0_8px_24px_#0a0a0b99]">
      <p className="font-semibold">{title}</p>
      {rows.map(([name, value, color]) => (
        <p key={name} className="flex items-center gap-2">
          <span
            aria-hidden
            className="h-0.5 w-3 rounded-full"
            style={{ background: color }}
          />
          <strong className="tabular-nums">{value.toLocaleString()}</strong>
          <span className="text-muted-foreground">{name}</span>
        </p>
      ))}
    </div>
  );
}

const Frame = ({
  height,
  children,
}: {
  height: number;
  children: ReactNode;
}) => (
  <div style={{ height }} className="w-full min-w-0">
    <ResponsiveContainer
      width="100%"
      height="100%"
      initialDimension={{ width: 320, height }}
    >
      {children}
    </ResponsiveContainer>
  </div>
);

export function Steps({
  buckets,
  range,
  shown,
  picked,
  onPick,
}: {
  buckets: Bucket[];
  range: Range;
  shown: readonly Kind[];
  picked: number | null;
  onPick: (at: number) => void;
}) {
  const motion = useMotion();
  const ticks = buckets
    .filter(({ at }, index) =>
      range === "week"
        ? new Date(at).getHours() === 0
        : index % (range === "day" ? 4 : 5) === 0,
    )
    .map(({ at }) => at);
  const format = { day: clock, week: weekday, month: date }[range];
  return (
    <Frame height={300}>
      <BarChart
        data={buckets}
        margin={{ top: 8, right: 0, bottom: 0, left: -12 }}
        barCategoryGap="18%"
        className="cursor-pointer"
        onClick={(_, { currentTarget, clientX }) => {
          // The graph itself only knows a column after the pointer has moved.
          const plot = currentTarget
            .querySelector(".recharts-cartesian-grid")
            ?.getBoundingClientRect();
          if (!plot) return;
          const part = (clientX - plot.left) / plot.width;
          const bucket = buckets[Math.floor(part * buckets.length)];
          if (bucket) onPick(bucket.at);
        }}
      >
        <CartesianGrid vertical={false} stroke="var(--color-border)" />
        <XAxis
          {...axis}
          dataKey="at"
          ticks={ticks}
          interval="preserveStartEnd"
          minTickGap={8}
          tickMargin={10}
          tickFormatter={(at: number) => format.format(at)}
        />
        <YAxis {...axis} allowDecimals={false} width={52} />
        <Tooltip
          cursor={{ fill: "var(--color-input)", stroke: "none" }}
          isAnimationActive={motion}
          animationDuration={120}
          content={({ active, label }) => {
            const bucket = buckets.find(({ at }) => at === label);
            return active && bucket ? (
              <Note
                title={periodName(bucket, range)}
                rows={shown
                  .toReversed()
                  .map(
                    (kind) =>
                      [
                        kindNames[kind],
                        bucket[kind],
                        kindColors[kind],
                      ] as const,
                  )}
              />
            ) : null;
          }}
        />
        {kinds.map((kind) => (
          <Bar
            key={kind}
            dataKey={kind}
            name={kindNames[kind]}
            hide={!shown.includes(kind)}
            stackId="all"
            maxBarSize={24}
            radius={3}
            fill={kindColors[kind]}
            stroke="var(--color-card)"
            strokeWidth={1.5}
            isAnimationActive={motion}
            animationDuration={500}
          >
            {buckets.map(({ at }) => (
              <Cell
                key={at}
                fillOpacity={picked === null || picked === at ? 1 : 0.3}
              />
            ))}
          </Bar>
        ))}
      </BarChart>
    </Frame>
  );
}

export function Ends({
  counts,
  children,
}: {
  counts: Record<End, number>;
  /** In the middle of the ring. */
  children: ReactNode;
}) {
  const motion = useMotion();
  const data = ends
    .map((end) => ({ end, count: counts[end] }))
    .filter(({ count }) => count > 0);
  return (
    <div className="relative">
      <Frame height={208}>
        <PieChart>
          <Tooltip
            isAnimationActive={motion}
            animationDuration={120}
            wrapperStyle={{ zIndex: 1 }}
            content={({ active, payload }) => {
              const part = data.find(({ end }) => end === payload[0]?.name);
              return active && part ? (
                <Note
                  title="Questions"
                  rows={[[endNames[part.end], part.count, endColors[part.end]]]}
                />
              ) : null;
            }}
          />
          <Pie
            data={data}
            dataKey="count"
            nameKey="end"
            innerRadius={72}
            outerRadius={98}
            startAngle={90}
            endAngle={-270}
            paddingAngle={data.length > 1 ? 2 : 0}
            cornerRadius={4}
            stroke="none"
            isAnimationActive={motion}
            animationDuration={500}
          >
            {data.map(({ end }) => (
              <Cell key={end} fill={endColors[end]} />
            ))}
          </Pie>
        </PieChart>
      </Frame>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        {children}
      </div>
    </div>
  );
}

export function Speeds({
  speeds,
}: {
  speeds: { name: string; count: number }[];
}) {
  const motion = useMotion();
  return (
    <Frame height={224}>
      <BarChart
        layout="vertical"
        data={speeds}
        margin={{ top: 0, right: 40, bottom: 0, left: 0 }}
      >
        <XAxis type="number" hide />
        <YAxis {...axis} type="category" dataKey="name" width={96} />
        <Tooltip
          cursor={{ fill: "var(--color-input)", stroke: "none" }}
          isAnimationActive={motion}
          animationDuration={120}
          content={({ active, label }) => {
            const row = speeds.find(({ name }) => name === label);
            return active && row ? (
              <Note
                title={row.name}
                rows={[["answers", row.count, "var(--color-chart-read)"]]}
              />
            ) : null;
          }}
        />
        <Bar
          dataKey="count"
          barSize={18}
          radius={[0, 4, 4, 0]}
          fill="var(--color-chart-read)"
          isAnimationActive={motion}
          animationDuration={500}
        >
          <LabelList
            dataKey="count"
            position="right"
            fill="var(--color-foreground)"
            fontSize={14}
          />
        </Bar>
      </BarChart>
    </Frame>
  );
}
