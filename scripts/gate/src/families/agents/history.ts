import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { AgentKind } from "@matka/protocol";
import fc from "fast-check";
import { same, type Family } from "../../family.ts";
import { agents } from "./speech.ts";

const dist = (path: string) =>
  new URL(`../../../../../apps/cli/dist/${path}`, import.meta.url).href;
const { findHistory, profileOf } = (await import(
  dist("runtime/history.js")
)) as typeof import("../../../../../apps/cli/src/runtime/history.ts");
const { parseResume } = (await import(
  dist("commands/resume.js")
)) as typeof import("../../../../../apps/cli/src/commands/resume.ts");

const some = <T>(...values: T[]) => fc.constantFrom(...values);
const scenario = fc.oneof(
  {
    weight: 4,
    arbitrary: fc
      .record({
        kind: some("records"),
        agent: some(...agents),
        /** Conversations that exist, and the one that is looked for. */
        kept: fc.uniqueArray(fc.uuid(), { minLength: 1, maxLength: 4 }),
        wanted: fc.oneof(
          fc.record({ kept: fc.nat({ max: 3 }) }),
          fc.record({ id: fc.uuid() }),
          /** Shares the beginning with one that exists. */
          fc.record({ like: fc.nat({ max: 3 }) }),
        ),
        folder: some("shop", "my shop", "größe 日本", "$(id)", "a'b", "-x"),
        where: some("usual", "usual", "moved", "other place", "linked"),
        damage: some("none", "none", "broken lines", "no folder", "directory"),
      })
      .filter(
        ({ agent, damage }) => agent !== "gemini" || damage !== "directory",
      ),
  },
  {
    weight: 1,
    arbitrary: fc.record({
      kind: some("words"),
      agent: some(
        "claude",
        "codex",
        "grok",
        "cursor",
        "copilot",
        "agy",
        "gemini",
      ),
      id: fc.oneof(
        fc.string({ unit: "grapheme", maxLength: 50 }),
        some(
          ...["latest", "last", "1", "-1", "--last", "../../x", "..", "/etc"],
          ...["$(id)", "a;b", "0000000a", ""],
        ),
        fc.uuid().map((id) => `${id}/..`),
        fc.uuid().map((id) => `${id} --yolo`),
        fc.uuid().map((id) => ` ${id}`),
      ),
    }),
  },
);
type Of<T> = T extends fc.Arbitrary<infer U> ? U : never;
type Kept = Extract<Of<typeof scenario>, { kept: string[] }>;

/** Where the real programs keep a conversation, and the variable that moves it. */
const places: Record<
  AgentKind,
  { usual: string; variable?: string; moved?: (root: string) => string }
> = {
  claude_code: { usual: ".claude", variable: "CLAUDE_CONFIG_DIR" },
  codex: { usual: ".codex", variable: "CODEX_HOME" },
  grok: { usual: ".grok", variable: "GROK_HOME" },
  copilot: { usual: ".copilot", variable: "COPILOT_HOME" },
  cursor: { usual: ".cursor", variable: "CURSOR_CONFIG_DIR" },
  gemini: {
    ...{ usual: ".gemini", variable: "GEMINI_CLI_HOME" },
    moved: (root) => join(root, ".gemini"),
  },
  antigravity: { usual: ".gemini" },
};
function files(agent: AgentKind, id: string, cwd: string) {
  const one = (path: string, ...lines: object[]) => ({ path, lines });
  switch (agent) {
    case "claude_code":
      return [
        one(
          `projects/${cwd.replace(/[^a-zA-Z0-9]/gu, "-")}/${id}.jsonl`,
          ...[{ type: "summary" }, { cwd, sessionId: id }],
        ),
      ];
    case "codex":
      return [
        one(
          `sessions/2026/12/28/rollout-2026-12-28T10-00-00-${id}.jsonl`,
          ...[{ type: "session_meta", payload: { id, cwd } }],
        ),
      ];
    case "grok":
      return [
        one(`agent-host/sessions/${id}/meta.json`, {
          ...{ sessionId: id, workspacePaths: [cwd] },
        }),
      ];
    case "copilot":
      return [
        one(`session-state/${id}/events.jsonl`, {
          ...{ type: "session.start", data: { context: { cwd } } },
        }),
      ];
    case "cursor":
      return [one(`chats/0123456789abcdef/${id}/meta.json`, { cwd })];
    case "gemini":
      return [
        one(
          `tmp/${id.slice(0, 13)}/chats/session-2026-12-28T10-00-${id.slice(0, 8)}.jsonl`,
          ...[{ sessionId: id }, { type: "user", content: "x" }],
        ),
      ];
    case "antigravity":
      return [one(`antigravity-cli/conversations/${id}.db`)];
  }
}

