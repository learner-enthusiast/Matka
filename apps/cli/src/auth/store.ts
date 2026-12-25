import { randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { chmod, lstat, mkdir, open, rename, rm } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { deviceTokenSchema, parseTrustedOrigin } from "@matka/protocol";
import { z } from "zod";

const origin = z
  .string()
  .refine((value) => parseTrustedOrigin(value) === value);
const configSchema = z.object({
  version: z.literal(1),
  machineId: z.uuid(),
  /** The server used by the last successful pairing. Not a secret. */
  server: origin.optional(),
});
export type Config = z.infer<typeof configSchema>;
const credentialsSchema = z.object({
  version: z.literal(1),
  /** The token is only ever sent to this origin. */
  server: origin,
  webOrigin: origin,
  token: deviceTokenSchema,
  deviceId: z.uuid(),
  expiresAt: z.iso.datetime(),
});
export type Credentials = z.infer<typeof credentialsSchema>;

/** Its message is written by us and safe to display. */
export class StorageError extends Error {}

const windows = process.platform === "win32";

export function defaultDirectory(env: NodeJS.ProcessEnv = process.env) {
  if (env["MATKA_HOME"]) return env["MATKA_HOME"];
  return windows && env["LOCALAPPDATA"]
    ? join(env["LOCALAPPDATA"], "Matka")
    : join(homedir(), ".matka");
}

const errorCode = (error: unknown) =>
  error instanceof Error && "code" in error ? error.code : undefined;

export class Store {
  readonly directory: string;
  constructor(directory = defaultDirectory()) {
    this.directory = directory;
  }

  private path(name: string) {
    return join(this.directory, name);
  }

  // Windows has no Unix mode bits. There, the per-user profile ACL applies.
  private assertPrivate(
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

  private async checkDirectory() {
    const stats = await lstat(this.directory);
    if (!stats.isDirectory())
      throw new StorageError(`${this.directory} is not a real directory.`);
    this.assertPrivate(stats, this.directory, "700");
  }

  private async read<T>(name: string, schema: z.ZodType<T>) {
    const path = this.path(name);
    try {
      await this.checkDirectory();
      // Checking the open handle avoids a gap between the check and the read.
      const file = await open(
        path,
        constants.O_RDONLY | (windows ? 0 : constants.O_NOFOLLOW),
      );
      try {
        const stats = await file.stat();
        if (!stats.isFile() || stats.size > 16_384)
          throw new StorageError(`${path} is not a valid Matka file.`);
        this.assertPrivate(stats, path, "600");
        return schema.parse(JSON.parse(await file.readFile("utf8")));
      } finally {
        await file.close();
      }
    } catch (error) {
      if (errorCode(error) === "ENOENT") return undefined;
      if (error instanceof StorageError) throw error;
      // Parser errors can quote file contents, so never pass them on.
      throw new StorageError(
        `${path} could not be read safely. Delete it to start over.`,
      );
    }
  }

  private async write(name: string, value: object) {
    const path = this.path(name);
    const temporary = this.path(`.${name}.${randomUUID()}`);
    try {
      const created = await mkdir(this.directory, {
        recursive: true,
        mode: 0o700,
      });
      if (created && !windows) await chmod(this.directory, 0o700);
      await this.checkDirectory();
      try {
        const file = await open(temporary, "wx", 0o600);
        try {
          await file.writeFile(JSON.stringify(value) + "\n");
          await file.sync();
        } finally {
          await file.close();
        }
        await rename(temporary, path);
      } catch (error) {
        await rm(temporary, { force: true });
        throw error;
      }
    } catch (error) {
      if (error instanceof StorageError) throw error;
      throw new StorageError(`${path} could not be saved.`);
    }
  }

  readConfig(): Promise<Config | undefined> {
    return this.read("config.json", configSchema);
  }
  /** Creates the stable installation ID on first use. */
  async ensureConfig(): Promise<Config> {
    const existing = await this.readConfig();
    if (existing) return existing;
    const config: Config = { version: 1, machineId: randomUUID() };
    await this.write("config.json", config);
    return config;
  }
  saveConfig(config: Config) {
    return this.write("config.json", config);
  }
  readCredentials(): Promise<Credentials | undefined> {
    return this.read("credentials.json", credentialsSchema);
  }
  saveCredentials(credentials: Credentials) {
    return this.write("credentials.json", credentials);
  }
  async clearCredentials() {
    const path = this.path("credentials.json");
    try {
      await rm(path, { force: true });
    } catch {
      throw new StorageError(
        `${path} could not be removed. Delete it manually.`,
      );
    }
  }
}
