import { createHash, randomUUID } from "node:crypto";
import { chmod, mkdir, rename, rm, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { gunzipSync } from "node:zlib";
import { errorCode, StorageError } from "../local/files.ts";

const VERSION = "3.8a";
/** Published by the tmux project itself. Statically linked on Linux. */
const SOURCE = `https://github.com/tmux/tmux-builds/releases/download/v${VERSION}`;
const DOWNLOAD_MS = 60_000;
const MAX_BYTES = 8 * 1024 * 1024;

/** Fixed here, so a changed file at the source is refused. */
const digests: Record<string, string> = {
  "tmux-3.8a-linux-arm64":
    "8ded7724c932105d36caa6a3ba841f9dd4f31ae825c4c5e1edce8fd9a30ecca2",
  "tmux-3.8a-linux-x86_64":
    "246a351ab97115f5ed73b76e34cf483e7fdfbee36ba0b1d2ccac6b3210b59c20",
  "tmux-3.8a-macos-arm64":
    "548ea629c0439c44d8fdae413af509aa26e1ede9fc579fd9bdd731ef7d918aa9",
  "tmux-3.8a-macos-x86_64":
    "d672f75b75151c27554ba0bd2ed18077db3d4117546381ec38ae5e669b2a2aba",
  LICENSES: "8ca7257508bc598d9688cc1fe86fe50bf22666ebf700eff09bf9ddb293155753",
};

export type InstallOptions = {
  platform?: NodeJS.Platform;
  arch?: string;
  fetch?: typeof globalThis.fetch;
  /** Replaces the fixed digests in tests. */
  digests?: Record<string, string>;
};

/** Each version has its own folder, so another one never replaces it. */
export const installedIn = (directory: string) =>
  join(directory, `tmux-${VERSION}`, "tmux");

function buildFor(platform: NodeJS.Platform, arch: string) {
  const system = { linux: "linux", darwin: "macos" }[platform as string];
  const machine = { x64: "x86_64", arm64: "arm64" }[arch];
  if (system && machine) return `tmux-${VERSION}-${system}-${machine}`;
  throw new StorageError(
    `The tmux project offers no build for ${platform} ${arch}.`,
  );
}

/** The regular files of a small tar archive, by their last name only. */
function* filesOf(archive: Buffer): Generator<[string, Buffer]> {
  const tar = gunzipSync(archive, { maxOutputLength: MAX_BYTES * 4 });
  const text = (from: number, to: number) =>
    tar.toString("latin1", from, to).replace(/\0.*$/su, "");
  for (let at = 0; at + 512 <= tar.length && tar[at] !== 0;) {
    const size = Number.parseInt(text(at + 124, at + 136), 8) || 0;
    const [start, type] = [at + 512, text(at + 156, at + 157)];
    if (type === "" || type === "0")
      yield [basename(text(at, at + 100)), tar.subarray(start, start + size)];
    at = start + Math.ceil(size / 512) * 512;
  }
}

async function download(name: string, options: InstallOptions) {
  let bytes: Buffer;
  try {
    const response = await (options.fetch ?? fetch)(
      `${SOURCE}/${name}.tar.gz`,
      { signal: AbortSignal.timeout(DOWNLOAD_MS) },
    );
    if (!response.ok) throw new Error();
    bytes = Buffer.from(await response.arrayBuffer());
  } catch {
    throw new StorageError("tmux could not be downloaded from github.com.");
  }
  const digest = createHash("sha256").update(bytes).digest("hex");
  if (bytes.length > MAX_BYTES || digest !== (options.digests ?? digests)[name])
    throw new StorageError(
      "The downloaded tmux is not the expected file, so it was thrown away.",
    );
  return bytes;
}

/**
 * Puts the tmux project's build and its licences into a folder of Matka's own.
 * Changes nothing outside that folder. Complete, or not there at all.
 */
export async function installTmux(
  directory: string,
  options: InstallOptions = {},
): Promise<string> {
  const { platform = process.platform, arch = process.arch } = options;
  const [program, licences] = await Promise.all([
    download(buildFor(platform, arch), options),
    download("LICENSES", options),
  ]);
  const target = installedIn(directory);
  const final = join(target, "..");
  const partial = `${final}.${randomUUID()}`;
  try {
    await mkdir(join(partial, "licenses"), { recursive: true, mode: 0o755 });
    for (const [name, bytes] of filesOf(licences))
      await writeFile(join(partial, "licenses", name), bytes);
    for (const [name, bytes] of filesOf(program))
      if (name === "tmux") {
        await writeFile(join(partial, name), bytes);
        await chmod(join(partial, name), 0o755);
      }
    try {
      await rename(partial, final);
    } catch (error) {
      const code = errorCode(error);
      // Another process was faster and installed the same files.
      if (code !== "ENOTEMPTY" && code !== "EEXIST") throw error;
    }
    return target;
  } catch {
    throw new StorageError(`tmux could not be stored in ${directory}.`);
  } finally {
    await rm(partial, { recursive: true, force: true });
  }
}
