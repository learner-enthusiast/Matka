import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { adapters } from "@matka/adapters";
import type { AgentKind } from "@matka/protocol";
import fc from "fast-check";
import { check, same, type Family } from "../../family.ts";
import { agents, hookOf } from "./speech.ts";

const dist = (path: string) =>
  new URL(`../../../../../apps/cli/dist/${path}`, import.meta.url).href;
const { applyPlan, planSetup, planUninstall } = (await import(
  dist("setup/setup.js")
)) as typeof import("../../../../../apps/cli/src/setup/setup.ts");

const some = <T>(...values: T[]) => fc.constantFrom(...values);
/** Where each keeps its hooks, and whether the file is Matka's alone. */
const files: Record<AgentKind, { path: string; key: string; own?: true }> = {
  claude_code: { path: ".claude/settings.json", key: "hooks" },
  codex: { path: ".codex/hooks.json", key: "hooks" },
  grok: { path: ".grok/hooks/matka.json", key: "hooks", own: true },
  cursor: { path: ".cursor/hooks.json", key: "hooks" },
  copilot: { path: ".copilot/hooks/matka.json", key: "hooks", own: true },
  antigravity: { path: ".gemini/config/hooks.json", key: "matka" },
  gemini: { path: ".gemini/settings.json", key: "hooks" },
};
const programs: Record<AgentKind, string> = {
  ...{ claude_code: "claude", codex: "codex", grok: "grok" },
  ...{ cursor: "cursor-agent", copilot: "copilot", antigravity: "agy" },
  gemini: "gemini",
};
const word = fc.stringMatching(/^[a-z][a-zA-Z]{2,9}$/u);
const theirs = fc.record({
  /** Settings that have nothing to do with hooks. */
  settings: fc.dictionary(
    word.map((name) => `my${name}`),
    fc.oneof(fc.integer(), fc.boolean(), fc.string(), fc.array(word)),
    { maxKeys: 4 },
  ),
  /** Hooks of the person, some for the same events as Matka's. */
  hooks: fc.array(
    fc.record({
      event: some("prompt", "tool", "done", "start", "MyEvent"),
      command: fc.string({ minLength: 1, maxLength: 30 }),
      matcher: fc.option(word),
    }),
    { maxLength: 4 },
  ),
  indent: some("  ", "\t", "    ", ""),
  switches: fc.boolean(),
});
const scenario = fc.record({
  kind: some("set up", "set up", "refused", "one of them"),
  agents: fc.uniqueArray(fc.nat({ max: agents.length - 1 }), {
    ...{ minLength: 1, maxLength: 3 },
  }),
  theirs: fc.option(theirs, { freq: 5 }),
  bad: some('{"a":', "[]", '"x"', '{"KEY": 5}', '{"KEY": {"Stop": 1}}'),
  /** The person changes the file between setup and uninstall. */
  between: some("nothing", "nothing", "a setting", "a hook of Matka"),
  /** What the person has in the places where Antigravity says what it shows. */
  screen: some("no file", "nothing", "title", "both", "broken"),
  home: some("home", "my home", "größe", "a'b"),
});
type Of<T> = T extends fc.Arbitrary<infer U> ? U : never;
type Json = Record<string, unknown>;

const grouped = (agent: AgentKind, event: string) =>
  ["cursor", "copilot"].includes(agent)
    ? false
    : agent === "antigravity"
      ? ["PreToolUse", "PostToolUse"].includes(event)
      : true;
