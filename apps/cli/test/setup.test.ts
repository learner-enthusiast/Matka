import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  lstatSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { beforeEach, describe, expect, test } from "vitest";
import {
  execute,
  localContext,
  type Context,
} from "../src/commands/registry.ts";
import { createDaemonClient } from "../src/local/client.ts";
import { compareVersions } from "../src/setup/agents.ts";
import { applyPlan, planSetup } from "../src/setup/setup.ts";
import { main, matka, payload, temporaryHome } from "./helpers.ts";

let home: string;
let context: Context;
let settings: string;
let codexHooks: string;
const agent = (name: string, version: string) => {
  const file = join(home, "bin", name);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `#!/bin/sh\necho "${name} ${version}"\n`);
  chmodSync(file, 0o755);
};
beforeEach(() => {
  home = temporaryHome();
  settings = join(home, ".claude/settings.json");
  codexHooks = join(home, ".codex/hooks.json");
  agent("claude", "2.1.358 (Claude Code)");
  agent("codex", "0.180.0");
  const matkaHome = join(home, ".matka");
  context = {
    ...localContext("1.2.3", "direct"),
    daemon: createDaemonClient(matkaHome),
    setup: {
      ...{ home, matkaHome, node: process.execPath, entry: main },
      env: { PATH: `${join(home, "bin")}:/usr/bin:/bin` },
    },
  };
});
const run = (...args: string[]) => execute(args, context);
const environment = () => {
  if (!context.setup) throw new Error("no setup environment");
  return context.setup;
};
/** Every file under the home, except the fake agents and Matka's backups. */
function snapshot() {
  const files: Record<string, string> = {};
  for (const entry of readdirSync(home, {
    recursive: true,
    withFileTypes: true,
  })) {
    const path = join(entry.parentPath, entry.name);
    if (entry.isFile() && !path.includes("/bin/") && !path.includes("backups"))
      files[path.slice(home.length + 1)] = readFileSync(path, "utf8");
  }
  return files;
}
const write = (path: string, value: unknown, mode = 0o600) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(
    path,
    typeof value === "string" ? value : JSON.stringify(value, null, 2) + "\n",
    { mode },
  );
};
type Settings = {
  hooks: Record<
    string,
    { matcher?: string; hooks: { command: string; args?: string[] }[] }[]
  >;
};
const read = (path: string) =>
  JSON.parse(readFileSync(path, "utf8")) as Settings;
const own = { type: "command", command: "my-own-hook", timeout: 9 };
const mine = {
  model: "opus",
  hooks: {
    Stop: [{ hooks: [own] }],
    PreToolUse: [{ matcher: "Bash", hooks: [own] }],
  },
  permissions: { allow: ["Bash(ls:*)"] },
};

test("versions compare by number", () => {
  expect(compareVersions("2.1.358", "2.1.99")).toBeGreaterThan(0);
  expect(compareVersions("0.180.0", "0.180.0")).toBe(0);
  expect(compareVersions("0.179.9", "0.180.0")).toBeLessThan(0);
});

test("a dry run writes nothing at all", async () => {
  write(settings, mine);
  const before = snapshot();
  const result = await run("setup", "--dry-run");
  expect(result.code).toBe(0);
  expect(result.message).toContain(settings);
  expect(result.message).toContain("Nothing was changed");
  expect(snapshot()).toEqual(before);
  expect(existsSync(join(home, ".matka"))).toBe(false);
  expect(existsSync(join(home, ".codex"))).toBe(false);
});

test("setup merges, repeats without effect, and uninstall restores", async () => {
  write(settings, mine, 0o640);
  const before = snapshot();
  const result = await run("setup");
  expect(result.message).toContain("Tracking stays off");
  expect(result.message).toContain("/hooks");
  const installed = snapshot();
  const claude = read(settings);
  expect(claude).toMatchObject({
    model: "opus",
    permissions: mine.permissions,
  });
  expect(claude.hooks["Stop"]).toHaveLength(2);
  expect(claude.hooks["Stop"]?.[0]).toEqual({ hooks: [own] });
  expect(claude.hooks["UserPromptExpansion"]?.[0]?.matcher).toBe("matka");
  expect(statSync(settings).mode & 0o777).toBe(0o640);
  expect(Object.keys(read(codexHooks).hooks)).toHaveLength(10);
  expect(installed[".claude/skills/matka/SKILL.md"]).toContain(
    "disable-model-invocation: true",
  );
  expect(installed[".agents/skills/matka/agents/openai.yaml"]).toContain(
    "allow_implicit_invocation: false",
  );

  expect((await run("setup")).message).toContain("already set up");
  expect(snapshot()).toEqual(installed);

  const removed = await run("uninstall");
  expect(removed.message).toContain("Previous versions");
  expect(snapshot()).toEqual(before);
  expect(existsSync(join(home, ".claude/skills/matka"))).toBe(false);
  expect((await run("uninstall")).message).toContain("not set up");
});

