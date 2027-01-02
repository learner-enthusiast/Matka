import {
  chmodSync,
  mkdirSync,
  realpathSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { adapters, type Adapter } from "@matka/adapters";
import { expect, test } from "vitest";
import {
  chooseWords,
  findProgram,
  programFor,
  versionOf,
} from "../src/setup/programs.ts";
import { temporaryHome } from "./helpers.ts";

/** Shaped like Cursor's: two names, one of which any software could have. */
const newcomer: Pick<Adapter, "launch" | "name"> = {
  name: "Newcomer",
  launch: {
    ...adapters.claude_code.launch,
    ...{ word: "newcomer", firstWins: false },
    programs: [
      { name: "newcomer-agent" },
      { name: "agent", target: /\/newcomer-agent$/u },
    ],
  },
};

function world() {
  const home = realpathSync(temporaryHome());
  const install = (path: string, version: string) => {
    const file = join(home, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, `#!/bin/sh\necho "It is ${version}-abc"\n`);
    chmodSync(file, 0o755);
    return file;
  };
  const link = (path: string, target: string) => {
    mkdirSync(dirname(join(home, path)), { recursive: true });
    symlinkSync(target, join(home, path));
    return join(home, path);
  };
  const env = (...folders: string[]) => ({
    env: { PATH: [...folders.map((one) => join(home, one)), "bin"].join(":") },
  });
  return { home, install, link, env };
}

test("two names of one file are one installation", async () => {
  const { install, link, env } = world();
  const target = install("opt/newcomer-agent", "2026.12.15");
  const path = link("bin/newcomer-agent", target);
  link("bin/agent", target);
  expect(await findProgram(newcomer, env("bin"))).toEqual({
    ...{ state: "found", program: { path, target }, others: [] },
  });
  expect(await versionOf(path, env("bin"))).toBe("2026.12.15");
});

test("says so when its own name leads to another program", async () => {
  const { install, link, env } = world();
  const target = install("other/agent-host", "2.0.25");
  const path = link("bin/cursor-agent", target);
  link("bin/agent", target);
  expect(await findProgram(adapters.cursor, env("bin"))).toEqual({
    ...{ state: "missing", replacedBy: { path, target } },
  });
  await expect(programFor(adapters.cursor, env("bin"))).rejects.toThrow(
    `${path} opens another program now: ${target}. If Cursor CLI is still installed, set MATKA_CURSOR_PATH to its path.`,
  );
  const kept = install("kept/cursor-agent", "2026.12.29");
  const { env: variables } = env("bin");
  const chosen = { env: { ...variables, MATKA_CURSOR_PATH: kept } };
  expect(await programFor(adapters.cursor, chosen)).toBe(kept);
});

test("other software with the same name is never taken for it", async () => {
  const { install, link, env } = world();
  const other = install("bin/agent", "1.0.0");
  expect(await findProgram(newcomer, env("bin"))).toEqual({ state: "missing" });
  await expect(programFor(newcomer, env("bin"))).rejects.toThrow("not found");
  const target = install("opt/newcomer-agent", "1.0.0");
  const path = link("later/agent", target);
  expect(await programFor(newcomer, env("bin", "later"))).toBe(path);
  // Naming it does not make it the agent either.
  const chosen = { env: { ...env("later").env, MATKA_NEWCOMER_PATH: other } };
  await expect(programFor(newcomer, chosen)).rejects.toThrow("absolute path");
});

test("different versions are left to the person", async () => {
  const { install, env } = world();
  const one = install("one/newcomer-agent", "1.0.0");
  const two = install("two/newcomer-agent", "1.0.0");
  const both = env("one", "two");
  // Two copies of one version do the same.
  expect(await findProgram(newcomer, both)).toMatchObject({
    ...{ state: "found", program: { path: one }, others: [{ path: two }] },
  });
  install("two/newcomer-agent", "1.0.1");
  const found = await findProgram(newcomer, both);
  if (found.state !== "ambiguous") throw new Error(found.state);
  expect(chooseWords(newcomer, found.candidates)).toContain(
    `${one}, ${two}. Set MATKA_NEWCOMER_PATH`,
  );
  await expect(programFor(newcomer, both)).rejects.toThrow("different");
  const chosen = { env: { ...both.env, MATKA_NEWCOMER_PATH: two } };
  expect(await programFor(newcomer, chosen)).toBe(two);
  for (const wrong of ["newcomer-agent", join(dirname(two), "nothing")])
    await expect(
      programFor(newcomer, {
        env: { ...both.env, MATKA_NEWCOMER_PATH: wrong },
      }),
    ).rejects.toThrow("absolute path");
});

test("Claude Code and Codex stay what the shell would start", async () => {
  const { install, env } = world();
  const one = install("one/claude", "2.1.358");
  install("two/claude", "2.0.0");
  expect(await programFor(adapters.claude_code, env("one", "two"))).toBe(one);
});

test("a program that does not answer has no version", async () => {
  const { install, env } = world();
  const file = install("bin/newcomer-agent", "1.0.0");
  writeFileSync(file, "#!/bin/sh\nexit 3\n");
  expect(await versionOf(file, env("bin"))).toBeUndefined();
});
