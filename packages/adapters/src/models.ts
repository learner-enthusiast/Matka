import {
  launchEffortSchema,
  launchModelSchema,
  MAX_MODELS,
} from "@matka/protocol";
import { z } from "zod";

export type Model = {
  id: string;
  name: string;
  efforts?: string[];
  needsEffort?: true;
  /**
   * The agent has a model of its own for each level. `id` stands for all of
   * them, and these are the names that the agent knows. They stay here.
   */
  byEffort?: Readonly<Record<string, string>>;
};
/**
 * How an agent says which models can be chosen. It is asked nothing that
 * starts a conversation, runs a hook or costs anything.
 */
export type ModelList = {
  source: "account" | "version";
} & (
  | { items: readonly Model[] }
  | {
      args: readonly string[];
      /**
       * Lines for a program that answers and then waits for more. Without them
       * it says everything and ends. They can name the folder where it runs.
       */
      input?: (cwd: string) => readonly unknown[];
      /** Nothing until the answer is there. */
      read: (output: string) => Model[];
    }
);

/** Unseen signs, which one agent puts behind some names. */
const clean = (text: string) => text.replace(/[\p{Cc}\p{Cf}]/gu, "").trim();
/** Once each, and only what can be asked for. */
function valid(found: readonly Model[]): Model[] {
  const byId = new Map<string, Model>();
  for (const { id, name, efforts } of found)
    if (launchModelSchema.safeParse(id).success && !byId.has(id))
      byId.set(id, {
        ...{ id, name: clean(name).slice(0, 80) || id },
        ...(efforts && {
          efforts: efforts
            .filter((one) => launchEffortSchema.safeParse(one).success)
            .slice(0, 12),
        }),
      });
  return [...byId.values()].slice(0, MAX_MODELS);
}
/** Every line that looks like this: the ID, then the name if it has one. */
export const linesLike = (pattern: RegExp) => (output: string) =>
  valid(
    output.split("\n").flatMap((line) => {
      const [, id, name] = pattern.exec(line) ?? [];
      return id ? [{ id, name: name ?? id }] : [];
    }),
  );
/** The first line of JSON that has this form. */
export const answerLike =
  (schema: z.ZodType<Model[]>) =>
  (output: string): Model[] => {
    for (const line of output.split("\n")) {
      let json: unknown;
      try {
        json = JSON.parse(line);
      } catch {
        continue;
      }
      const { data } = schema.safeParse(json);
      if (data) return valid(data);
    }
    return [];
  };

const level = /^(.+)-(none|minimal|low|medium|high|xhigh|max)(-fast)?$/u;
const levelName =
  / \(?(?:None|Minimal|Low|Medium|Extra High|XHigh|High|Max)\)?(?= Fast$|$)/u;
const order = ["none", "minimal", "low", "medium", "high", "xhigh", "max"];
/**
 * For agents that name each level of a model as a model of its own, such as
 * `grok-4.7-high`. They become one model with levels, as with the others.
 */
export const byLevel =
  (read: (output: string) => Model[]) =>
  (output: string): Model[] => {
    const found = read(output);
    const groups = new Map<string, Map<string, Model>>();
    for (const model of found) {
      const [, base, effort, fast = ""] = level.exec(model.id) ?? [];
      if (!base || !effort) continue;
      const group = groups.get(base + fast) ?? new Map<string, Model>();
      groups.set(base + fast, group.set(effort, model));
    }
    const done = new Set<string>();
    return found.flatMap((model) => {
      const [, base = "", , fast = ""] = level.exec(model.id) ?? [];
      const id = base ? base + fast : model.id;
      const group = groups.get(id);
      // One level alone leaves nothing to choose.
      if (!group || group.size < 2) return [model];
      if (done.has(id)) return [];
      done.add(id);
      const plain = found.find((one) => one.id === id);
      const efforts = order.filter((one) => group.has(one));
      return [
        {
          ...{ id, efforts },
          name: plain?.name ?? model.name.replace(levelName, ""),
          ...(plain ? {} : { needsEffort: true as const }),
          byEffort: Object.fromEntries(
            [...group].map(([effort, one]) => [effort, one.id]),
          ),
        },
      ];
    });
  };

/**
 * `/model` and `/effort`, which are the same for people everywhere, in the
 * words of this agent. Undefined when it has no such level.
 */
export function settingArguments(
  {
    model: option,
    effort: levels,
  }: {
    model: string;
    effort?: { args: (level: string) => string[]; levels: readonly string[] };
  },
  {
    model,
    effort,
  }: { model?: string | undefined; effort?: string | undefined },
  known: readonly Model[],
): string[] | undefined {
  const one = known.find(({ id }) => id === model);
  if (one?.byEffort && (effort || one.needsEffort)) {
    const id = effort && one.byEffort[effort];
    return id ? [option, id] : undefined;
  }
  if (effort) {
    // A model that was typed may have levels that nobody knows here.
    if (!levels || (one?.efforts && !one.efforts.includes(effort)))
      return undefined;
  }
  return [
    ...(model ? [option, model] : []),
    ...(effort && levels ? levels.args(effort) : []),
  ];
}
