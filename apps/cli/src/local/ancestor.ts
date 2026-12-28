import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import { promisify } from "node:util";

const TIMEOUT_MS = 500;

async function lookUp(pid: number) {
  if (process.platform === "linux") {
    // The name stands in brackets and may have any character in it.
    const text = await readFile(`/proc/${String(pid)}/stat`, "utf8");
    const [, name = "", parent] = /^\d+ \((.*)\) \S (\d+) /su.exec(text) ?? [];
    return { name, parent: Number(parent) };
  }
  const { stdout } = await promisify(execFile)(
    "ps",
    ["-o", "ppid=,comm=", "-p", String(pid)],
    { timeout: TIMEOUT_MS },
  );
  const [, parent, name = ""] = /^\s*(\d+)\s+(.+?)\s*$/su.exec(stdout) ?? [];
  return { name: basename(name).replace(/^-/u, ""), parent: Number(parent) };
}

/**
 * The agent that runs this hook. There may be a shell between the two.
 * Undefined if that is not certain, for example because the agent is gone.
 */
export async function agentProcess(pid = process.ppid) {
  try {
    const { name, parent } = await lookUp(pid);
    const found = /^(?:ba|da|z|k)?sh$/u.test(name) ? parent : pid;
    return Number.isInteger(found) && found > 1 ? found : undefined;
  } catch {
    return undefined;
  }
}