/** A file as a person could have written it for this agent. */
function write(
  agent: AgentKind,
  { settings, hooks, switches }: Of<typeof theirs>,
) {
  const all: Record<string, unknown[]> = {};
  for (const { event: moment, command, matcher } of hooks) {
    const event = hookOf[agent][moment] ?? moment;
    const handler = { type: "command", command };
    (all[event] ??= []).push(
      grouped(agent, event)
        ? { ...(matcher ? { matcher } : {}), hooks: [handler] }
        : handler,
    );
  }
  const extra =
    agent === "gemini" && switches
      ? { enabled: true, disabled: ["something of mine"] }
      : {};
  // In Antigravity's file, each program has hooks under a name of its own.
  const key = agent === "antigravity" ? "my-own" : "hooks";
  const isEmpty = !Object.keys({ ...all, ...extra }).length;
  return { ...settings, ...(isEmpty ? {} : { [key]: { ...extra, ...all } }) };
}
const everything = (folder: string): Record<string, string> =>
  Object.fromEntries(
    readdirSync(folder, { recursive: true, withFileTypes: true })
      .filter((one) => one.isFile())
      .map((one) => join(one.parentPath, one.name))
      .filter((path) => !path.includes("/.matka/"))
      .map((path) => [path, readFileSync(path, "utf8")]),
  );

