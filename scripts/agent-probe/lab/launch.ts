import { execFileSync, spawn } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { findAgent, namespace } from "./namespace.ts";

/**
 * Runs the lab against the real agent binaries inside disposable namespaces.
 *
 * Inside one, /home is empty except for this repository, Node and the agent
 * binary (all read-only), so no personal settings, credentials or history are
 * readable. There is no network, /etc is private, and everything written
 * disappears at exit except the sanitized report.
 *
 * --record also replaces the committed evidence, and for a complete run the
 * event fixtures.
 *
 * --direct is for experiments about the agents' own sandboxes, which cannot
 * start inside this one. It uses only a temporary home and a clean environment.
 */
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    direct: { type: "boolean", default: false },
    record: { type: "boolean", default: false },
    out: { type: "string", default: join(import.meta.dirname, ".out") },
    shards: { type: "string", default: "6" },
  },
});
const [agent, ...names] = positionals;
if (agent !== "claude" && agent !== "codex")
  throw new Error(
    "Usage: node lab/launch.ts claude|codex [--direct] [--record] [--out DIR] [experiment...]",
  );

const out = resolve(values.out);
mkdirSync(out, { recursive: true, mode: 0o700 });
const script = join(import.meta.dirname, `${agent}.ts`);
const node = dirname(dirname(realpathSync(process.execPath)));
const binary = findAgent(agent);
const shards = values.direct ? 1 : Number(values.shards);

type Report = { results: Record<string, unknown>; payloads: object };

/** Each shard is a separate world, so experiments cannot affect each other. */
async function runShard(index: number): Promise<Report> {
  const root = mkdtempSync(join(out, "run-"));
  mkdirSync(join(root, "out"));
  try {
    const [command, args, env] = values.direct
      ? direct(root)
      : isolated(root, index);
    const child = spawn(command, args, { cwd: root, env, stdio: "inherit" });
    const code = await new Promise((done) => child.on("exit", done));
    if (code !== 0) throw new Error(`Shard ${String(index)} failed`);
    return JSON.parse(
      readFileSync(join(root, "out/report.json"), "utf8"),
    ) as Report;
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

type Command = [string, string[], NodeJS.ProcessEnv];

function direct(root: string): Command {
  mkdirSync(join(root, "work"));
  mkdirSync(join(root, "bin"));
  symlinkSync(binary, join(root, "bin", agent ?? ""));
  const env = {
    HOME: root,
    LAB_ROOT: root,
    LAB_DIRECT: "1",
    LANG: "C.UTF-8",
    PATH: `${join(root, "bin")}:${node}/bin:/usr/bin:/bin`,
  };
  return [process.execPath, [script, ...names], env];
}

function isolated(root: string, index: number): Command {
  const args = namespace({
    ...{ agents: { [agent ?? ""]: binary }, out: join(root, "out") },
    ...{ bridge: process.env["LAB_BRIDGE"], script, args: names },
    env: { LAB_SHARD: `${String(index)}/${String(shards)}` },
  });
  return ["bwrap", args, process.env];
}

const reports = await Promise.all(
  Array.from({ length: shards }, (_, index) => runShard(index)),
);
const merge = (part: keyof Report) =>
  Object.fromEntries(
    reports
      .flatMap((report) => Object.entries(report[part]))
      .sort(([a], [b]) => (a < b ? -1 : 1)),
  );
const report = {
  agent,
  version: execFileSync(binary, ["--version"], { encoding: "utf8" }).trim(),
  platform: `${process.platform}-${process.arch}`,
  environment: values.direct ? "direct" : "isolated",
  results: merge("results"),
};
const write = (directory: string, name: string, value: unknown) => {
  mkdirSync(directory, { recursive: true });
  writeFileSync(
    join(directory, `${name}.json`),
    JSON.stringify(value, null, 2) + "\n",
  );
};
const file = [agent, ...(values.direct ? ["direct"] : []), ...names].join("-");
const events = { version: report.version, events: merge("payloads") };
write(out, file, report);
write(out, `${file}-events`, events);
const failed = Object.entries(report.results).filter(
  ([, result]) => result && typeof result === "object" && "failed" in result,
);
console.log(
  `${String(Object.keys(report.results).length)} experiments, ${String(failed.length)} failed. ${join(out, file)}.json`,
);
if (values.record && !failed.length) {
  const fixtures = resolve(import.meta.dirname, "../fixtures", agent);
  const kind = values.direct ? "-direct" : names.length ? "-slow" : "";
  write(fixtures, `evidence${kind}`, report);
  if (!kind) write(fixtures, "events", events);
}
for (const [name, result] of failed) console.log(name, result);
process.exitCode = failed.length ? 1 : 0;
