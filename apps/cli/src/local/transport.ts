import { isAbsolute, join } from "node:path";
import { StorageError } from "./files.ts";

/**
 * Where the daemon listens. This is the only place that knows the platform's
 * local transport. Only Linux has been verified.
 *
 * The path depends on Matka's directory alone, because a hook inherits the
 * agent's environment, which may lack variables such as XDG_RUNTIME_DIR.
 */
export function endpoint(
  home: string,
  platform: NodeJS.Platform = process.platform,
) {
  if (platform !== "linux" && platform !== "darwin")
    throw new StorageError(
      "The Matka daemon does not support this system yet.",
    );
  if (!isAbsolute(home))
    throw new StorageError("MATKA_HOME must be an absolute path.");
  const directory = join(home, "run");
  const socket = join(directory, "daemon.sock");
  // The kernel truncates or rejects longer socket addresses.
  if (Buffer.byteLength(socket) > (platform === "linux" ? 107 : 103))
    throw new StorageError(
      "The path to the daemon socket is too long. Set MATKA_HOME to a shorter one.",
    );
  return { directory, socket, lock: join(directory, "daemon.lock") };
}
export type Endpoint = ReturnType<typeof endpoint>;
