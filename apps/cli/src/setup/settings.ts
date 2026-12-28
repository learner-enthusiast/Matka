import { isDeepStrictEqual } from "node:util";
import type { HookFile, StateCommand } from "@matka/adapters";
import { agentKindSchema } from "@matka/protocol";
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

type Layout = HookFile["layout"];
/** What Claude Code and Codex use. */
const usual: Layout = { key: "hooks", events: "groups" };

const hasGroups = ({ events, grouped = [] }: Layout, event: string) =>
  events === "groups" || grouped.includes(event);
/** By reference, so that the person's entries stay as they are. */
const grouped = (entries: unknown) =>
  Array.isArray(entries)
    ? entries.map((entry: unknown) =>
        object.safeParse(entry).success ? { hooks: [entry] } : entry,
      )
    : entries;

/**
 * Parses a settings file far enough to edit its hooks, or refuses. Handlers
 * that are listed without groups are each put into one of their own here, and
 * taken out again by `listed`.
 */
export function parseSettings(
  text: string | undefined,
  path: string,
  layout: Layout = usual,
) {
  const { key, beside = [] } = layout;
  if (text === undefined || !text.trim())
    return { root: {}, hooks: {}, isOff: false };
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
  const listedThere = object.safeParse(root.data[key] ?? {});
  const hooks = z
    .record(z.string(), z.array(groupSchema))
    .safeParse(
      Object.fromEntries(
        Object.entries(listedThere.data ?? {}).flatMap(([event, entries]) =>
          beside.includes(event)
            ? []
            : [[event, hasGroups(layout, event) ? entries : grouped(entries)]],
        ),
      ),
    );
  if (!listedThere.success || !hooks.success)
    throw refuse("has hooks in an unknown format");
  return {
    root: root.data,
    hooks: hooks.data,
    isOff: beside.includes("enabled") && listedThere.data["enabled"] === false,
  };
}
const listed = (hooks: Hooks, layout: Layout): Json =>
  Object.fromEntries(
    Object.entries(hooks).map(([event, groups]) => [
      event,
      hasGroups(layout, event)
        ? groups
        : groups.flatMap(({ hooks: handlers }) => handlers),
    ]),
  );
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
        `/(?:main\\.js|matka)(?:'|\\\\?"|,|\\s)+hook(?:'|\\\\?"|,|\\s)+(?:${agentKindSchema.options.join("|")})(?:'|\\\\?"|,|\\s)+${event}\\b`,
        "u",
      ).test(words(item)))
  );
}

/** Removes exactly these entries, and containers that this leaves empty. */
function without(hooks: Hooks, remove: readonly InstalledHook[]) {
  const result: Hooks = {};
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

/** What the person chose for all of these hooks stays. */
const chosen = (root: Json, { key, beside = [] }: Layout) =>
  Object.fromEntries(
    Object.entries(object.safeParse(root[key]).data ?? {}).filter(([name]) =>
      beside.includes(name),
    ),
  );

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
  { layout = usual, base = {} }: Partial<HookFile> = {},
): Edit {
  const { root, hooks } = parseSettings(text, path, layout);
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
    const groups = Object.hasOwn(next, event) ? next[event] : undefined;
    next[event] = [
      ...(groups ?? []),
      { ...(matcher ? { matcher } : {}), hooks: [handler] },
    ];
    added++;
  }
  if (!added && !removed) return { text, added, removed, edited };
  // Assigning keeps the position of an existing key. What the person wrote
  // there counts more than what a new file would need.
  const kept = chosen(root, layout);
  const result: Json = {
    ...Object.fromEntries(
      Object.entries(added ? base : {}).filter(
        ([key]) => !Object.hasOwn(root, key),
      ),
    ),
    ...root,
    [layout.key]: { ...kept, ...listed(next, layout) },
  };
  // A switch for nothing but Matka's own hooks goes with them.
  const isOurs = layout.key === "matka" || !Object.keys(kept).length;
  if (!Object.keys(next).length && isOurs)
    Reflect.deleteProperty(result, layout.key);
  const isEmpty = Object.entries(result).every(
    ([key, value]) =>
      Object.hasOwn(base, key) && isDeepStrictEqual(value, base[key]),
  );
  return {
    text: deleteIfEmpty && isEmpty ? undefined : render(result, text),
    ...{ added, removed, edited },
  };
}

/** One entry of an agent's settings that Matka wrote for itself. */
export type Placed = { key: string; value: Json };
const rootOf = (text: string | undefined) => {
  if (!text?.trim()) return {};
  try {
    return object.safeParse(JSON.parse(text)).data;
  } catch {
    return undefined;
  }
};
export const isPlaced = (text: string | undefined, { key, value }: Placed) =>
  isDeepStrictEqual(rootOf(text)?.[key], value);

/**
 * Puts Matka's command where the person has none, or where Matka had its own
 * before. Undefined if there is no such place, or if the file is unreadable.
 */
export function placeCommand(
  text: string | undefined,
  command: Json,
  places: StateCommand["places"],
  before: Placed | undefined,
): { text: string; placed: Placed } | undefined {
  const root = rootOf(text);
  if (!root) return undefined;
  const isOurs = (key: string) =>
    before?.key === key && isDeepStrictEqual(root[key], before.value);
  const place =
    places.find(({ key }) => isOurs(key)) ??
    places.find(({ key }) => !Object.hasOwn(root, key));
  if (!place) return undefined;
  const placed = { key: place.key, value: { ...command, ...place.further } };
  if (text !== undefined && isPlaced(text, placed)) return { text, placed };
  const next = { ...root, [placed.key]: placed.value };
  return { text: render(next, text), placed };
}
/** Takes out exactly what Matka wrote. Undefined if that leaves nothing. */
export function removeCommand(
  text: string | undefined,
  placed: Placed,
  deleteIfEmpty: boolean,
) {
  if (!isPlaced(text, placed)) return text;
  const rest = { ...rootOf(text) };
  Reflect.deleteProperty(rest, placed.key);
  return deleteIfEmpty && !Object.keys(rest).length
    ? undefined
    : render(rest, text);
}
