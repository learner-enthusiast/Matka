import { createHash } from "node:crypto";
import { createReadStream, existsSync, realpathSync, statSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { adapters } from "@matka/adapters";
import {
  agentSessionIdSchema,
  type AgentKind,
  type KeptConversation,
  type SessionView,
} from "@matka/protocol";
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
  | {
      state: "found";
      cwd: string | undefined;
      /** Only a host can go on with it, not the agent's own interface. */
      hostedOnly?: true;
    };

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
  /** Beside that folder, where hosted conversations are kept apart. */
  hosted?: (sessionId: string) => string;
  /** The folder that this record belongs to, of those it names. */
  home: (
    folders: string[],
    file: string,
  ) => string | undefined | Promise<string | undefined>;
  /** One file about all conversations, which names the folders instead. */
  index?: string;
  /** How far below that folder the files are, and which part of the name is the ID. */
  every: { depth: number; name: RegExp };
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
    // Those of subagents are one level further down.
    every: { depth: 2, name: /^[^/]+\/([^/]+)\.jsonl$/u },
  },
  codex: {
    folder: "sessions",
    files: async (root, sessionId) =>
      (await readdir(root, { recursive: true })).filter((name) =>
        name.endsWith(`-${sessionId}.jsonl`),
      ),
    home: first,
    every: {
      depth: 4,
      name: /\/rollout-[^/]*-([\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})\.jsonl$/u,
    },
  },
  grok: {
    folder: "agent-host/sessions",
    files: (_root, sessionId) =>
      Promise.resolve([join(sessionId, "meta.json")]),
    home: first,
    every: { depth: 2, name: /^([^/]+)\/meta\.json$/u },
  },
  cursor: {
    folder: "chats",
    elsewhere: ({ env }) => {
      const { CURSOR_CONFIG_DIR: own, XDG_CONFIG_HOME: shared } = env;
      if (own?.trim()) return own;
      return shared?.trim() ? join(shared, "cursor") : undefined;
    },
    files: inEach((sessionId) => join(sessionId, "meta.json")),
    hosted: (sessionId) => join("acp-sessions", sessionId, "meta.json"),
    home: first,
    every: { depth: 3, name: /^[^/]+\/([^/]+)\/meta\.json$/u },
  },
  antigravity: {
    folder: "antigravity-cli/conversations",
    files: (_root, sessionId) => Promise.resolve([`${sessionId}.db`]),
    // Absent for conversations without the interface.
    index: "../history.jsonl",
    home: first,
    every: { depth: 1, name: /^([^/]+)\.db$/u },
  },
  copilot: {
    folder: "session-state",
    files: (_root, sessionId) =>
      Promise.resolve([join(sessionId, "events.jsonl")]),
    home: first,
    every: { depth: 2, name: /^([^/]+)\/events\.jsonl$/u },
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
    // Only its content has the whole ID.
    every: { depth: 3, name: /^[^/]+\/chats\/session-[^/]*\.jsonl$/u },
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
  const { folder, elsewhere, files, hosted, home, index } = records[agent];
  const base = elsewhere?.(place) ?? directoryOf(agent, place);
  const apart = hosted && join(base, hosted(sessionId));
  if (apart && isFile(apart))
    return {
      ...{ state: "found", hostedOnly: true },
      cwd: await home(await foldersIn(apart), apart),
    };
  const root = join(base, folder);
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

/** Names at exactly this depth. What cannot be opened has none. */
async function namesAt(root: string, depth: number): Promise<string[]> {
  const names = await readdir(root).catch(() => []);
  if (depth === 1) return names;
  const below = await Promise.all(
    names.map(async (name) =>
      (await namesAt(join(root, name), depth - 1)).map(
        (one) => `${name}/${one}`,
      ),
    ),
  );
  return below.flat();
}
const headSchema = z.looseObject({
  /** Codex. A subagent has an object here, and `codex exec` this word. */
  payload: z.looseObject({ source: z.unknown() }).optional(),
  /** Cursor. */
  hasConversation: z.boolean().optional(),
  /** Gemini. */
  sessionId: z.string().optional(),
  kind: z.string().optional(),
});
/** What begins the record, or nothing if it is no JSON. */
async function headOf(file: string) {
  const stream = createReadStream(file, "utf8");
  try {
    for await (const text of createInterface({ input: stream }))
      return headSchema.safeParse(JSON.parse(text)).data;
  } catch {
    return undefined;
  } finally {
    stream.destroy();
  }
  return undefined;
}
/** Whether a person could have talked to it, as far as the record says. */
const isOwn = (head: z.infer<typeof headSchema> | undefined) => {
  const source = head?.payload?.source;
  return (
    typeof source !== "object" &&
    source !== "exec" &&
    head?.hasConversation !== false &&
    (head?.kind === undefined || head.kind === "main")
  );
};
/** The folder of each conversation, where one file names them all. */
async function foldersOfAll(file: string) {
  const found = new Map<string, string>();
  const text = await readFile(file, "utf8").catch(() => "");
  const entry = z.object({ conversationId: z.string(), workspace: z.string() });
  for (const one of text.split("\n")) {
    if (!one) continue;
    try {
      const { data } = entry.safeParse(JSON.parse(one));
      if (data && !found.has(data.conversationId))
        found.set(data.conversationId, data.workspace);
    } catch {
      // Just being written.
    }
  }
  return found;
}

/** Records that are looked into for one list, of which most may be elsewhere. */
const MAX_LOOKED_AT = 400;
/** What a record says once and for all, so that it is not read every time. */
const looked = new Map<string, { sessionId: string; cwd: string } | null>();
const MAX_REMEMBERED = 5_000;

/**
 * The newest conversations of an agent in folders that are allowed. It takes
 * their IDs, folders and times, and nothing that was said.
 */
export async function listHistory(
  agent: AgentKind,
  place: Place,
  {
    limit,
    projectOf,
  }: { limit: number; projectOf: (cwd: string) => string | undefined },
): Promise<KeptConversation[]> {
  const { folder, elsewhere, home, index, every } = records[agent];
  const root = join(elsewhere?.(place) ?? directoryOf(agent, place), folder);
  const files = (await namesAt(root, every.depth))
    .filter((name) => every.name.test(name))
    .flatMap((name) => {
      const file = join(root, name);
      const stats = statSync(file, { throwIfNoEntry: false });
      return stats?.isFile() ? [{ name, file, at: stats.mtimeMs }] : [];
    })
    .sort((a, b) => b.at - a.at)
    .slice(0, MAX_LOOKED_AT);
  const known = index ? await foldersOfAll(join(root, index)) : undefined;
  const look = async (name: string, file: string) => {
    const before = known ? undefined : looked.get(file);
    if (before !== undefined) return before;
    const head = known ? undefined : await headOf(file);
    if (!isOwn(head)) {
      looked.set(file, null);
      return null;
    }
    const sessionId = every.name.exec(name)?.[1] ?? head?.sessionId;
    if (!agentSessionIdSchema.safeParse(sessionId).success || !sessionId)
      return null;
    const cwd = known
      ? known.get(sessionId)
      : await home(await foldersIn(file), file);
    if (!cwd) return null;
    const found = { sessionId, cwd: real(cwd) };
    if (looked.size >= MAX_REMEMBERED) looked.clear();
    if (!known) looked.set(file, found);
    return found;
  };
  const found: KeptConversation[] = [];
  for (const { name, file, at } of files) {
    if (found.length >= limit) break;
    const one = await look(name, file).catch(() => null);
    const projectId = one && projectOf(one.cwd);
    if (!projectId || found.some((o) => o.agentSessionId === one.sessionId))
      continue;
    found.push({
      ...{ agent, agentSessionId: one.sessionId, projectId },
      at: new Date(at).toISOString(),
    });
  }
  return found;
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
 * Whether a session that the daemon knows may be open in another terminal,
 * for agents that leave no note. One server for all terminals can open it
 * again. Any other program would write to it from two places.
 */
export const mayBeOpen = (
  agent: AgentKind,
  known: Pick<SessionView, "stale" | "status"> | undefined,
) =>
  known !== undefined &&
  !known.stale &&
  !canTellOpen(agent) &&
  (adapters[agent].launch.hooksInherit
    ? known.status !== "ended"
    : ["working", "waiting_for_input"].includes(known.status));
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