test("uninstall keeps edits that were made after setup", async () => {
  await run("setup");
  const changed = read(settings);
  changed.hooks["Stop"]?.unshift({ hooks: [own] });
  const edited = changed.hooks["PreToolUse"]?.[0]?.hooks[0];
  if (!edited) throw new Error("not installed");
  Object.assign(edited, { timeout: 1 });
  write(settings, { ...changed, theme: "dark" });
  const skill = join(home, ".claude/skills/matka/SKILL.md");
  writeFileSync(skill, readFileSync(skill, "utf8") + "My note.\n");

  // A second setup respects the edits too.
  const again = await run("setup");
  expect(again.message).toContain("keep 1 hooks that were edited");
  expect(read(settings).hooks["PreToolUse"]).toHaveLength(1);

  const result = await run("uninstall");
  expect(result.message).toContain("edited");
  expect(read(settings)).toEqual({
    hooks: { PreToolUse: [{ hooks: [edited] }], Stop: [{ hooks: [own] }] },
    theme: "dark",
  });
  expect(readFileSync(skill, "utf8")).toContain("My note.");
  expect(existsSync(codexHooks)).toBe(false);
});

test("setup updates its own hooks when Matka moves", async () => {
  write(settings, mine);
  await run("setup");
  const moved = join(home, "it's here/main.js");
  write(moved, "");
  context = { ...context, setup: { ...environment(), entry: moved } };
  expect((await run("doctor")).message).toContain("different Node or Matka");
  expect((await run("setup")).message).toContain("replace 13");
  expect(readFileSync(settings, "utf8")).not.toContain(main);
  expect(read(settings).hooks["Stop"]).toHaveLength(2);
  expect((await run("uninstall")).code).toBe(0);
  expect(read(settings)).toEqual(mine);
});

describe("problems leave everything as it was", () => {
  test.each([
    ["broken JSON", "{ // comment\n}", "not valid JSON"],
    ["a list", "[]", "not a JSON object"],
    ["odd hooks", '{"hooks":{"Stop":"x"}}', "unknown format"],
  ])("%s", async (_name, text, message) => {
    write(codexHooks, text);
    const before = snapshot();
    const result = await run("setup");
    expect(result).toMatchObject({ code: 1 });
    expect(result.message).toContain(message);
    expect(snapshot()).toEqual(before);
  });

  test("a skill with the same name that belongs to the user", async () => {
    write(join(home, ".agents/skills/matka/SKILL.md"), "mine");
    const before = snapshot();
    expect((await run("setup")).message).toContain("not Matka's");
    expect(snapshot()).toEqual(before);
    await run("uninstall");
    expect(snapshot()).toEqual(before);
  });

  test("a write that fails half way, at every step", async () => {
    write(settings, mine);
    const before = snapshot();
    const plan = await planSetup(environment(), undefined);
    expect(plan.changes.length).toBeGreaterThan(4);
    for (let step = 0; step < plan.changes.length; step++) {
      let count = 0;
      await expect(
        applyPlan(plan, environment(), (change) => {
          if (count++ === step) return Promise.reject(new Error("disk full"));
          write(change.path, change.after ?? "");
          return Promise.resolve();
        }),
      ).rejects.toThrow("Nothing was changed");
      expect(snapshot()).toEqual(before);
      expect(existsSync(join(home, ".codex"))).toBe(false);
    }
  });

  test("settings that change between planning and writing", async () => {
    write(settings, mine);
    const plan = await planSetup(environment(), undefined);
    write(settings, { ...mine, model: "other" });
    const before = snapshot();
    await expect(applyPlan(plan, environment())).rejects.toThrow(
      "changed while",
    );
    expect(snapshot()).toEqual(before);
  });
});

test("a symlinked settings file stays a symlink", async () => {
  const target = join(home, "dotfiles/claude.json");
  write(target, mine);
  mkdirSync(dirname(settings), { recursive: true });
  symlinkSync(target, settings);
  await run("setup");
  expect(lstatSync(settings).isSymbolicLink()).toBe(true);
  expect(read(target).hooks["Stop"]).toHaveLength(2);
  await run("uninstall");
  expect(read(target)).toEqual(mine);
});

test("only detected, supported and selected agents are touched", async () => {
  agent("claude", "2.0.0");
  const result = await run("setup");
  expect(result.message).toContain("Claude Code 2.0.0: skipped");
  expect(existsSync(settings)).toBe(false);
  expect(existsSync(codexHooks)).toBe(true);
  agent("claude", "2.2.0");
  expect(
    (await run("setup", "--agent", "claude", "--dry-run")).message,
  ).toMatch(/newer than the tested/u);
  rmSync(join(home, "bin"), { recursive: true });
  expect(await run("setup")).toMatchObject({ code: 1 });
  for (const args of [["--agent"], ["--agent", "x"], ["now"]])
    expect((await run("setup", ...args)).message).toContain("Usage: setup");
});

