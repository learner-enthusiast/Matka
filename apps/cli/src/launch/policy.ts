import { randomUUID } from "node:crypto";
import { constants, realpathSync } from "node:fs";
import { open, rename, rm, stat } from "node:fs/promises";
import { basename, isAbsolute, join, sep } from "node:path";
import {
  MAX_LAUNCH_PROJECTS,
  MAX_LAUNCHED,
  type LaunchOffer,
} from "@matka/protocol";
import { z } from "zod";
import type { Credentials } from "../auth/store.ts";
import {
  assertPrivate,
  ensurePrivateDirectory,
  errorCode,
  StorageError,
} from "../local/files.ts";
import { accountKey } from "../sync/account.ts";

const MAX_BYTES = 64 * 1024;
export const DEFAULT_LIMIT = 4;
const folderSchema = z.strictObject({
  id: z.uuid(),
  /** Resolved, without links. */
  path: z.string().min(1).max(4_096),
});
const policySchema = z.strictObject({
  version: z.literal(1),
  /** Another one after every change. */
  id: z.uuid(),
  /** The pairing that it was given to. It ends with that. */
  account: z.string().regex(/^[\da-f]{64}$/u),
  folders: z.array(folderSchema).min(1).max(MAX_LAUNCH_PROJECTS),
  answers: z.boolean(),
  /** Whether earlier conversations in these folders are listed elsewhere. */
  sessions: z.boolean().default(false),
  limit: z.int().min(1).max(MAX_LAUNCHED),
});
/** What the owner of this machine lets their account start on it. */
export type LaunchPolicy = z.infer<typeof policySchema>;

export const policyPath = (home: string) => join(home, "launch.json");

export async function readPolicy(
  home: string,
): Promise<LaunchPolicy | undefined> {
  const path = policyPath(home);
  try {
    const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW);
    try {
      const stats = await file.stat();
      if (!stats.isFile() || stats.size > MAX_BYTES) throw new Error("invalid");
      assertPrivate(stats, path, "600");
      return policySchema.parse(JSON.parse(await file.readFile("utf8")));
    } finally {
      await file.close();
    }
  } catch (error) {
    if (errorCode(error) === "ENOENT") return undefined;
    if (error instanceof StorageError) throw error;
    throw new StorageError(
      `${path} could not be read safely, so nothing can be started from elsewhere. Delete it to start over.`,
    );
  }
}
/** The policy, if it was given to the account that is paired now. */
export async function policyFor(home: string, account: Credentials) {
  const policy = await readPolicy(home);
  return policy?.account === accountKey(account) ? policy : undefined;
}

export async function writePolicy(
  home: string,
  policy: Omit<LaunchPolicy, "version" | "id">,
): Promise<LaunchPolicy> {
  const value = policySchema.parse({ version: 1, id: randomUUID(), ...policy });
  await ensurePrivateDirectory(home);
  const temporary = join(home, `.launch.json.${randomUUID()}`);
  try {
    const file = await open(temporary, "wx", 0o600);
    try {
      await file.writeFile(JSON.stringify(value) + "\n");
      await file.sync();
    } finally {
      await file.close();
    }
    await rename(temporary, policyPath(home));
  } catch {
    await rm(temporary, { force: true });
    throw new StorageError(`${policyPath(home)} could not be saved.`);
  }
  return value;
}
export const removePolicy = (home: string) =>
  rm(policyPath(home), { force: true });

const real = (path: string) => {
  try {
    return realpathSync(path);
  } catch {
    return undefined;
  }
};
export const isWithin = (path: string, folder: string) =>
  path === folder ||
  path.startsWith(folder.endsWith(sep) ? folder : folder + sep);

/**
 * The folder without links, or why it cannot be allowed. A folder that holds
 * the home directory or Matka's own would allow far more than it seems to.
 */
export async function checkFolder(
  path: string,
  { home, matkaHome }: { home: string; matkaHome: string },
): Promise<{ path: string } | { problem: string }> {
  const folder = isAbsolute(path) ? real(path) : undefined;
  if (!folder || !(await stat(folder)).isDirectory())
    return { problem: `${path} is not a folder.` };
  if (/\p{Cc}/u.test(folder))
    return { problem: "The name of that folder cannot be shown safely." };
  if (isWithin(real(home) ?? home, folder))
    return {
      problem: `${folder} holds your whole home directory. Choose a project in it.`,
    };
  const own = real(matkaHome) ?? matkaHome;
  if (isWithin(own, folder) || isWithin(folder, own))
    return { problem: "Matka's own directory cannot be allowed." };
  return { path: folder };
}
/** Whether it still leads to where it did when it was allowed. */
export const isUnchanged = ({ path }: { path: string }) => real(path) === path;

/** As shown elsewhere. Two folders of one name get a number. */
export function projectsOf({
  folders,
}: Pick<LaunchPolicy, "folders">): LaunchOffer["projects"] {
  const seen = new Map<string, number>();
  return folders.map(({ id, path }) => {
    const base =
      basename(path)
        .replace(/[^\p{L}\p{N}._ -]/gu, "")
        .trim()
        .slice(0, 60) || "folder";
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return { id, name: n > 1 ? `${base} (${String(n)})` : base };
  });
}
