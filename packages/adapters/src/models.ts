import { launchModelSchema, MAX_MODELS } from "@matka/protocol";
import { z } from "zod";

export type Model = { id: string; name: string };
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
       * it says everything and ends.
       */
      input?: readonly unknown[];
      /** Nothing until the answer is there. */
      read: (output: string) => Model[];
    }
);

/** Unseen signs, which one agent puts behind some names. */
const clean = (text: string) => text.replace(/[\p{Cc}\p{Cf}]/gu, "").trim();
/** Once each, and only what can be asked for. */
function valid(found: readonly Model[]): Model[] {
  const byId = new Map<string, Model>();
  for (const { id, name } of found)
    if (launchModelSchema.safeParse(id).success && !byId.has(id))
      byId.set(id, { id, name: clean(name).slice(0, 80) || id });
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
