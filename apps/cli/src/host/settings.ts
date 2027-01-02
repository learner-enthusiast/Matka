import type { Launch } from "@matka/adapters";
import { launchModeSchema, type LaunchMode } from "@matka/protocol";
import { z } from "zod";

/** Takes one option with its value out of the arguments. The last one wins. */
function pull(args: readonly string[], option: string) {
  const rest: string[] = [];
  let value: string | undefined;
  for (let at = 0; at < args.length; at++) {
    const one = args[at] ?? "";
    if (one === option && args[at + 1] !== undefined) value = args[++at];
    else if (one.startsWith(option + "=")) value = one.slice(option.length + 1);
    else rest.push(one);
  }
  return { rest, value };
}

/**
 * Most agents ignore these options without a word once they are hosted, even
 * that they should only plan. So Matka takes them out, asks for them in the
 * protocol and does not go on if the agent refuses.
 */
export function settingsOf(launch: Launch, given: readonly string[]) {
  let args = [...given];
  let mode: LaunchMode | undefined;
  for (const name of launchModeSchema.options) {
    const [option = "", wanted] = launch.modes[name] ?? [];
    if (!option) continue;
    if (wanted === undefined) {
      if (!args.includes(option)) continue;
      args = args.filter((one) => one !== option);
    } else {
      const { rest, value } = pull(args, option);
      if (value !== wanted) continue;
      args = rest;
    }
    mode = name;
  }
  const model = pull(args, launch.model);
  const [option] = launch.effort?.args("") ?? [];
  const effort = option ? pull(model.rest, option) : { rest: model.rest };
  return {
    ...{ mode, model: model.value, args: effort.rest },
    effort:
      "value" in effort && effort.value !== undefined
        ? (launch.effort?.args(effort.value) ?? [])
        : [],
  };
}

export const offeredSchema = z.looseObject({
  modes: z
    .looseObject({ availableModes: z.array(z.looseObject({ id: z.string() })) })
    .nullish(),
  models: z
    .looseObject({
      currentModelId: z.string(),
      availableModels: z.array(z.looseObject({ modelId: z.string() })),
    })
    .nullish(),
});
type Offered = z.infer<typeof offeredSchema>;

/** Some agents use an address for it, which ends in its name. */
export const modeIn = ({ modes }: Offered, mode: LaunchMode) =>
  modes?.availableModes.find(({ id }) => id.split("#").at(-1) === mode)?.id;

/** Cursor writes `name-level-fast` in its list and `name[effort=level]` here. */
function spellings(id: string) {
  const [, name = id, details = ""] = /^([^[]+)\[(.*)\]$/u.exec(id) ?? [];
  const level = /effort=(\w+)/u.exec(details)?.[1];
  const isFast = /(?:^|,)fast=true/u.test(details);
  const full = [name, level, ...(isFast ? ["fast"] : [])]
    .filter(Boolean)
    .join("-");
  return [id, full, `cursor-${full}`];
}
export const modelIn = ({ models }: Offered, model: string) =>
  [
    models?.currentModelId,
    ...(models?.availableModels ?? []).map(({ modelId }) => modelId),
  ].find((id) => id !== undefined && spellings(id).includes(model));
