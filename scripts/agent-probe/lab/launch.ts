import { execFileSync, spawn } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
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
    "sign-in": { type: "string", multiple: true, default: [] },
  },
});
const [agent, ...names] = positionals;
/** With experiments of their own. The others share those of guest.ts. */
const hosts = ["claude", "codex"];
const guests: Record<string, string> = {
  ...{ copilot: "copilot", gemini: "gemini", grok: "grok" },
  ...{ cursor: "cursor-agent", agy: "agy" },
};
const isMixed = agent === "mixed";
const program =
  hosts.includes(agent ?? "") || isMixed ? agent : guests[agent ?? ""];
if (!agent || !program)
  throw new Error(
    "Usage: node lab/launch.ts claude|codex|copilot|gemini|cursor|grok|agy|mixed [--sign-in cursor|grok|agy=FILE] [--direct] [--record] [--out DIR] [experiment...]",
  );
/**
 * Cursor and Grok have no way to talk to a scripted model. With the person's
 * own sign-in, which stays read-only, they reach the network and use a little
 * of that account. So does Antigravity, whose sign-in is in the keyring. For
 * it, FILE is ~/.gemini/antigravity-cli/cache/onboarding.json, and LAB_BUS the
 * socket of a proxy that lets org.freedesktop.secrets through and nothing else.
 */
const signIn = Object.fromEntries(
  values["sign-in"].map((one) => {
    const [name = "", file = ""] = one.split("=");
    return [name, resolve(file)];
  }),
);
const isSignedIn = Object.keys(signIn).length > 0;
if (["cursor", "grok", "agy"].includes(agent) && !signIn[agent])
  throw new Error(`This needs --sign-in ${agent}=FILE.`);

const out = resolve(values.out);
mkdirSync(out, { recursive: true, mode: 0o700 });
const script = join(
  import.meta.dirname,
  `${hosts.includes(agent) || isMixed ? agent : "guest"}.ts`,
);
const node = dirname(dirname(realpathSync(process.execPath)));
const binary = findAgent(isMixed ? "claude" : program);
const binaries = isMixed
  ? Object.fromEntries(
      [...hosts, ...Object.keys(signIn).map((name) => guests[name] ?? "")].map(
        (name) => [name, findAgent(name)],
      ),
    )
  : { [program]: binary };
const shards = values.direct || isMixed ? 1 : Number(values.shards);

type Report = {
  results: Record<string, unknown>;
  payloads: object;
  version?: string;
};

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

/** Copilot runs the newest version that it has downloaded here. */
const updates = join(homedir(), ".cache/copilot/pkg");
type Command = [string, string[], NodeJS.ProcessEnv];

function direct(root: string): Command {
  mkdirSync(join(root, "work"));
  mkdirSync(join(root, "bin"));
  symlinkSync(binary, join(root, "bin", program ?? ""));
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
    // What npm installed is beside Node, which is there anyway.
    agents: Object.fromEntries(
      Object.entries(binaries).filter(([, file]) => !file.startsWith(node)),
    ),
    ...(isSignedIn ? { signIn } : {}),
    ...{ bridge: process.env["LAB_BRIDGE"], script, args: names },
    out: join(root, "out"),
    ...(existsSync(updates) ? { updates } : {}),
    env: {
      ...{
        LAB_AGENT: agent ?? "",
        ...(isSignedIn && !isMixed ? { LAB_REAL: "1" } : {}),
      },
      // Minutes, agents at a time, seed, part resumed. Only for slowMany.
      LAB_MANY: process.env["LAB_MANY"] ?? "",
      LAB_SIGN_IN: Object.keys(signIn).join(),
      LAB_SHARD: `${String(index)}/${String(shards)}`,
    },
  });
  return ["bwrap", args, process.env];
}

const reports = await Promise.all(
  Array.from({ length: shards }, (_, index) => runShard(index)),
);
const merge = (part: "results" | "payloads") =>
  Object.fromEntries(
    reports
      .flatMap((report) => Object.entries(report[part]))
      .sort(([a], [b]) => (a < b ? -1 : 1)),
  );
const report = {
  agent,
  version:
    reports[0]?.version ??
    execFileSync(binary, ["--version"], { encoding: "utf8" }).trim(),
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
  if (!kind && !isMixed) write(fixtures, "events", events);
}
for (const [name, result] of failed) console.log(name, result);
process.exitCode = failed.length ? 1 : 0;