test("configured agent homes are used", async () => {
  const { env } = environment();
  const custom = {
    CLAUDE_CONFIG_DIR: join(home, "c1"),
    CODEX_HOME: join(home, "c2"),
  };
  context = {
    ...context,
    setup: { ...environment(), env: { ...env, ...custom } },
  };
  await run("setup");
  expect(existsSync(join(home, "c1/settings.json"))).toBe(true);
  expect(existsSync(join(home, "c1/skills/matka/SKILL.md"))).toBe(true);
  expect(existsSync(join(home, "c2/hooks.json"))).toBe(true);
  // Uninstall goes where setup went, whatever the environment says now.
  context = { ...context, setup: { ...environment(), env } };
  expect((await run("setup")).message).toContain("already set up in");
  await run("uninstall");
  expect(existsSync(join(home, "c1/settings.json"))).toBe(false);
});

test("doctor explains what is set up and what is not", async () => {
  const before = await run("doctor");
  expect(before.code).toBe(0);
  expect(before.message).toContain("Daemon: not running");
  expect(before.message).toContain("Not set up");
  await run("setup");
  const after = await run("doctor");
  expect(after.code).toBe(0);
  expect(after.message).toContain("13 of 13 hooks");
  expect(after.message).toContain("10 of 10 hooks");
  expect(after.message).toContain("/hooks");
  const broken = read(settings);
  delete broken.hooks["Stop"];
  write(settings, { ...broken, disableAllHooks: true });
  const result = await run("doctor");
  expect(result).toMatchObject({ code: 1, kind: "warning" });
  expect(result.message).toContain("12 of 13 hooks");
  expect(result.message).toContain("disableAllHooks");
});

test("doctor names a second installation, which stays unused", async () => {
  const other = join(home, "other/claude");
  mkdirSync(dirname(other));
  writeFileSync(other, '#!/bin/sh\necho "1.0.0"\n');
  chmodSync(other, 0o755);
  const { env } = environment();
  const both = { ...env, PATH: `${env["PATH"] ?? ""}:${dirname(other)}` };
  context = { ...context, setup: { ...environment(), env: both } };
  const { message } = await run("doctor");
  expect(message).toContain(`Also installed as ${other}`);
  expect(message).toContain("2.1.358");
  // Unless the person says that this is the one.
  const chosen = { ...both, MATKA_CLAUDE_PATH: other };
  context = { ...context, setup: { ...environment(), env: chosen } };
  expect((await run("setup")).message).toContain("Claude Code 1.0.0: skipped");
});

test("the installed commands run as written, even from an awkward path", async () => {
  await run("setup");
  const session = "00000000-0000-4000-8000-00000000000a";
  const options = (event: string, body: Record<string, unknown>) => ({
    env: { HOME: home, PATH: "/usr/bin:/bin" },
    input: JSON.stringify(payload("codex", event, session, body)),
    encoding: "utf8" as const,
  });
  const command = read(codexHooks).hooks["UserPromptSubmit"]?.[0]?.hooks[0];
  const viaShell = spawnSync("/bin/sh", ["-c", command?.command ?? "false"], {
    ...options("UserPromptSubmit", { prompt: "$matka status" }),
  });
  expect(viaShell.status).toBe(0);
  expect(viaShell.stdout).toContain("daemon is not running");
  const stop = read(settings).hooks["Stop"]?.[0]?.hooks[0];
  const directly = spawnSync(stop?.command ?? "false", stop?.args ?? [], {
    ...options("Stop", {}),
  });
  expect(directly).toMatchObject({ status: 0, stdout: "", stderr: "" });
});

test("the built CLI refuses nothing it should do and prints plain text", async () => {
  const env = { PATH: `${join(home, "bin")}:/usr/bin:/bin` };
  const preview = await matka(home, ["setup", "--dry-run"], "", env).done;
  expect(preview).toMatchObject({ code: 0, stderr: "" });
  expect(preview.stdout).toContain("Claude Code 2.1.358");
  expect(existsSync(settings)).toBe(false);
  const source = { ...environment(), entry: join(home, "src/main.ts") };
  const result = await execute(["setup"], { ...context, setup: source });
  expect(result.message).toContain("needs an installed Matka");
  // What npm installs is a link with the name of the command.
  const installed = join(home, "bin/matka-cli");
  symlinkSync(join(import.meta.dirname, "../dist/main.js"), installed);
  const linked = spawnSync(
    process.execPath,
    [installed, "setup", "--dry-run"],
    {
      ...{ cwd: home, encoding: "utf8", env: { HOME: home, ...env } },
    },
  );
  expect(linked).toMatchObject({ status: 0, stderr: "" });
  expect(linked.stdout).toContain("Claude Code 2.1.358");
});
