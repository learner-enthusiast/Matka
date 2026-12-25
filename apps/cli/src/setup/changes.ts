import { randomUUID } from "node:crypto";
import {
  lstat,
  mkdir,
  open,
  readFile,
  realpath,
  rename,
  rm,
  rmdir,
  stat,
} from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import {
  ensurePrivateDirectory,
  errorCode,
  StorageError,
} from "../local/files.ts";

const MAX_FILE_BYTES = 4 * 1024 * 1024;

/** One file to create, replace or delete. `undefined` means no file. */
export type Change = {
  path: string;
  before: string | undefined;
  after: string | undefined;
  mode: number;
  /** Keep a copy of the previous version. */
  backup?: boolean;
};

export type CurrentFile = {
  /** Where the content really is, if the path is a symlink. */
  path: string;
  text: string | undefined;
  mode: number;
};
export async function readCurrent(path: string): Promise<CurrentFile> {
  try {
    await lstat(path);
  } catch (error) {
    if (errorCode(error) === "ENOENT" || errorCode(error) === "ENOTDIR")
      return { path, text: undefined, mode: 0o600 };
    throw new StorageError(`${path} could not be read.`);
  }
  try {
    const target = await realpath(path);
    const stats = await stat(target);
    if (
      !stats.isFile() ||
      stats.size > MAX_FILE_BYTES ||
      stats.uid !== process.getuid?.()
    )
      throw new Error("unusable");
    const text = await readFile(target, "utf8");
    // Text that does not survive a round trip would be damaged by a rewrite.
    if (!Buffer.from(text).equals(await readFile(target)))
      throw new Error("not text");
    return { path: target, text, mode: stats.mode & 0o777 };
  } catch {
    throw new StorageError(`${path} is not a file that Matka can change.`);
  }
}

async function replace(path: string, text: string, mode: number) {
  const temporary = join(dirname(path), `.${basename(path)}.${randomUUID()}`);
  try {
    const file = await open(temporary, "wx", 0o600);
    try {
      await file.writeFile(text);
      await file.chmod(mode);
      await file.sync();
    } finally {
      await file.close();
    }
    await rename(temporary, path);
  } catch (error) {
    await rm(temporary, { force: true });
    throw error;
  }
}

/** Creates missing parents and returns them, innermost first. */
async function makeParents(path: string): Promise<string[]> {
  const missing: string[] = [];
  for (let parent = dirname(path); ; parent = dirname(parent)) {
    try {
      await stat(parent);
      break;
    } catch {
      missing.push(parent);
    }
    if (parent === dirname(parent)) break;
  }
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  return missing;
}

async function write({ path, after, mode }: Change) {
  if (after === undefined) await rm(path);
  else await replace(path, after, mode);
}

export type Write = (change: Change) => Promise<void>;

/**
 * Applies every change or none. Stops if a file changed since it was planned,
 * and then restores the files already written, unless they changed again.
 */
export async function applyChanges(
  changes: readonly Change[],
  matkaHome: string,
  writeChange: Write = write,
): Promise<{ backups: string[] }> {
  const done: Change[] = [];
  const created: string[] = [];
  const backups: string[] = [];
  await ensurePrivateDirectory(matkaHome);
  try {
    for (const change of changes) {
      const { path, before, backup } = change;
      if (before === undefined) created.unshift(...(await makeParents(path)));
      if ((await readCurrent(path)).text !== before)
        throw new StorageError(`${path} changed while Matka was working.`);
      if (backup && before !== undefined) {
        const directory = join(matkaHome, "backups");
        await ensurePrivateDirectory(directory);
        const stamp = new Date().toISOString().replaceAll(":", "-");
        const copy = join(
          directory,
          `${stamp}-${randomUUID().slice(0, 8)}-${basename(path)}`,
        );
        await replace(copy, before, 0o600);
        backups.push(copy);
      }
      await writeChange(change);
      done.unshift(change);
    }
    return { backups };
  } catch (error) {
    const unrestored: string[] = [];
    for (const { path, before, after, mode } of done)
      try {
        if ((await readCurrent(path)).text !== after) unrestored.push(path);
        else await write({ path, before: after, after: before, mode });
      } catch {
        unrestored.push(path);
      }
    for (const directory of created)
      await rmdir(directory).catch(() => undefined);
    const reason =
      error instanceof StorageError ? error.message : "A file was not written.";
    throw new StorageError(
      unrestored.length
        ? `${reason} These files could not be restored: ${unrestored.join(", ")}. Copies are in ${join(matkaHome, "backups")}`
        : `${reason} Nothing was changed.`,
    );
  }
}

export async function removeEmpty(directories: readonly string[]) {
  for (const directory of directories)
    await rmdir(directory).catch(() => undefined);
}
