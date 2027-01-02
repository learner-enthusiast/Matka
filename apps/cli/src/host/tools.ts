import { describeTool, type Launch } from "@matka/adapters";
import type { InterventionRequest } from "@matka/protocol";
import { z } from "zod";

const record = z.record(z.string(), z.unknown());
export const toolCallSchema = z.looseObject({
  toolCallId: z.string(),
  title: z.string().nullish(),
  kind: z.string().nullish(),
  status: z.string().nullish(),
  rawInput: z.unknown().optional(),
  locations: z.array(z.looseObject({ path: z.string() })).nullish(),
  content: z.array(record).nullish(),
});
type ToolCall = z.infer<typeof toolCallSchema>;

/** Later reports of a call leave out what has not changed. */
export function merge(known: ToolCall | undefined, now: ToolCall): ToolCall {
  const set = Object.entries(now).filter(
    ([, value]) => value !== undefined && value !== null,
  );
  return { ...now, ...known, ...Object.fromEntries(set) };
}

/** Names that Matka already sorts into its groups of tools. */
const names = new Map<string, string>([
  ...([["execute", "Bash"]] as const),
  ...(["edit", "delete", "move"] as const).map(
    (kind) => [kind, "Edit"] as const,
  ),
  ...([["read", "Read"]] as const),
  ...([["search", "Grep"]] as const),
  ...([["fetch", "WebFetch"]] as const),
]);
export const nameOf = ({ kind }: ToolCall) => names.get(kind ?? "") ?? "other";

const textOf = (input: Record<string, unknown>, ...keys: string[]) =>
  keys
    .map((key) => input[key])
    .find((value): value is string => typeof value === "string" && !!value);

export type Shown = {
  /** For the person at this terminal. */
  text: string;
  /** For others. Undefined when it cannot be told at all. */
  request: InterventionRequest | undefined;
};

/**
 * What the agent wants to do. Somebody elsewhere can approve only what is
 * shown to them completely, so a title alone is not enough unless the agent
 * is known to put the whole command there.
 */
export function show(
  call: ToolCall,
  host: NonNullable<Launch["host"]>,
  { cwd, home }: { cwd: string; home: string },
): Shown {
  const input = record.safeParse(call.rawInput).data ?? {};
  const name = nameOf(call);
  const title = call.title ?? undefined;
  const describe = (key: string, value: string | undefined) =>
    describeTool(
      { name, cwd, input: value === undefined ? {} : { [key]: value } },
      { home },
    );
  if (name === "Bash") {
    const command =
      textOf(input, "command", "CommandLine") ??
      (host.titleIsCommand ? title : undefined);
    const folder = textOf(input, ...["cwd", "Cwd", "workdir", "dir_path"]);
    const notes = [
      ...(folder && folder !== cwd ? [`In the folder ${folder}`] : []),
      ...(host.untold ? [host.untold] : []),
    ];
    const whole = command && [command, ...notes].join("\n");
    return {
      text: whole ?? title ?? "A command that the agent does not show",
      request: describe("command", whole),
    };
  }
  if (name === "Edit" || name === "Read") {
    const changed = (call.content ?? []).flatMap(({ type, path }) =>
      type === "diff" && typeof path === "string" ? [path] : [],
    );
    const named = textOf(input, "file_path", "path", "TargetFile");
    const paths = [
      ...new Set([
        ...(call.locations ?? []).map(({ path }) => path),
        ...changed,
        ...(named ? [named] : []),
      ]),
    ];
    const list = paths.length ? paths.join("\n") : undefined;
    return {
      text: list ?? title ?? "A file that the agent does not name",
      // What happens to them is only in the title, as for a deleted file.
      request: describe(
        "file_path",
        list && call.kind !== "edit" && call.kind !== "read"
          ? `${call.kind ?? ""}: ${list}`
          : list,
      ),
    };
  }
  const url = name === "WebFetch" ? textOf(input, "url", "Url") : undefined;
  return {
    text: url ?? title ?? "A tool that the agent does not describe",
    request: describe("url", url),
  };
}
