"use client";
import { useMemo, useState, type ReactNode } from "react";
import { ChartColumnIcon, Table2Icon } from "lucide-react";
import { cn } from "cn";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { muted, panel } from "../look";
import { endColors, Ends } from "./Charts";
import {
  endNames,
  ends,
  toWeek,
  type Ask,
  type Share,
  type Step,
} from "@matka/client";

/** A few options of which one holds. */
export function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex max-w-full gap-1 rounded-control border border-border bg-well p-1"
    >
      {options.map(([key, name]) => (
        <button
          key={key}
          type="button"
          aria-pressed={key === value}
          onClick={() => {
            onChange(key);
          }}
          className="min-h-8 rounded-[0.4375rem] px-3 leading-none font-semibold whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground aria-pressed:bg-foreground aria-pressed:text-background pointer-coarse:min-h-11"
        >
          {name}
        </button>
      ))}
    </div>
  );
}

export const Tile = ({
  name,
  value,
  ask = false,
  children,
}: {
  name: string;
  value: ReactNode;
  /** It waits for the person. */
  ask?: boolean;
  children: ReactNode;
}) => (
  <div className={cn(panel, "flex flex-col p-4 sm:p-5", ask && "border-ask")}>
    <dt className="leading-6 text-muted-foreground">{name}</dt>
    <dd className="mt-auto pt-2">
      <span className="block text-[1.75rem] leading-9 font-bold sm:text-[2.25rem] sm:leading-11">
        {value}
      </span>
      <span className="mt-1 block leading-6 text-muted-foreground">
        {children}
      </span>
    </dd>
  </div>
);

