import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { StorageError } from "../local/files.ts";
import type { InstalledHook } from "./agents.ts";

const object = z.record(z.string(), z.unknown());
type Json = Record<string, unknown>;
type Group = Json & { hooks: unknown[] };
// Checks without copying, because Zod would reorder the user's keys.
const groupSchema = z.custom<Group>(
  (value) =>
    z.looseObject({ hooks: z.array(z.unknown()) }).safeParse(value).success,
);

/** Parses a settings file far enough to edit its hooks, or refuses. */
export function parseSettings(text: string | undefined, path: string) {
  if (text === undefined || !text.trim()) return { root: {}, hooks: {} };
  const refuse = (problem: string) =>
    new StorageError(`${path} ${problem}. Fix it and try again.`);
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw refuse("is not valid JSON");
  }
  const root = object.safeParse(json);
  if (!root.success) throw refuse("is not a JSON object");
  const hooks = z
    .record(z.string(), z.array(groupSchema))
    .safeParse(root.data["hooks"] ?? {});
  if (!hooks.success) throw refuse("has hooks in an unknown format");
  return { root: root.data, hooks: hooks.data };
}
type Hooks = ReturnType<typeof parseSettings>["hooks"];

const handlersOf = (hooks: Hooks, event: string) =>
  (Object.hasOwn(hooks, event) ? (hooks[event] ?? []) : []).flatMap(
    ({ hooks: handlers }) => handlers,
  );
export const countInstalled = (hooks: Hooks, wanted: InstalledHook[]) =>
  wanted.filter(({ event, handler }) =>
    handlersOf(hooks, event).some((item) => isDeepStrictEqual(item, handler)),
  ).length;

/** A Matka hook that someone adjusted. Their edit wins. */
function isEdited(item: unknown, { event, handler }: InstalledHook) {
  const words = (value: unknown) => {
    const { command, args } = object.safeParse(value).data ?? {};
    return JSON.stringify([command, args]);
  };
  return (
    !isDeepStrictEqual(item, handler) &&
    (words(item) === words(handler) ||
      new RegExp(
        `/(?:main\\.js|matka)(?:'|\\\\?"|,|\\s)+hook(?:'|\\\\?"|,|\\s)+(?:claude_code|codex)(?:'|\\\\?"|,|\\s)+${event}\\b`,
        "u",
      ).test(words(item)))
  );
}

/** Removes exactly these entries, and containers that this leaves empty. */
function without(hooks: Hooks, remove: readonly InstalledHook[]) {
  const result: Json = {};
  let removed = 0;
  for (const [event, groups] of Object.entries(hooks)) {
    const ours = remove.filter((item) => item.event === event);
    const kept = groups.flatMap((group) => {
      const handlers = group.hooks.filter(
        (item) => !ours.some(({ handler }) => isDeepStrictEqual(item, handler)),
      );
      removed += group.hooks.length - handlers.length;
      if (handlers.length === group.hooks.length) return [group];
      return handlers.length ? [{ ...group, hooks: handlers }] : [];
    });
    if (kept.length || !groups.length) result[event] = kept;
  }
  return { hooks: result, removed };
}

const render = (root: Json, original: string | undefined) => {
  const indent = /^[\t ]+(?=")/mu.exec(original ?? "")?.[0] ?? "  ";
  return JSON.stringify(root, null, indent) + "\n";
};

export type Edit = {
  /** Undefined when nothing but Matka's entries was in a file Matka made. */
  text: string | undefined;
  added: number;
  removed: number;
  /** Adjusted Matka entries that were left alone. */
  edited: number;
};

/** Replaces the `remove` entries with the `add` entries. Idempotent. */
export function editHooks(
  text: string | undefined,
  path: string,
  remove: readonly InstalledHook[],
  add: readonly InstalledHook[],
  deleteIfEmpty = false,
): Edit {
  const { root, hooks } = parseSettings(text, path);
  const missing = add.filter(
    ({ event, handler }) =>
      !handlersOf(hooks, event).some((item) =>
        isDeepStrictEqual(item, handler),
      ),
  );
  const outdated = remove.filter(
    (item) => !add.some((wanted) => isDeepStrictEqual(wanted, item)),
  );
  const { hooks: next, removed } = without(hooks, outdated);
  const known = [...remove, ...add];
  let edited = 0;
  let added = 0;
  for (const item of add.length ? add : remove) {
    const changed = handlersOf(hooks, item.event).some(
      (other) =>
        !known.some(({ handler }) => isDeepStrictEqual(other, handler)) &&
        isEdited(other, item),
    );
    if (changed) edited++;
    if (changed || !missing.includes(item)) continue;
    const { event, matcher, handler } = item;
    const groups = Object.hasOwn(next, event) ? next[event] : [];
    next[event] = [
      ...(Array.isArray(groups) ? (groups as unknown[]) : []),
      { ...(matcher ? { matcher } : {}), hooks: [handler] },
    ];
    added++;
  }
  if (!added && !removed) return { text, added, removed, edited };
  // Assigning keeps the position of an existing `hooks` key.
  const result: Json = { ...root, hooks: next };
  if (!Object.keys(next).length) delete result["hooks"];
  return {
    text:
      deleteIfEmpty && !Object.keys(result).length
        ? undefined
        : render(result, text),
    ...{ added, removed, edited },
  };
}
