import type {
  ActivityEntry,
  AuditEntry,
  SessionAgent,
  ToolCategory,
} from "@matka/protocol";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export const ranges = {
  day: { name: "24 hours", length: DAY, step: HOUR },
  week: { name: "7 days", length: 7 * DAY, step: 6 * HOUR },
  month: { name: "30 days", length: 30 * DAY, step: DAY },
} as const;
export const rangeKeys = ["day", "week", "month"] as const;
export type Range = (typeof rangeKeys)[number];

/** In the order in which they are stacked. Questions are on top. */
export const kinds = ["read", "edit", "run", "ask"] as const;
export type Kind = (typeof kinds)[number];
export const kindNames: Record<Kind, string> = {
  read: "Reading and searching",
  edit: "Edits",
  run: "Commands and other tools",
  ask: "Questions for you",
};
export const ends = ["approved", "denied", "written", "missed"] as const;
export type End = (typeof ends)[number];
export const endNames: Record<End, string> = {
  approved: "Approved",
  denied: "Denied",
  written: "Answered in words",
  missed: "Not answered here",
};

type Place = {
  at: number;
  agent: SessionAgent;
  machine: { id: string; name: string };
};
/** One thing that an agent did. */
export type Step = Place & { session: string; kind: Kind | null };
/** One question, and what became of it. Null while it waits. */
export type Ask = Place & { end: End | null; seconds: number | null };
export type Facts = { steps: Step[]; asks: Ask[] };

const tools: Record<ToolCategory, Kind> = {
  ...{ read: "read", search: "read", web: "read", edit: "edit" },
  ...{ shell: "run", agent: "run", mcp: "run", other: "run" },
};
export const toSteps = (entries: readonly ActivityEntry[]): Step[] =>
  entries.map(({ occurredAt, agent, machine, sessionId, event }) => ({
    ...{ at: Date.parse(occurredAt), agent, machine, session: sessionId },
    // A tool counts once, when it starts.
    kind:
      event?.type === "tool.started"
        ? tools[event.category]
        : event?.type === "permission.requested"
          ? "ask"
          : null,
  }));

/** Puts the entries of each question together. Messages are not questions. */
export function toAsks(entries: readonly AuditEntry[]): Ask[] {
  const found = new Map<string, AuditEntry[]>();
  for (const entry of entries)
    if (entry.kind !== "reply")
      found.set(entry.interventionId, [
        ...(found.get(entry.interventionId) ?? []),
        entry,
      ]);
  return [...found.values()].flatMap((parts) => {
    const asked = parts.find(({ action }) => action === "requested");
    const answer = parts.find(({ action }) => action === "answered");
    const first = asked ?? answer;
    // It began before what was read.
    if (!first) return [];
    const over = parts.some(({ action }) =>
      ["expired", "cancelled"].includes(action),
    );
    return {
      ...{ at: Date.parse(first.at), agent: first.agent },
      machine: first.machine,
      end: answer
        ? answer.outcome === "approve"
          ? "approved"
          : answer.outcome === "deny"
            ? "denied"
            : "written"
        : over
          ? "missed"
          : null,
      seconds:
        asked && answer
          ? Math.max(0, (Date.parse(answer.at) - Date.parse(asked.at)) / 1000)
          : null,
    } satisfies Ask;
  });
}

export type Filter = { agent: string; machine: string };
export const within = <T extends Place>(
  items: readonly T[],
  { agent, machine }: Filter,
  from = 0,
): T[] =>
  items.filter(
    (item) =>
      item.at >= from &&
      (!agent || item.agent === agent) &&
      (!machine || item.machine.id === machine),
  );

export type Bucket = { at: number; until: number } & Record<Kind, number>;
/** Counts per hour, quarter of a day or day, in the time of this place. */
export function toBuckets(
  steps: readonly Step[],
  range: Range,
  now: number,
): Bucket[] {
  const { length, step } = ranges[range];
  const start = new Date(now - length + step);
  // Whole hours and days of the clock on the wall.
  start.setMinutes(0, 0, 0);
  if (range !== "day")
    start.setHours(
      range === "month" ? 0 : Math.floor(start.getHours() / 6) * 6,
    );
  const result: Bucket[] = [];
  const next = new Date(start);
  while (next.getTime() <= now) {
    const at = next.getTime();
    if (range === "month") next.setDate(next.getDate() + 1);
    else next.setHours(next.getHours() + step / HOUR);
    const until = next.getTime();
    result.push({ at, until, read: 0, edit: 0, run: 0, ask: 0 });
  }
  for (const { at, kind } of steps) {
    if (!kind) continue;
    const bucket = result.filter((candidate) => candidate.at <= at).at(-1);
    if (bucket) bucket[kind]++;
  }
  return result;
}