async function runRecords(one: Kept) {
  const home = mkdtempSync(join(tmpdir(), "matka-history-"));
  try {
    const { agent, where, damage, kept } = one;
    const { usual, variable, moved = (root: string) => root } = places[agent];
    const cwd = join(home, "work", one.folder);
    const other = join(home, "other place");
    const isMoved = variable !== undefined && where === "moved";
    const root = isMoved ? moved(other) : join(home, usual);
    if (where === "linked") {
      mkdirSync(join(home, "real"), { recursive: true });
      symlinkSync(join(home, "real"), root);
    }
    const wanted =
      "id" in one.wanted
        ? one.wanted.id
        : "kept" in one.wanted
          ? (kept[one.wanted.kept % kept.length] ?? "")
          : `${(kept[one.wanted.like % kept.length] ?? "").slice(0, 8)}-0000-4000-8000-000000000000`;
    const cwdOf = (id: string) => (id === wanted ? cwd : join(home, "wrong"));
    const history: string[] = [];
    for (const id of kept)
      for (const { path, lines } of files(agent, id, cwdOf(id))) {
        const file = join(root, path);
        mkdirSync(dirname(file), { recursive: true });
        if (damage === "directory" && id === wanted) {
          mkdirSync(file);
          continue;
        }
        const text = lines.map((line) => JSON.stringify(line));
        // Gemini and Antigravity keep the folder in another file.
        if (agent === "gemini")
          writeFileSync(
            join(dirname(file), "../.project_root"),
            damage === "no folder" ? "" : cwdOf(id),
          );
        history.push(
          JSON.stringify({ display: `about ${wanted}`, workspace: "/wrong" }),
          JSON.stringify({
            ...{ display: "x", workspace: cwdOf(id), conversationId: id },
          }),
        );
        const isBroken = damage === "broken lines" && agent !== "gemini";
        writeFileSync(
          file,
          (damage === "no folder" && agent !== "gemini"
            ? ["{}"]
            : [...(isBroken ? ["{", "null", "[1]"] : []), ...text]
          ).join("\n") + "\n",
        );
      }
    if (agent === "antigravity" && damage !== "no folder")
      writeFileSync(
        join(root, "antigravity-cli/history.jsonl"),
        [...(damage === "broken lines" ? ["{"] : []), ...history].join("\n"),
      );
    const env =
      variable && ["moved", "other place"].includes(where)
        ? { [variable]: where === "moved" ? other : join(home, "nowhere") }
        : {};
    const place = { home, env };
    const isThere =
      kept.includes(wanted) &&
      damage !== "directory" &&
      !(variable && where === "other place");
    const found = await findHistory(agent, wanted, place);
    same(
      found.state === "found"
        ? [found.state, found.cwd ?? null]
        : [found.state],
      isThere ? ["found", damage === "no folder" ? null : cwd] : ["missing"],
      "The very conversation, and its folder",
    );
    // Cursor's variable moves its conversations, but never its settings.
    const hasProfile = Object.keys(env).length > 0 && agent !== "cursor";
    same(
      /^[\da-f]{16}$/u.test(profileOf(agent, place) ?? ""),
      hasProfile,
      "Another settings directory has another name",
    );
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}

export const agentHistory: Family = {
  id: "agent-history",
  title: "Finding exactly one conversation among what the agents keep",
  minimum: 1_500,
  environment:
    "Compiled CLI, with files as the real agents write them in a temporary home.",
  database: false,
  open: () => ({
    scenarios: scenario,
    run: async (raw) => {
      const one = raw as unknown as Of<typeof scenario>;
      if ("kept" in one) await runRecords(one);
      else {
        const isWhole = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/iu.test(
          one.id,
        );
        same(
          parseResume([one.agent, one.id]) !== undefined,
          isWhole,
          "Only a whole ID names a conversation",
        );
      }
    },
    close: () => undefined,
  }),
};