/** One graph, and the same numbers as a table. */
export function Card({
  title,
  example,
  table,
  className,
  children,
}: {
  title: string;
  example: boolean;
  table?: {
    head: readonly string[];
    rows: readonly (readonly ReactNode[])[];
  };
  className?: string;
  children: ReactNode;
}) {
  const [asTable, setAsTable] = useState(false);
  const Icon = asTable ? ChartColumnIcon : Table2Icon;
  return (
    <section
      aria-label={title}
      className={cn(panel, "flex min-w-0 flex-col p-4 sm:p-5", className)}
    >
      <div className="mb-4 flex min-h-10 flex-wrap items-center gap-x-2.5 gap-y-1">
        <h2 className="text-heading leading-7 font-bold">{title}</h2>
        {example && <Badge variant="rest">Example</Badge>}
        {table && (
          <button
            type="button"
            onClick={() => {
              setAsTable(!asTable);
            }}
            className={buttonVariants({
              variant: "ghost",
              size: "sm",
              className: "-mr-2 ml-auto px-2 text-muted-foreground",
            })}
          >
            <Icon aria-hidden data-icon="inline-start" />
            {asTable ? "Graph" : "Table"}
            <span className="sr-only"> of {title}</span>
          </button>
        )}
      </div>
      {asTable && table ? (
        <div
          tabIndex={0}
          role="region"
          aria-label={`${title}, as a table`}
          className="max-h-96 overflow-auto rounded-control border border-border"
        >
          <table className="w-full text-left leading-6">
            <thead className="sticky top-0 bg-input">
              <tr>
                {table.head.map((name) => (
                  <th
                    key={name}
                    scope="col"
                    className="px-3 py-2 font-semibold"
                  >
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {table.rows.map((row, index) => (
                <tr key={index}>
                  {row.map((value, column) => (
                    <td key={column} className="px-3 py-1.5 tabular-nums">
                      {value}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        children
      )}
    </section>
  );
}

export function Answers({
  asks,
  example,
}: {
  asks: readonly Ask[];
  example: boolean;
}) {
  const over = asks.filter(({ end }) => end !== null);
  const count = (key: Ask["end"]) =>
    over.filter(({ end }) => end === key).length;
  const counts = {
    ...{ approved: count("approved"), denied: count("denied") },
    ...{ written: count("written"), missed: count("missed") },
  };
  return (
    <Card title="Your answers" example={example}>
      {over.length === 0 ? (
        <p className={muted}>No question was settled in this time.</p>
      ) : (
        <>
          <Ends counts={counts}>
            <strong className="text-[2rem] leading-9">
              {over.length.toLocaleString()}
            </strong>
            <span className="text-muted-foreground">
              {over.length === 1 ? "question" : "questions"}
            </span>
          </Ends>
          <ul className="mt-5 flex flex-col gap-2">
            {ends.map((end) => (
              <li key={end} className="flex items-center gap-2.5 leading-6">
                <span
                  aria-hidden
                  className="size-2.5 rounded-[3px]"
                  style={{ background: endColors[end] }}
                />
                {endNames[end]}
                <span className="ml-auto font-semibold tabular-nums">
                  {counts[end].toLocaleString()}
                </span>
                <span className="w-11 text-right text-muted-foreground tabular-nums">
                  {Math.round((100 * counts[end]) / over.length)}%
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

// January 1, 2024 was a Monday.
const names = (weekday: "short" | "long") => {
  const format = new Intl.DateTimeFormat(undefined, { weekday });
  return Array.from({ length: 7 }, (_, day) =>
    format.format(new Date(2024, 0, day + 1)),
  );
};
const shortDays = names("short");
const longDays = names("long");
const atHour = (format: Intl.DateTimeFormat) => (hour: number) =>
  format.format(new Date(2024, 0, 1, hour));
const hourName = atHour(
  new Intl.DateTimeFormat(undefined, { timeStyle: "short" }),
);
const shortHour = atHour(
  new Intl.DateTimeFormat(undefined, { hour: "numeric" }),
);
const shades = [0, 28, 50, 74, 100];
const shadeColor = (strength: number) =>
  `color-mix(in oklab, var(--color-reply) ${String(strength)}%, var(--color-input))`;

export function Week({
  steps,
  example,
  className,
}: {
  steps: readonly Step[];
  example: boolean;
  className: string;
}) {
  const week = useMemo(() => toWeek(steps), [steps]);
  const [over, setOver] = useState<readonly [day: number, hour: number]>();
  const top = Math.max(...week.flat());
  const busiest = week.flatMap((row, day) =>
    row.flatMap((count, hour) => (count === top ? [[day, hour] as const] : [])),
  )[0] ?? [0, 0];
  const [day, hour] = over ?? busiest;
  const count = week[day]?.[hour] ?? 0;
  return (
    <Card
      title="When they work"
      example={example}
      className={className}
      table={{
        head: ["Day", "Night", "Morning", "Afternoon", "Evening"],
        rows: week.map((row, index) => [
          longDays[index],
          ...[0, 6, 12, 18].map((from) =>
            row
              .slice(from, from + 6)
              .reduce((sum, value) => sum + value, 0)
              .toLocaleString(),
          ),
        ]),
      }}
    >
      {top === 0 ? (
        <p className={muted}>Nothing happened in this period.</p>
      ) : (
        <>
          <div
            role="img"
            aria-label={`Steps by day and hour. Most on ${longDays[busiest[0]] ?? ""} at ${hourName(busiest[1])}.`}
            className="flex flex-1 flex-col justify-center gap-[3px]"
            onPointerLeave={() => {
              setOver(undefined);
            }}
          >
            {week.map((row, rowDay) => (
              <div
                key={rowDay}
                className="flex items-center gap-[2px] sm:gap-[3px]"
              >
                <span className="w-10 shrink-0 text-sm text-muted-foreground">
                  {shortDays[rowDay]}
                </span>
                {row.map((value, column) => (
                  <span
                    key={column}
                    onPointerEnter={() => {
                      setOver([rowDay, column]);
                    }}
                    className={cn(
                      "pops h-6 min-w-0 flex-1 rounded-[3px] transition-colors duration-500",
                      day === rowDay &&
                        hour === column &&
                        "outline-2 outline-foreground",
                    )}
                    style={{
                      animationDelay: `${String((rowDay + column) * 14)}ms`,
                      background: shadeColor(
                        shades[Math.ceil((value / top) * 4)] ?? 0,
                      ),
                    }}
                  />
                ))}
              </div>
            ))}
            <div className="mt-1 flex pl-[42px] text-sm text-muted-foreground sm:pl-[43px]">
              {[0, 6, 12, 18].map((from) => (
                <span key={from} className="flex-1 tabular-nums">
                  {shortHour(from)}
                </span>
              ))}
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
            <p className={muted}>
              {!over && "Busiest: "}
              <strong className="text-foreground">
                {longDays[day]}, {hourName(hour)}
              </strong>
              , {count.toLocaleString()} {count === 1 ? "step" : "steps"}
            </p>
            <p
              aria-hidden
              className="flex items-center gap-1 text-sm text-muted-foreground"
            >
              <span className="mr-1">Fewer</span>
              {shades.map((strength) => (
                <span
                  key={strength}
                  className="size-3.5 rounded-[3px]"
                  style={{ background: shadeColor(strength) }}
                />
              ))}
              <span className="ml-1">More</span>
            </p>
          </div>
        </>
      )}
    </Card>
  );
}

/** Bars that also choose what the whole page is about. */
export function Shares({
  title,
  example,
  rows,
  chosen,
  onChoose,
}: {
  title: string;
  example: boolean;
  rows: readonly Share[];
  chosen: string;
  onChoose: (id: string) => void;
}) {
  const top = rows[0]?.count ?? 1;
  return (
    <Card title={title} example={example}>
      {rows.length === 0 ? (
        <p className={muted}>Nothing happened in this time.</p>
      ) : (
        <ul className="-mx-2 flex flex-col">
          {rows.map(({ id, name, count }) => {
            const faded = chosen !== "" && chosen !== id;
            return (
              <li key={id}>
                <button
                  type="button"
                  aria-pressed={chosen === id}
                  onClick={() => {
                    onChoose(chosen === id ? "" : id);
                  }}
                  className={cn(
                    "block w-full rounded-control px-2 py-2 text-left leading-6 transition-colors hover:bg-input",
                    faded && "text-muted-foreground",
                  )}
                >
                  <span className="flex justify-between gap-4">
                    <span className="min-w-0 font-medium break-words">
                      {name}
                    </span>
                    <span className="font-semibold tabular-nums">
                      {count.toLocaleString()}
                    </span>
                  </span>
                  <span
                    aria-hidden
                    className="mt-1.5 block h-2 overflow-hidden rounded-full bg-background"
                  >
                    <span
                      className="grows block h-full rounded-full bg-chart-read transition-[width,opacity] duration-500 ease-settle"
                      style={{
                        width: `${String((100 * count) / top)}%`,
                        opacity: faded ? 0.35 : 1,
                      }}
                    />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