async function run(one: Of<typeof scenario>) {
  const root = mkdtempSync(join(tmpdir(), "matka-setup-"));
  try {
    const home = join(root, one.home);
    const bin = join(root, "bin");
    const entry = join(root, "cli/dist/main.js");
    for (const folder of [home, bin, dirname(entry)])
      mkdirSync(folder, { recursive: true });
    writeFileSync(entry, "");
    const chosen = one.agents.map((index) => agents[index] ?? "codex");
    for (const agent of chosen) {
      // Some are found only at a place that belongs to the real program.
      const place = { grok: "grok/agent-host-2", cursor: "c/cursor-agent" }[
        agent as string
      ];
      const real = join(root, "real", place ?? programs[agent]);
      mkdirSync(dirname(real), { recursive: true });
      const { verifiedVersion } = adapters[agent];
      writeFileSync(real, `#!/bin/sh\necho ${verifiedVersion}\n`);
      chmodSync(real, 0o755);
      symlinkSync(real, join(bin, programs[agent]));
    }
    const environment = {
      ...{ home, matkaHome: join(home, ".matka"), node: process.execPath },
      ...{ entry, env: { PATH: `${bin}:/usr/bin:/bin` } },
    };
    const at = (agent: AgentKind) => join(home, files[agent].path);
    const read = (agent: AgentKind) =>
      JSON.parse(readFileSync(at(agent), "utf8")) as Json;
    if (one.theirs)
      for (const agent of chosen) {
        if (files[agent].own) continue;
        mkdirSync(dirname(at(agent)), { recursive: true });
        writeFileSync(
          at(agent),
          JSON.stringify(write(agent, one.theirs), null, one.theirs.indent),
        );
      }
    const [first = "codex"] = chosen;
    if (one.kind === "refused") {
      mkdirSync(dirname(at(first)), { recursive: true });
      const { key } = files[first];
      writeFileSync(at(first), one.bad.replace("KEY", key));
      const before = everything(home);
      const refused = await planSetup(environment, undefined).then(
        () => false,
        () => true,
      );
      check(refused, `Took a file that no agent could read: ${one.bad}`);
      same(everything(home), before, "Nothing is written then, for no agent");
      return;
    }
    // Antigravity has a second file, for what it shows.
    const shown = join(home, ".gemini/antigravity-cli/settings.json");
    const mineToo = { type: "command", command: "mine main.js" };
    const had = {
      ...{ "no file": undefined, broken: "{ // mine" },
      nothing: { trustedWorkspaces: ["/a"] },
      title: { title: mineToo, verbosity: "low" },
      both: { statusLine: mineToo, title: mineToo },
    }[one.screen];
    if (had !== undefined) {
      mkdirSync(dirname(shown), { recursive: true });
      writeFileSync(
        shown,
        typeof had === "string" ? had : JSON.stringify(had, null, 2),
      );
    }
    const only = one.kind === "one of them" ? first : undefined;
    const mine = only ? [only] : chosen;
    const before = everything(home);
    const plan = await planSetup(environment, only);
    same(everything(home), before, "Planning writes nothing");
    same([...plan.agents].sort(), [...mine].sort(), "Those that are installed");
    await applyPlan(plan, environment);

    for (const agent of mine) {
      const now = read(agent);
      const { key } = files[agent];
      const hooks = now[key] as Record<string, Json[]>;
      const wanted = adapters[agent].hooks.map(({ event }) => event);
      for (const event of wanted) {
        const entries = hooks[event] ?? [];
        const ours = entries.filter((entry) =>
          JSON.stringify(entry).includes("main.js"),
        );
        same(ours.length, 1, `${agent} ${event} once`);
        same(
          Array.isArray(ours[0]?.["hooks"]),
          grouped(agent, event),
          `${agent} ${event} in the shape that it reads`,
        );
      }
      if (one.theirs && !files[agent].own) {
        const old = write(agent, one.theirs) as Json;
        for (const [name, value] of Object.entries(old))
          if (name !== key) same(now[name], value, `${agent}: ${name}`);
        for (const [event, value] of Object.entries((old[key] ?? {}) as Json))
          same(
            Array.isArray(value)
              ? (hooks[event] ?? []).slice(0, value.length)
              : hooks[event],
            value,
            `${agent}: what the person had for ${event}`,
          );
      }
    }
    if (
      mine.includes("antigravity") &&
      !["both", "broken"].includes(one.screen)
    ) {
      const now = JSON.parse(readFileSync(shown, "utf8")) as Json;
      const key = one.screen === "title" ? "statusLine" : "title";
      const { [key]: ours, ...rest } = now;
      same(rest, had ?? {}, "What the person had there");
      check(JSON.stringify(ours).includes("antigravity"), `Its ${key}`);
    } else
      same(everything(home)[shown], before[shown], "A file that stays theirs");
    const after = everything(home);
    const again = await planSetup(environment, only);
    same(again.changes.length, 0, "A second setup changes nothing");
    await applyPlan(again, environment);
    same(everything(home), after, "Nor does applying it");

    const isShared = !files[first].own;
    if (one.between === "a setting" && isShared)
      writeFileSync(
        at(first),
        JSON.stringify({ ...read(first), addedLater: [1] }),
      );
    if (one.between === "a hook of Matka") {
      const text = readFileSync(at(first), "utf8");
      const edited = text.replace(/"(timeout\w*)": (\d+)/u, '"$1": 7');
      writeFileSync(at(first), edited);
    }
    await applyPlan(await planUninstall(environment, only), environment);
    if (one.between === "a hook of Matka") {
      const left = JSON.stringify(read(first)).match(/main\.js/gu)?.length ?? 0;
      same(left, 1, "The one that a person changed stays, and no other");
      return;
    }
    const left = everything(home);
    for (const [path, text] of Object.entries(before)) {
      const agent = mine.find((name) => at(name) === path);
      const extra =
        one.between === "a setting" && agent === first
          ? { addedLater: [1] }
          : {};
      check(left[path] !== undefined, `${path} is gone`);
      if (path === shown && one.screen === "broken") {
        same(left[path], text, "Left alone");
        continue;
      }
      const was = JSON.parse(text) as Json;
      const is = JSON.parse(left[path]) as Json;
      // What a new file of Cursor needs is harmless and may stay.
      if (agent === "cursor" && !("version" in was)) delete is["version"];
      same(is, { ...was, ...extra }, `${path} as it was`);
    }
    const added = Object.keys(left).filter((path) => !(path in before));
    const kept = one.between === "a setting" && isShared ? [at(first)] : [];
    same(
      added.filter((path) => !kept.includes(path)),
      [],
      "Nothing else is left",
    );
    check(!existsSync(join(home, ".grok/hooks/matka.json")), "Grok's file");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

export const agentSetup: Family = {
  id: "agent-setup",
  title: "Setup and uninstall beside what a person has in the same files",
  minimum: 1_500,
  environment:
    "Compiled setup in temporary homes. The programs are scripts that say a version.",
  database: false,
  open: () => ({
    scenarios: scenario,
    run: (one) => run(one as never),
    close: () => undefined,
  }),
};
