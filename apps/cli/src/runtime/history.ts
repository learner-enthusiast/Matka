import { createHash } from "node:crypto";
import { createReadStream, existsSync, realpathSync, statSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { createInterface } from "node:readline";
import type { AgentKind } from "@matka/protocol";
import { z } from "zod";
import { locations, type SetupEnvironment } from "../setup/agents.ts";

type Place = Pick<SetupEnvironment, "env" | "home">;
/** Enough to find the folder, which stands near the beginning. */
const MAX_LINES = 200;

/** Where the agent keeps its settings and conversations. */
const directoryOf = (agent: AgentKind, { env, home }: Place) =>
  dirname(
    locations(agent, { env, home, matkaHome: "", node: "", entry: "" })
      .settings,
  );
const real = (path: string) => {
  try {
    return realpathSync(path);
  } catch {
    return path;
  }
};
/**
 * Tells conversations of different settings directories apart. Undefined for
 * the usual one. Says nothing about where the directory is.
 */
export function profileOf(agent: AgentKind, place: Place) {
  const used = real(directoryOf(agent, place));
  if (used === real(directoryOf(agent, { ...place, env: {} })))
    return undefined;
  return createHash("sha256").update(used).digest("hex").slice(0, 16);
}

export type History =
  | { state: "missing" }
  /** The folder that the conversation belongs to. */
  | { state: "found"; cwd: string | undefined };

const line = z.looseObject({
  cwd: z.string().optional(),
  payload: z.looseObject({ cwd: z.string().optional() }).optional(),
});
/** Reads the names of folders and nothing else. */
async function foldersIn(file: string) {
  const found: string[] = [];
  const stream = createReadStream(file, "utf8");
  try {
    let count = 0;
    for await (const text of createInterface({ input: stream })) {
      if (++count > MAX_LINES) break;
      let json: unknown;
      try {
        json = JSON.parse(text);
      } catch {
        continue;
      }
      const { data } = line.safeParse(json);
      const cwd = data?.cwd ?? data?.payload?.cwd;
      if (cwd) found.push(cwd);
    }
  } finally {
    stream.destroy();
  }
  return found;
}

const isFile = (path: string) => {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
};
/** How Claude Code names the directory of a project. */
const slug = (cwd: string) => cwd.replace(/[^a-zA-Z0-9]/gu, "-");

/**
 * Looks for the agent's own record of a conversation, so that a wrong ID or a
 * wrong settings directory is noticed before anything is started.
 */
export async function findHistory(
  agent: AgentKind,
  sessionId: string,
  place: Place,
): Promise<History> {
  const directory = directoryOf(agent, place);
  const root = join(
    directory,
    agent === "claude_code" ? "projects" : "sessions",
  );
  if (!existsSync(root)) return { state: "missing" };
  const names =
    agent === "claude_code"
      ? (await readdir(root)).map((name) => join(name, `${sessionId}.jsonl`))
      : (await readdir(root, { recursive: true })).filter((name) =>
          name.endsWith(`-${sessionId}.jsonl`),
        );
  const [file] = names
    .map((name) => join(root, name))
    .filter(isFile)
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
  if (!file) return { state: "missing" };
  const folders = await foldersIn(file);
  const cwd =
    (agent === "claude_code"
      ? folders.find((one) => slug(one) === basename(dirname(file)))
      : undefined) ?? folders[0];
  return { state: "found", cwd };
}

const isAlive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
const liveSchema = z.looseObject({ pid: z.int(), sessionId: z.string() });
/**
 * The process that has a conversation of Claude Code open, which would open it
 * a second time without a question. Codex keeps one copy for all terminals, so
 * it needs no such check. Undefined also when Claude Code does not say.
 */
export async function openIn(
  agent: AgentKind,
  sessionId: string,
  place: Place,
): Promise<number | undefined> {
  if (agent !== "claude_code") return undefined;
  const directory = join(directoryOf(agent, place), "sessions");
  const names = await readdir(directory).catch(() => []);
  for (const name of names.filter((one) => /^\d+\.json$/u.test(one)))
    try {
      const { pid, sessionId: open } = liveSchema.parse(
        JSON.parse(await readFile(join(directory, name), "utf8")),
      );
      if (open === sessionId && isAlive(pid)) return pid;
    } catch {
      // Just written or removed, or of another version.
    }
  return undefined;
}
