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
  locations(agent, { env, home, matkaHome: "", node: "", entry: "" }).directory;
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
  /** Copilot. */
  data: z
    .looseObject({
      context: z.looseObject({ cwd: z.string().optional() }).optional(),
    })
    .optional(),
  /** Grok. */
  workspacePaths: z.array(z.string()).optional(),
  /** Antigravity. */
  workspace: z.string().optional(),
});
/** Reads the names of folders and nothing else. */
async function foldersIn(file: string, sessionId?: string) {
  const found: string[] = [];
  const stream = createReadStream(file, "utf8");
  try {
    let count = 0;
    for await (const text of createInterface({ input: stream })) {
      if (sessionId && !text.includes(`"conversationId":"${sessionId}"`))
        continue;
      if (++count > MAX_LINES) break;
      let json: unknown;
      try {
        json = JSON.parse(text);
      } catch {
        continue;
      }
      const { data } = line.safeParse(json);
      const cwd =
        data?.cwd ??
        data?.payload?.cwd ??
        data?.data?.context?.cwd ??
        data?.workspacePaths?.[0] ??
        data?.workspace;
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

/** Where an agent keeps its own record of each conversation. */
type Records = {
  /** In its settings directory. */
  folder: string;
  /** Where they are if not there. */
  elsewhere?: (place: Place) => string | undefined;
  /** Files that could hold this conversation, in that folder. */
  files: (root: string, sessionId: string) => Promise<string[]>;
  /** The folder that this record belongs to, of those it names. */
  home: (
    folders: string[],
    file: string,
  ) => string | undefined | Promise<string | undefined>;
  /** One file about all conversations, which names the folders instead. */
  index?: string;
};
const first = ([one]: string[]) => one;
/** Every folder may have one with this ID. */
const inEach = (file: (sessionId: string) => string) =>
  async function files(root: string, sessionId: string) {
    return (await readdir(root)).map((name) => join(name, file(sessionId)));
  };
const records: Record<AgentKind, Records> = {
  claude_code: {
    folder: "projects",
    files: inEach((sessionId) => `${sessionId}.jsonl`),
    home: (folders, file) =>
      folders.find((one) => slug(one) === basename(dirname(file))) ??
      folders[0],
  },
  codex: {
    folder: "sessions",
    files: async (root, sessionId) =>
      (await readdir(root, { recursive: true })).filter((name) =>
        name.endsWith(`-${sessionId}.jsonl`),
      ),
    home: first,
  },
  grok: {
    folder: "agent-host/sessions",
    files: (_root, sessionId) =>
      Promise.resolve([join(sessionId, "meta.json")]),
    home: first,
  },
  cursor: {
    folder: "chats",
    elsewhere: ({ env }) => {
      const { CURSOR_CONFIG_DIR: own, XDG_CONFIG_HOME: shared } = env;
      if (own?.trim()) return own;
      return shared?.trim() ? join(shared, "cursor") : undefined;
    },
    files: inEach((sessionId) => join(sessionId, "meta.json")),
    home: first,
  },
  antigravity: {
    folder: "antigravity-cli/conversations",
    files: (_root, sessionId) => Promise.resolve([`${sessionId}.db`]),
    // Absent for conversations without the interface.
    index: "../history.jsonl",
    home: first,
  },
  copilot: {
    folder: "session-state",
    files: (_root, sessionId) =>
      Promise.resolve([join(sessionId, "events.jsonl")]),
    home: first,
  },
  gemini: {
    folder: "tmp",
    // The name has only the beginning of the ID, so the content decides.
    files: async (root, sessionId) => {
      const names = (await readdir(root, { recursive: true })).filter((name) =>
        name.endsWith(`-${sessionId.slice(0, 8)}.jsonl`),
      );
      const isThis = await Promise.all(
        names.map(async (name) => {
          const [head = ""] = (await readFile(join(root, name), "utf8")).split(
            "\n",
            1,
          );
          return head.includes(`"sessionId":"${sessionId}"`);
        }),
      );
      return names.filter((_, index) => isThis[index]);
    },
    home: async (_folders, file) =>
      (
        await readFile(
          join(dirname(file), "..", ".project_root"),
          "utf8",
        ).catch(() => "")
      ).trim() || undefined,
  },
};

/**
 * Looks for the agent's own record of a conversation, so that a wrong ID or a
 * wrong settings directory is noticed before anything is started.
 */
export async function findHistory(
  agent: AgentKind,
  sessionId: string,
  place: Place,
): Promise<History> {
  const { folder, elsewhere, files, home, index } = records[agent];
  const root = join(elsewhere?.(place) ?? directoryOf(agent, place), folder);
  if (!existsSync(root)) return { state: "missing" };
  const [file] = (await files(root, sessionId))
    .map((name) => join(root, name))
    .filter(isFile)
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
  if (!file) return { state: "missing" };
  const all = index && join(root, index);
  const folders = !all
    ? await foldersIn(file)
    : isFile(all)
      ? await foldersIn(all, sessionId)
      : [];
  return { state: "found", cwd: await home(folders, file) };
}

const isAlive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
/** The processes that an agent notes for a conversation that it has open. */
const holders: Partial<
  Record<AgentKind, (root: string, sessionId: string) => Promise<number[]>>
> = {
  claude_code: async (root, sessionId) => {
    const directory = join(root, "sessions");
    const names = (await readdir(directory)).filter((one) =>
      /^\d+\.json$/u.test(one),
    );
    const found = await Promise.all(
      names.map(async (name) => {
        try {
          return liveSchema.parse(
            JSON.parse(await readFile(join(directory, name), "utf8")),
          );
        } catch {
          // Just written or removed, or of another version.
          return undefined;
        }
      }),
    );
    return found.flatMap((one) =>
      one?.sessionId === sessionId ? [one.pid] : [],
    );
  },
  copilot: async (root, sessionId) =>
    (await readdir(join(root, "session-state", sessionId))).flatMap((name) => {
      const pid = /^inuse\.(\d+)\.lock$/u.exec(name)?.[1];
      return pid ? [Number(pid)] : [];
    }),
};
const liveSchema = z.looseObject({ pid: z.int(), sessionId: z.string() });
/** Whether the agent leaves a note about what it has open. */
export const canTellOpen = (agent: AgentKind) => holders[agent] !== undefined;
/**
 * The process that has a conversation open. Claude Code would open it a second
 * time without a question. Codex keeps one copy for all terminals, so it needs
 * no such check. Undefined also when the agent does not say.
 */
export async function openIn(
  agent: AgentKind,
  sessionId: string,
  place: Place,
): Promise<number | undefined> {
  const found = await holders[agent]?.(
    directoryOf(agent, place),
    sessionId,
  ).catch(() => []);
  return found?.find(isAlive);
}