/** Rows are the days from Monday, columns are the hours. */
export function toWeek(steps: readonly Step[]): number[][] {
  const week = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  for (const { at, kind } of steps) {
    const when = new Date(at);
    const row = week[(when.getDay() + 6) % 7];
    if (kind && row) row[when.getHours()] = (row[when.getHours()] ?? 0) + 1;
  }
  return week;
}

export const speeds = [
  ["Under 10 s", 10],
  ["10 to 30 s", 30],
  ["30 to 60 s", 60],
  ["1 to 5 min", 300],
  ["Over 5 min", Infinity],
] as const;
export const toSpeeds = (asks: readonly Ask[]) =>
  speeds.map(([name, below], index) => ({
    name,
    count: asks.filter(
      ({ seconds }) =>
        seconds !== null &&
        seconds < below &&
        seconds >= (speeds[index - 1]?.[1] ?? 0),
    ).length,
  }));

export function median(values: readonly number[]): number | null {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  const upper = sorted[middle];
  if (upper === undefined) return null;
  return sorted.length % 2
    ? upper
    : ((sorted[middle - 1] ?? upper) + upper) / 2;
}
export function duration(value: number | null): string {
  if (value === null) return "None yet";
  const seconds = Math.round(value);
  if (seconds < 60) return `${String(seconds)} s`;
  if (seconds >= 3600) return `${(seconds / 3600).toFixed(1)} h`;
  const rest = seconds % 60;
  return (
    `${String(Math.floor(seconds / 60))} min` +
    (rest ? ` ${String(rest)} s` : "")
  );
}

export type Share = { id: string; name: string; count: number };
/** How often each one occurs, most first. */
export function toShares(
  steps: readonly Step[],
  key: (step: Step) => readonly [id: string, name: string],
): Share[] {
  const counts = new Map<string, Share>();
  for (const step of steps) {
    if (!step.kind) continue;
    const [id, name] = key(step);
    const old = counts.get(id);
    counts.set(id, { id, name, count: (old?.count ?? 0) + 1 });
  }
  return [...counts.values()].sort((a, b) => b.count - a.count);
}

const exampleAgents = [
  ...(["claude_code", "claude_code", "claude_code", "codex"] as const),
  ...(["codex", "gemini", "cursor", "grok"] as const),
] as const;
const exampleMachines: [Place["machine"], ...Place["machine"][]] = [
  { id: "example-laptop", name: "laptop" },
  { id: "example-workstation", name: "workstation" },
  { id: "example-server", name: "home-server" },
];

/** Invented, and always the same. The page says so wherever it is shown. */
export function exampleFacts(now: number): Facts {
  let seed = 20_270_102;
  const random = () => {
    seed = (seed * 1_664_525 + 1_013_904_223) % 4_294_967_296;
    return seed / 4_294_967_296;
  };
  const pick = <T>(items: readonly [T, ...T[]]) =>
    items[Math.floor(random() * items.length)] ?? items[0];
  const facts: Facts = { steps: [], asks: [] };
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  for (let day = 31; day >= 0; day--) {
    const date = new Date(today);
    date.setDate(date.getDate() - day);
    const weekend = date.getDay() % 6 === 0;
    const sessions = Math.round((weekend ? 2 : 6) + random() * 4);
    for (let index = 0; index < sessions; index++) {
      const agent = pick(exampleAgents);
      const machine = pick(exampleMachines);
      const session = `example-${String(day)}-${String(index)}`;
      // Mornings, afternoons and a few late evenings.
      const hour = pick([9, 10, 10, 11, 14, 15, 15, 16, 17, 20, 21]);
      let at = date.getTime() + (hour + random()) * HOUR;
      const count = 14 + Math.floor(random() * 42);
      for (let step = 0; step < count; step++) {
        at += (0.2 + random() * 2.6) * MINUTE;
        if (at > now) break;
        const roll = random();
        const kind =
          roll < 0.46
            ? "read"
            : roll < 0.69
              ? "edit"
              : roll < 0.93
                ? "run"
                : "ask";
        facts.steps.push({ at, agent, machine, session, kind });
        if (kind !== "ask") continue;
        const fate = random();
        const end =
          fate < 0.62
            ? "approved"
            : fate < 0.73
              ? "denied"
              : fate < 0.91
                ? "written"
                : "missed";
        const seconds = end === "missed" ? null : 4 + 400 * random() ** 4;
        facts.asks.push({ at, agent, machine, end, seconds });
        at += (seconds ?? 600) * 1000;
      }
    }
  }
  return facts;
}
