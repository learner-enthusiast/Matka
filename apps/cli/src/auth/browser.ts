import { spawn } from "node:child_process";

/**
 * Best effort. The caller passes an already validated activation URL, which is
 * a single argument to a fixed program and never reaches a shell.
 */
export function openBrowser(url: string) {
  const [command, ...args] =
    process.platform === "darwin"
      ? ["open", url]
      : process.platform === "win32"
        ? ["rundll32", "url.dll,FileProtocolHandler", url]
        : ["xdg-open", url];
  if (!command) return;
  const child = spawn(command, args, { stdio: "ignore", detached: true });
  child.on("error", () => undefined);
  child.unref();
}
