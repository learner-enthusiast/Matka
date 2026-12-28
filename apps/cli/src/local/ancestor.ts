import { execFile } from "node:child_process";
import { readdir, readFile } from "node:fs/promises";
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

/** Where agents run commands: a shell, or a helper that shuts one in. */
const runner = /^(?:ba|da|z|k|fi|c|tc)?sh$|^(?:pwsh|nu)$|sandbox/iu;
type Row = { pid: number; parent: number; name: string };

async function childrenOf(pid: number): Promise<Row[]> {
  if (process.platform === "linux") {
    const tasks = `/proc/${String(pid)}/task`;
    const lists = await Promise.all(
      // A thread can end in between.
      (await readdir(tasks)).map((id) =>
        readFile(`${tasks}/${id}/children`, "utf8").catch(() => ""),
      ),
    );
    const ids = lists.join(" ").split(/\s+/u).filter(Boolean).map(Number);
    const rows = await Promise.all(
      ids.map((id) =>
        lookUp(id).then(
          (found) => [{ pid: id, ...found }],
          () => [],
        ),
      ),
    );
    return rows.flat();
  }
  const { stdout } = await promisify(execFile)(
    ...(["ps", ["-A", "-o", "pid=,ppid=,comm="]] as const),
    { timeout: TIMEOUT_MS },
  );
  const rows = stdout.split("\n").flatMap((line) => {
    const [, id, parent, name = ""] =
      /^\s*(\d+)\s+(\d+)\s+(.+?)\s*$/u.exec(line) ?? [];
    const row = { pid: Number(id), parent: Number(parent) };
    return id ? [{ ...row, name: basename(name).replace(/^-/u, "") }] : [];
  });
  if (!rows.some((row) => row.pid === pid)) throw new Error("gone");
  return rows.filter(({ parent }) => parent === pid);
}

/**
 * The shells that this program runs right now, one for each command. Agents
 * also start other programs, at any time. Undefined if this one is gone.
 */
export async function shellsOf(pid: number): Promise<number[] | undefined> {
  try {
    const children = await childrenOf(pid);
    return children
      .filter(({ name }) => runner.test(name))
      .map((one) => one.pid);
  } catch {
    return undefined;
  }
}
