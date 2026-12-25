import { chmod, lstat, mkdir } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

/** Its message is written by us and safe to display. */
export class StorageError extends Error {}

export const windows = process.platform === "win32";

/** Matka's own directory. Holds credentials, setup records and the socket. */
export function defaultDirectory(env: NodeJS.ProcessEnv = process.env) {
  if (env["MATKA_HOME"]) return env["MATKA_HOME"];
  return windows && env["LOCALAPPDATA"]
    ? join(env["LOCALAPPDATA"], "Matka")
    : join(homedir(), ".matka");
}

export const errorCode = (error: unknown) =>
  error instanceof Error && "code" in error ? error.code : undefined;

// Windows has no Unix mode bits. There, the per-user profile ACL applies.
export function assertPrivate(
  stats: { uid: number; mode: number },
  path: string,
  mode: string,
) {
  if (windows) return;
  if (stats.uid !== process.getuid?.())
    throw new StorageError(`${path} belongs to another user.`);
  if (stats.mode & 0o077)
    throw new StorageError(
      `${path} can be accessed by other users. Run: chmod ${mode} "${path}"`,
    );
}

export async function checkPrivateDirectory(path: string) {
  const stats = await lstat(path);
  if (!stats.isDirectory())
    throw new StorageError(`${path} is not a real directory.`);
  assertPrivate(stats, path, "700");
}

/** Creates the directory if needed, and refuses one that others can enter. */
export async function ensurePrivateDirectory(path: string) {
  const created = await mkdir(path, { recursive: true, mode: 0o700 });
  if (created && !windows) await chmod(path, 0o700);
  await checkPrivateDirectory(path);
}
