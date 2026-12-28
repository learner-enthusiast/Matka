import { createHash } from "node:crypto";
import { lstat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { adapters } from "@matka/adapters";
import { agentKindSchema, type AgentKind } from "@matka/protocol";
import { z } from "zod";
import { StorageError } from "../local/files.ts";
import {
  detect,
  hooksFor,
  locations,
  skillFor,
  stateCommandFor,
  type InstalledHook,
  type SetupEnvironment,
  type Support,
} from "./agents.ts";
import {
  applyChanges,
  readCurrent,
  removeEmpty,
  type Change,
  type Write,
} from "./changes.ts";
import { chooseWords } from "./programs.ts";
import {
  editHooks,
  isPlaced,
  placeCommand,
  removeCommand,
} from "./settings.ts";

const recordSchema = z.strictObject({
  settings: z.string(),
  /** Matka created the settings file, so it may delete it when empty. */
  created: z.boolean(),
  hooks: z.array(
    z.strictObject({
      event: z.string(),
      matcher: z.string().optional(),
      handler: z.record(z.string(), z.unknown()),
    }),
  ),
  /** The command that is told what the agent shows, where there is one. */
  state: z
    .strictObject({
      settings: z.string(),
      created: z.boolean(),
      key: z.string(),
      value: z.record(z.string(), z.unknown()),
    })
    .optional(),
  /** Not every agent has one. */
  skill: z.string().optional(),
  /** SHA-256 of every skill file as Matka wrote it. */
  files: z.record(z.string(), z.string()),
});
export type InstallRecord = z.infer<typeof recordSchema>;
const manifestSchema = z.strictObject({
  version: z.literal(1),
  agents: z.partialRecord(agentKindSchema, recordSchema),
});
type Manifest = z.infer<typeof manifestSchema>;

const hash = (text: string) => createHash("sha256").update(text).digest("hex");
const manifestPath = ({ matkaHome }: SetupEnvironment) =>
  join(matkaHome, "setup.json");

export async function readManifest(environment: SetupEnvironment) {
  const file = await readCurrent(manifestPath(environment));
  if (file.text === undefined)
    return { file, manifest: { version: 1, agents: {} } satisfies Manifest };
  try {
    const manifest: Manifest = manifestSchema.parse(JSON.parse(file.text));
    return { file, manifest };
  } catch {
    throw new StorageError(`${file.path} is damaged. Move it away to go on.`);
  }
}

export type Plan = {
  changes: Change[];
  /** What happens to each agent, for people. */
  lines: string[];
  /** Directories to remove afterwards if they are empty. */
  cleanup: string[];
};
const plan = (): Plan => ({ changes: [], lines: [], cleanup: [] });

const exists = (path: string) =>
  lstat(path).then(
    () => true,
    () => false,
  );

async function planSkill(
  agent: AgentKind,
  directory: string,
  record: InstallRecord | undefined,
  result: Plan,
): Promise<Record<string, string>> {
  const known = record?.files ?? {};
  const wanted = skillFor(agent);
  const files: Record<string, string> = {};
  const current = await Promise.all(
    Object.keys(wanted).map((name) => readCurrent(join(directory, name))),
  );
  const taken =
    (await exists(directory)) &&
    !record &&
    !Object.values(wanted).every(
      (text, index) => current[index]?.text === text,
    );
  if (taken)
    throw new StorageError(
      `${directory} already exists and is not Matka's. Rename that skill and try again.`,
    );
  for (const [index, [name, text]] of Object.entries(wanted).entries()) {
    const file = current[index];
    if (!file) continue;
    files[name] = hash(text);
    if (file.text === text) continue;
    if (file.text !== undefined && hash(file.text) !== known[name]) {
      files[name] = known[name] ?? files[name];
      result.lines.push(`  keep ${file.path}, which was edited`);
      continue;
    }
    result.changes.push({
      ...{ path: file.path, before: file.text, after: text },
      mode: file.text === undefined ? 0o644 : file.mode,
    });
    result.lines.push(
      `  ${file.text === undefined ? "create" : "update"} ${file.path}`,
    );
  }
  return files;
}

/** Without a record, only what setup would write today can be recognized. */
async function findState(
  agent: AgentKind,
  environment: SetupEnvironment,
): Promise<InstallRecord["state"]> {
  const wanted = stateCommandFor(agent, environment);
  if (!wanted) return undefined;
  const { settings, command, places } = wanted;
  const { text } = await readCurrent(settings);
  const placed = places
    .map(({ key, further }) => ({ key, value: { ...command, ...further } }))
    .find((one) => isPlaced(text, one));
  return placed && { settings, created: false, ...placed };
}

async function planState(
  agent: AgentKind,
  environment: SetupEnvironment,
  record: InstallRecord | undefined,
  result: Plan,
): Promise<Pick<InstallRecord, "state">> {
  const wanted = stateCommandFor(agent, environment);
  if (!wanted) return {};
  const { settings, command, places } = wanted;
  const file = await readCurrent(settings);
  const before = record?.state;
  const edit = placeCommand(file.text, command, places, before);
  if (!edit) {
    const keys = places.map(({ key }) => key).join(" and ");
    result.lines.push(
      `  keep ${file.path}: ${keys} are yours, or it cannot be read. Matka will not see when ${adapters[agent].name} waits for you`,
    );
    return {};
  }
  const { text, placed } = edit;
  if (text !== file.text) {
    result.changes.push({
      ...{ path: file.path, before: file.text, after: text },
      ...{ mode: file.mode, backup: true },
    });
    result.lines.push(
      `  ${file.text === undefined ? "create" : "change"} ${file.path}: set ${placed.key}, which shows nothing`,
    );
  }
  const created = before?.created ?? file.text === undefined;
  return { state: { settings, created, ...placed } };
}

async function planAgent(
  agent: AgentKind,
  environment: SetupEnvironment,
  record: InstallRecord | undefined,
  result: Plan,
): Promise<InstallRecord> {
  const place = locations(agent, environment);
  if (
    record &&
    (record.settings !== place.settings || record.skill !== place.skill)
  )
    throw new StorageError(
      `Matka is already set up in ${dirname(record.settings)}. Run uninstall before setting it up elsewhere.`,
    );
  const hooks = hooksFor(agent, environment);
  const file = await readCurrent(place.settings);
  const edit = editHooks(
    ...([file.text, place.settings, record?.hooks ?? [], hooks] as const),
    ...([false, adapters[agent].hookFile] as const),
  );
  if (edit.text !== undefined && edit.text !== file.text) {
    result.changes.push({
      ...{ path: file.path, before: file.text, after: edit.text },
      ...{ mode: file.mode, backup: true },
    });
    result.lines.push(
      `  ${file.text === undefined ? "create" : "change"} ${file.path}: add ${String(edit.added)} hooks${edit.removed ? `, replace ${String(edit.removed)}` : ""}`,
    );
  }
  if (edit.edited)
    result.lines.push(`  keep ${String(edit.edited)} hooks that were edited`);
  const state = await planState(agent, environment, record, result);
  const files = place.skill
    ? await planSkill(agent, place.skill, record, result)
    : {};
  return {
    settings: place.settings,
    ...(place.skill ? { skill: place.skill } : {}),
    created: record?.created ?? file.text === undefined,
    hooks,
    ...state,
    files,
  };
}

export type Detected = Partial<Record<AgentKind, Support>>;

export async function planSetup(
  environment: SetupEnvironment,
  only: AgentKind | undefined,
): Promise<Plan & { agents: AgentKind[] }> {
  if (
    !/\.[cm]?js$|\/matka$/u.test(environment.entry) ||
    /\/_npx\/|\/dlx-/u.test(environment.entry) ||
    !(await exists(environment.entry))
  )
    throw new StorageError(
      "Setup needs an installed Matka, because agents will run it later. Build the CLI and run its dist/main.js.",
    );
  const { file, manifest } = await readManifest(environment);
  const result = plan();
  const agents: AgentKind[] = [];
  const next: Manifest = { version: 1, agents: { ...manifest.agents } };
  for (const agent of agentKindSchema.options) {
    if (only && agent !== only) continue;
    const adapter = adapters[agent];
    const support = await detect(adapter, environment);
    if (support.state === "missing") {
      result.lines.push(`${adapter.name}: not found on PATH, skipped`);
      continue;
    }
    if (support.state === "ambiguous") {
      result.lines.push(
        `${adapter.name}: skipped. ${chooseWords(adapter, support.candidates)}`,
      );
      continue;
    }
    if (support.state === "unsupported") {
      result.lines.push(
        `${adapter.name} ${support.version ?? "(unknown version)"}: skipped, ${adapter.verifiedVersion} or later is needed`,
      );
      continue;
    }
    result.lines.push(
      `${adapter.name} ${support.version}${support.state === "newer" ? ` (newer than the tested ${adapter.verifiedVersion})` : ""}`,
    );
    const before = result.changes.length;
    next.agents[agent] = await planAgent(
      agent,
      environment,
      manifest.agents[agent],
      result,
    );
    if (result.changes.length === before) result.lines.push("  already set up");
    agents.push(agent);
  }
  const after = JSON.stringify(next, null, 2) + "\n";
  // Written last, so it never claims something that was not installed.
  if (agents.length && after !== file.text)
    result.changes.push({
      ...{ path: file.path, before: file.text, after },
      mode: 0o600,
    });
  return { ...result, agents };
}

export async function planUninstall(
  environment: SetupEnvironment,
  only: AgentKind | undefined,
): Promise<Plan> {
  const { file, manifest } = await readManifest(environment);
  const result = plan();
  const next: Manifest = { version: 1, agents: {} };
  for (const agent of agentKindSchema.options) {
    const known = manifest.agents[agent];
    if (only && agent !== only) {
      if (known) next.agents[agent] = known;
      continue;
    }
    // Without a record, only what setup would write today can be recognized.
    const place = known ?? locations(agent, environment);
    const hooks: InstalledHook[] = known?.hooks ?? hooksFor(agent, environment);
    const start = result.lines.length;
    const settings = await readCurrent(place.settings);
    const edit = editHooks(
      ...([settings.text, place.settings, hooks, []] as const),
      ...([known?.created ?? false, adapters[agent].hookFile] as const),
    );
    if (edit.text !== settings.text) {
      result.changes.push({
        ...{ path: settings.path, before: settings.text, after: edit.text },
        ...{ mode: settings.mode, backup: true },
      });
      result.lines.push(
        `  ${edit.text === undefined ? "delete" : "change"} ${settings.path}: remove ${String(edit.removed)} hooks`,
      );
    }
    if (edit.edited)
      result.lines.push(
        `  keep ${String(edit.edited)} edited hooks in ${settings.path}. Remove them by hand`,
      );
    const state = known?.state ?? (await findState(agent, environment));
    if (state) {
      const { settings: path, created, key, value } = state;
      const current = await readCurrent(path);
      const text = removeCommand(current.text, { key, value }, created);
      if (text !== current.text) {
        result.changes.push({
          ...{ path: current.path, before: current.text, after: text },
          ...{ mode: current.mode, backup: true },
        });
        result.lines.push(
          `  ${text === undefined ? "delete" : "change"} ${current.path}: remove ${key}`,
        );
      }
    }
    const { skill: folder } = place;
    for (const [name, text] of Object.entries(folder ? skillFor(agent) : {})) {
      const skill = await readCurrent(join(folder ?? "", name));
      if (skill.text === undefined) continue;
      if (hash(skill.text) !== (known?.files[name] ?? hash(text))) {
        if (known) result.lines.push(`  keep ${skill.path}, which was edited`);
        continue;
      }
      result.changes.push({
        ...{ path: skill.path, before: skill.text, after: undefined },
        mode: skill.mode,
      });
      result.lines.push(`  delete ${skill.path}`);
      result.cleanup.push(dirname(skill.path));
    }
    if (folder) result.cleanup.push(folder);
    // A folder for hooks alone, which was made with the file.
    if (known?.created && adapters[agent].hookFile.file.includes("/"))
      result.cleanup.push(dirname(place.settings));
    if (result.lines.length > start)
      result.lines.splice(start, 0, adapters[agent].name);
  }
  if (file.text !== undefined)
    result.changes.push({
      ...{ path: file.path, before: file.text },
      after: Object.keys(next.agents).length
        ? JSON.stringify(next, null, 2) + "\n"
        : undefined,
      mode: 0o600,
    });
  return result;
}

export async function applyPlan(
  { changes, cleanup }: Plan,
  { matkaHome }: SetupEnvironment,
  write?: Write,
) {
  if (!changes.length) return { backups: [] };
  const result = await applyChanges(changes, matkaHome, write);
  // Skill files are listed parent first, so nested folders empty first.
  await removeEmpty([...new Set(cleanup)].sort((a, b) => b.length - a.length));
  return result;
}
