// Packs the CLI with its workspace packages inside, installs that file into an
// empty folder without the network, and uses it like a new user would. With
// --online it uses npm and also downloads tmux. With --out FOLDER it keeps the
// tested file there, ready for `npm publish`. It publishes nothing itself.
// Build the CLI first.
import { execFileSync, spawnSync } from "node:child_process";
import {
  lstatSync,
  copyFileSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import assert from "node:assert/strict";

const root = join(import.meta.dirname, "..");
const read = (path) => JSON.parse(readFileSync(path, "utf8"));
const work = mkdtempSync(join(tmpdir(), "matka-package-"));
const internal = ["protocol", "core", "adapters"];
const outAt = process.argv.indexOf("--out");
const out = outAt < 0 ? undefined : process.argv[outAt + 1];
if (outAt >= 0 && !out) throw new Error("Name a folder after --out");

/**
 * Only what runs. `workspace:` versions mean nothing outside this repository.
 * Packages inside name no dependencies: npm would create an empty folder for
 * each one. They find those of the CLI, which has to have them all.
 */
function stage(source, target, version, extra = {}) {
  const { name, type, bin, exports, dependencies } = read(
    join(source, "package.json"),
  );
  mkdirSync(target, { recursive: true });
  cpSync(join(source, "dist"), join(target, "dist"), { recursive: true });
  const fixed = Object.fromEntries(
    Object.entries(dependencies ?? {}).map(([key, value]) => [
      key,
      value.startsWith("workspace:") ? version : value,
    ]),
  );
  writeFileSync(
    join(target, "package.json"),
    JSON.stringify(
      { name, version, type, bin, exports, dependencies: fixed, ...extra },
      null,
      2,
    ),
  );
}

function pack() {
  const { version } = read(join(root, "apps/cli/package.json"));
  const target = join(work, "stage");
  stage(join(root, "apps/cli"), target, version, {
    engines: { node: read(join(root, "package.json")).engines?.node },
    // The name that people install.
    name: "matka-cli",
    description:
      "Follow your coding agents, and answer their questions from the browser or your phone. Works with Claude Code, Codex, Cursor CLI and more.",
    repository: {
      type: "git",
      url: "git+https://github.com/learner-enthusiast/Matka.git",
      directory: "apps/cli",
    },
    license: "MIT",
    homepage: "https://matka.arnabsamanta.in",
    bugs: "https://github.com/learner-enthusiast/Matka/issues",
    keywords: [
      ...["ai", "ai-agents", "coding-agent", "claude-code", "codex"],
      ...[
        "cursor",
        "copilot",
        "gemini-cli",
        "cli",
        "remote",
        "developer-tools",
      ],
    ],
    defaultServer: "https://matka-api.arnabsamanta.in",
    scripts: { postinstall: "node dist/runtime/postinstall.js" },
    bundleDependencies: internal.map((name) => `@matka/${name}`),
  });
  copyFileSync(join(root, "apps/cli/README.md"), join(target, "README.md"));
  copyFileSync(join(root, "LICENSE"), join(target, "LICENSE"));
  const own = read(join(target, "package.json")).dependencies;
  for (const name of internal) {
    const source = join(root, "packages", name);
    for (const needed of Object.keys(
      read(join(source, "package.json")).dependencies ?? {},
    ))
      assert.ok(own[needed], `apps/cli needs ${needed}, as ${name} does`);
    stage(source, join(target, "node_modules/@matka", name), version, {
      dependencies: undefined,
    });
  }
  const [{ filename, size, files }] = JSON.parse(
    execFileSync("npm", ["pack", "--json", "--pack-destination", work], {
      cwd: target,
      encoding: "utf8",
    }),
  );
  const paths = files.map(({ path }) => path);
  assert.ok(paths.includes("dist/main.js"));
  assert.ok(paths.includes("LICENSE"));
  assert.ok(paths.includes("node_modules/@matka/protocol/dist/index.js"));
  assert.ok(!paths.some((path) => /\.env|\.test\.|\.tsbuildinfo/u.test(path)));
  return { version, file: join(work, filename), size, count: paths.length };
}

/** Runs the installed program with a new home and only this PATH. */
function user(name, prefix, path) {
  const home = join(work, `${name}-home`);
  mkdirSync(home);
  // As people start it. pnpm puts a shell script there instead of a link.
  const command = join(prefix, "node_modules/.bin/matka-cli");
  const entry = lstatSync(command).isSymbolicLink()
    ? command
    : join(prefix, "node_modules/matka-cli/dist/main.js");
  return (...args) => {
    const { status, stdout, stderr } = spawnSync(
      process.execPath,
      [entry, ...args],
      { cwd: home, env: { HOME: home, PATH: path }, encoding: "utf8" },
    );
    return { status, text: stdout + stderr };
  };
}
function folder(name) {
  const prefix = join(work, name);
  mkdirSync(prefix);
  writeFileSync(join(prefix, "package.json"), '{"private":true}');
  return prefix;
}
/** Agents will run what setup finds, so it has to accept this command. */
function setupWorks(matka) {
  const { text } = matka("setup", "--dry-run");
  assert.doesNotMatch(text, /needs an installed/u);
}
function backgroundWorks(matka) {
  setupWorks(matka);
  const started = matka("--detach");
  assert.equal(started.status, 0, started.text);
  assert.match(matka("daemon", "status").text, /in the background/u);
  assert.equal(matka("daemon", "stop").status, 0);
}

function offline({ version, file }) {
  const prefix = folder("offline");
  // The packages that this repository already installed.
  const store = execFileSync("corepack", ["pnpm", "store", "path"], {
    cwd: root,
    encoding: "utf8",
  }).trim();
  execFileSync(
    "corepack",
    [
      ...["pnpm", "add", "--offline", "--ignore-scripts"],
      ...["--store-dir", store, file],
    ],
    { cwd: prefix, stdio: ["ignore", "ignore", "inherit"] },
  );
  const bare = user("bare", prefix, "/nowhere");
  assert.ok(bare("--version").text.includes(version));
  assert.equal(bare("help").status, 0);
  setupWorks(bare);
  assert.match(bare("status").text, /not running/u);
  const tmux = (process.env.PATH ?? "")
    .split(":")
    .find((path) => path && readable(path).includes("tmux"));
  if (tmux)
    backgroundWorks(
      user(
        "tmux",
        prefix,
        `${dirname(process.execPath)}:${tmux}:/usr/bin:/bin`,
      ),
    );
  return `background mode ${tmux ? "works with the installed tmux" : "NOT tested, since tmux was not found"}`;
}

/** What `npm install matka-cli` will do, with npm itself and the network. */
function online({ file }) {
  const system = `${dirname(process.execPath)}:/usr/bin:/bin`;
  const install = (name, path, ...options) => {
    const prefix = folder(name);
    const output = execFileSync(
      "npm",
      ["install", "--foreground-scripts", "--no-audit", ...options, file],
      {
        cwd: prefix,
        encoding: "utf8",
        env: { PATH: path, HOME: join(work, "npm-home") },
      },
    );
    const vendored = readable(join(prefix, "node_modules/matka-cli/vendor"));
    return { prefix, output, vendored };
  };
  const present = join(work, "present");
  mkdirSync(present);
  writeFileSync(join(present, "tmux"), "#!/bin/sh\necho tmux 3.4\n", {
    mode: 0o755,
  });
  const kept = install("kept", `${present}:${system}`);
  // The command has the name of the package, and there is no other.
  assert.deepEqual(
    readable(join(kept.prefix, "node_modules/.bin")).filter((name) =>
      name.startsWith("matka"),
    ),
    ["matka-cli"],
  );
  assert.match(kept.output, /already installed/u);
  assert.deepEqual(kept.vendored, []);

  if (["/usr/bin", "/bin"].some((path) => readable(path).includes("tmux")))
    return "an installed tmux is kept. Getting one NOT tested, since this system has it";
  const added = install("added", system);
  assert.deepEqual(added.vendored, ["tmux-3.8a"]);
  backgroundWorks(user("added", added.prefix, system));

  // Some package managers do not run install scripts. The first use does it.
  const blocked = install("blocked", system, "--ignore-scripts");
  assert.deepEqual(blocked.vendored, []);
  backgroundWorks(user("blocked", blocked.prefix, system));
  assert.deepEqual(readable(join(work, "blocked-home/.matka/tools")), [
    "tmux-3.8a",
  ]);
  return "an installed tmux is kept, a missing one is added by npm or on first use";
}

try {
  const packed = pack();
  const result = process.argv.includes("--online")
    ? online(packed)
    : offline(packed);
  if (out) {
    mkdirSync(out, { recursive: true });
    copyFileSync(packed.file, join(out, basename(packed.file)));
  }
  console.log(
    `Packed ${String(packed.count)} files, ${String(Math.round(packed.size / 1024))} KB: ${result}.`,
  );
} finally {
  rmSync(work, { recursive: true, force: true });
}

function readable(path) {
  try {
    return readdirSync(path);
  } catch {
    return [];
  }
}
