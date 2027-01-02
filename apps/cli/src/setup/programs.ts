import { execFile } from "node:child_process";
import { constants } from "node:fs";
import { access, realpath, stat } from "node:fs/promises";
import { basename, delimiter, isAbsolute, join } from "node:path";
import { promisify } from "node:util";
import type { Adapter, Program } from "@matka/adapters";
import { StorageError } from "../local/files.ts";

type Environment = { env: NodeJS.ProcessEnv };

/** One installation, however many names lead to it. */
export type Installation = {
  /** As found, so that a link which survives upgrades stays in use. */
  path: string;
  /** What the path leads to. */
  target: string;
};
export type Found =
  | {
      state: "missing";
      /** Its own name is there, but leads to another program. */
      replacedBy?: Installation;
    }
  | { state: "found"; program: Installation; others: Installation[] }
  /** Different versions, and nobody has said which one is meant. */
  | { state: "ambiguous"; candidates: Installation[] };

const VERSION = /\d+\.\d+\.\d+/u;
/** Asks the program itself, since a package can start another version. */
export async function versionOf(path: string, { env }: Environment) {
  try {
    const { stdout } = await promisify(execFile)(path, ["--version"], {
      env,
      timeout: 10_000,
      maxBuffer: 64 * 1024,
    });
    return VERSION.exec(stdout)?.[0];
  } catch {
    return undefined;
  }
}

async function runnable(path: string): Promise<Installation | undefined> {
  try {
    await access(path, constants.X_OK);
    if (!(await stat(path)).isFile()) return undefined;
    return { path, target: await realpath(path) };
  } catch {
    return undefined;
  }
}

/** Every place on the PATH that has this name, in the shell's order. */
async function* placesOf(name: string, path: string | undefined) {
  for (const directory of (path ?? "").split(delimiter)) {
    if (!isAbsolute(directory)) continue;
    const found = await runnable(join(directory, name));
    if (found) yield found;
  }
}
export async function findBinary(name: string, path: string | undefined) {
  for await (const found of placesOf(name, path)) return found.path;
  return undefined;
}

/** Where the name says too little, only what it leads to counts. */
const proves = ({ name, target }: Program, found: Installation) =>
  target
    ? target.test(found.target)
    : [found.path, found.target].some((one) => basename(one) === name);

/** The variable with which a person chooses one of several installations. */
export const choiceOf = ({ launch }: Pick<Adapter, "launch">) =>
  `MATKA_${launch.word.toUpperCase()}_PATH`;

/**
 * Finds the agent by what it is, not only by its name. Two names of one file
 * are one installation. A program that only has the name is left out.
 */
export async function findProgram(
  adapter: Pick<Adapter, "launch" | "name">,
  environment: Environment,
): Promise<Found> {
  const { env } = environment;
  const { programs, firstWins } = adapter.launch;
  const variable = choiceOf(adapter);
  const chosen = env[variable];
  if (chosen) {
    const program = isAbsolute(chosen) ? await runnable(chosen) : undefined;
    if (!program || !programs.some((one) => proves(one, program)))
      throw new StorageError(
        `${variable} has to be the absolute path of ${adapter.name}.`,
      );
    return { state: "found", program, others: [] };
  }
  const found = new Map<string, Installation>();
  let replacedBy: Installation | undefined;
  for (const one of programs)
    for await (const place of placesOf(one.name, env["PATH"]))
      if (!proves(one, place)) {
        // Only the preferred name says enough to expect the agent behind it.
        if (one === programs[0]) replacedBy ??= place;
      } else if (!found.has(place.target)) found.set(place.target, place);
  const [program, ...others] = found.values();
  if (!program)
    return { state: "missing", ...(replacedBy ? { replacedBy } : {}) };
  if (others.length && !firstWins) {
    const candidates = [program, ...others];
    const versions = await Promise.all(
      candidates.map(({ path }) => versionOf(path, environment)),
    );
    // Copies of one version do the same, so the first is as good as any.
    if (new Set(versions).size > 1 || versions.includes(undefined))
      return { state: "ambiguous", candidates };
  }
  return { state: "found", program, others };
}

export const chooseWords = (
  adapter: Pick<Adapter, "launch" | "name">,
  candidates: readonly Installation[],
) =>
  `There are different versions of ${adapter.name}: ${candidates.map(({ path }) => path).join(", ")}. Set ${choiceOf(adapter)} to the one you use.`;

/** Why an agent is missing, such as Cursor after it switched to Grok Build. */
export const missingWords = (
  adapter: Pick<Adapter, "launch" | "name">,
  { replacedBy }: { replacedBy?: Installation },
) =>
  replacedBy
    ? `${replacedBy.path} opens another program now: ${replacedBy.target}. If ${adapter.name} is still installed, set ${choiceOf(adapter)} to its path.`
    : undefined;

/** The program to start, or a reason that a person can act on. */
export async function programFor(
  adapter: Pick<Adapter, "launch" | "name">,
  environment: Environment,
) {
  const found = await findProgram(adapter, environment);
  if (found.state === "found") return found.program.path;
  throw new StorageError(
    found.state === "missing"
      ? [`${adapter.name} was not found on your PATH.`]
          .concat(missingWords(adapter, found) ?? [])
          .join(" ")
      : chooseWords(adapter, found.candidates),
  );
}
