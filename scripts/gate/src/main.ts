import { spawn } from "node:child_process";
import { createHash, randomBytes, randomInt } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import {
  agentFamilies,
  extensionFamilies,
  families as core,
  mcpFamilies,
} from "./families/index.ts";
import { fingerprint } from "./fingerprint.ts";
import { startPostgres } from "./postgres.ts";
import { startRedis } from "./redis.ts";

/**
 * The campaign: many small batches, each with its own seed, process, database
 * and temporary directory. Every scenario counts once, however often it runs.
 */
const { values } = parseArgs({
  options: {
    seed: { type: "string", default: String(randomInt(2 ** 31)) },
    "batch-size": { type: "string", default: "250" },
    "max-scenarios": { type: "string", default: "12000" },
    "max-attempts": { type: "string", default: "1000000" },
    parallel: { type: "string", default: "4" },
    family: { type: "string", multiple: true },
    /** One of `gates` below. Each counts for itself. */
    gate: { type: "string", default: "core" },
    out: { type: "string" },
    resume: { type: "boolean", default: false },
  },
});
const number = (name: string, text: string, least: number, most: number) => {
  const value = Number(text);
  if (!Number.isInteger(value) || value < least || value > most)
    throw new Error(
      `--${name} must be from ${String(least)} to ${String(most)}`,
    );
  return value;
};
const gates: Record<
  string,
  { families: typeof core; report: string } | undefined
> = {
  core: { families: core, report: "campaign" },
  mcp: { families: mcpFamilies, report: "mcp-campaign" },
  extension: { families: extensionFamilies, report: "extension-campaign" },
  agents: { families: agentFamilies, report: "agents-campaign" },
};
const gate = gates[values.gate];
if (!gate)
  throw new Error("--gate must be one of " + Object.keys(gates).join(", "));
const { families } = gate;
const batchSize = number("batch-size", values["batch-size"], 1, 500);
const target = number("max-scenarios", values["max-scenarios"], 1, 1_000_000);
const maxAttempts = number(
  "max-attempts",
  values["max-attempts"],
  1,
  1_000_000,
);
const parallel = number("parallel", values.parallel, 1, 6);
const root = resolve(import.meta.dirname, "../../..");
const out = resolve(
  values.out ?? join(root, `docs/testing/results/${gate.report}.json`),
);
const chosen = families.filter(
  ({ id }) => !values.family || values.family.includes(id),
);
if (!chosen.length) throw new Error("There is no such family.");

type Batch = {
  n: number;
  family: string;
  seed: number;
  count: number;
  /** Scenarios that no earlier batch had. */
  added: number;
  attempts: number;
  ms: number;
  slowestMs: number;
  memoryMb: number;
  /** Of the sorted IDs, so a repetition can be compared. */
  digest: string;
  result: "passed" | "failed";
};
type Report = {
  build: string;
  seed: number;
  batchSize: number;
  startedAt: string;
  finishedAt?: string;
  passed: boolean;
  distinct: number;
  attempts: number;
  families: Record<
    string,
    {
      title: string;
      environment: string;
      minimum: number;
      distinct: number;
      kinds: Record<string, number>;
    }
  >;
  batches: Batch[];
  failures: object[];
  cleanup?: object;
};
type Result = {
  attempts: number;
  slowestMs: number;
  memoryMb: number;
  ms: number;
  failures: object[];
  passed: Record<string, string>;
};

const build = fingerprint(root);
const idsFile = out.replace(/\.json$/u, ".ids.json");
const seen = new Map<string, Set<string>>();
let report: Report = {
  ...{ build, seed: number("seed", values.seed, 0, 2 ** 31 - 1), batchSize },
  ...{ startedAt: new Date().toISOString(), passed: false },
  ...{ distinct: 0, attempts: 0, families: {}, batches: [], failures: [] },
};
if (values.resume && existsSync(out)) {
  const earlier = JSON.parse(readFileSync(out, "utf8")) as Report;
  // Results of other code say nothing about this code.
  if (earlier.build !== build)
    throw new Error("The code changed since. Start again without --resume.");
  report = earlier;
  const ids = JSON.parse(readFileSync(idsFile, "utf8")) as Record<
    string,
    string[]
  >;
  for (const [family, list] of Object.entries(ids))
    seen.set(family, new Set(list));
}
for (const { id, title, environment, minimum } of chosen) {
  report.families[id] ??= {
    ...{ title, environment, minimum, distinct: 0, kinds: {} },
  };
  if (!seen.has(id)) seen.set(id, new Set());
}
const save = () => {
  mkdirSync(dirname(out), { recursive: true });
  for (const [file, content] of [
    [idsFile, Object.fromEntries([...seen].map(([id, ids]) => [id, [...ids]]))],
    [out, report],
  ] as const) {
    writeFileSync(
      file + ".new",
      JSON.stringify(content, null, file === out ? 2 : 0) + "\n",
    );
    renameSync(file + ".new", file);
  }
};

/** Minimums shared out so that together they reach the target. */
const total = families.reduce((sum, { minimum }) => sum + minimum, 0);
const goal = new Map(
  chosen.map(({ id, minimum }) => [id, Math.ceil((minimum * target) / total)]),
);
const run = randomBytes(3).toString("hex");
const scratch = mkdtempSync(join(tmpdir(), "matka-gate-run-"));
/**
 * One delivery batch holds a server and several daemons in one process, which
 * would wait for each other's disk writes and exceed limits that are meant for
 * separate processes. The storage family is the one that tests the disk.
 */
const inMemory = existsSync("/dev/shm")
  ? mkdtempSync("/dev/shm/matka-gate-run-")
  : scratch;
const postgres = chosen.some(({ database }) => database)
  ? await startPostgres(run)
  : undefined;
const redis = chosen.some(({ redis }) => redis)
  ? await startRedis(run).catch((error: unknown) => {
      postgres?.remove();
      throw error;
    })
  : undefined;
const children = new Set<ReturnType<typeof spawn>>();
let stopping = false;
// Either way everything of this run is removed before it ends.
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.on(signal, () => {
    stopping = true;
    for (const child of children) child.kill("SIGKILL");
  });

/** A seed for each batch that follows from the first one alone. */
const seedOf = (family: string, n: number) =>
  createHash("sha256")
    .update(`${String(report.seed)}/${family}/${String(n)}`)
    .digest()
    .readUInt32BE() >>> 1;
const running = new Map<string, number>();
const next = () => {
  const open = chosen
    .map((family) => {
      const missing =
        (goal.get(family.id) ?? 0) -
        (seen.get(family.id)?.size ?? 0) -
        (running.get(family.id) ?? 0);
      return { family, missing };
    })
    .filter(({ missing }) => missing > 0);
  // Slow families first, so the end is not one long wait for them.
  return open.sort(
    (a, b) => weight(b.family.id) * b.missing - weight(a.family.id) * a.missing,
  )[0];
};
const weight = (id: string) =>
  ({
    ...{ delivery: 8, web: 8, api: 2 },
    ...{ prompts: 8, queue: 4, lifetime: 5 },
    ...{ "mcp-delivery": 8, "mcp-browser": 8, "mcp-ownership": 3 },
  })[id] ?? 1;

async function batch(family: string, count: number) {
  const n =
    report.batches.filter((one) => one.family === family).length +
    (issued.get(family) ?? 0);
  issued.set(family, (issued.get(family) ?? 0) + 1);
  const seed = seedOf(family, n);
  const file = join(scratch, `${family}-${String(n)}.json`);
  const temporary = mkdtempSync(
    join(family.endsWith("delivery") ? inMemory : scratch, "t-"),
  );
  const child = spawn(
    process.execPath,
    ["src/batch.ts", family, String(seed), String(count), file],
    {
      cwd: resolve(import.meta.dirname, ".."),
      env: {
        PATH: process.env["PATH"],
        HOME: process.env["HOME"],
        TMPDIR: temporary,
        NODE_NO_WARNINGS: "1",
        ...(postgres ? { MATKA_TEST_DATABASE_URL: postgres.url } : {}),
        ...(redis ? { MATKA_TEST_REDIS_URL: redis.url } : {}),
      },
      stdio: ["ignore", "ignore", "pipe"],
    },
  );
  children.add(child);
  let errors = "";
  child.stderr.on(
    "data",
    (chunk) => (errors = (errors + String(chunk)).slice(-4_000)),
  );
  await new Promise((done) => child.on("close", done));
  children.delete(child);
  rmSync(temporary, { recursive: true, force: true });
  issued.set(family, (issued.get(family) ?? 1) - 1);
  const result: Result = existsSync(file)
    ? (JSON.parse(readFileSync(file, "utf8")) as Result)
    : {
        attempts: 0,
        slowestMs: 0,
        memoryMb: 0,
        ms: 0,
        passed: {},
        failures: [{ seed, error: "The batch crashed: " + errors }],
      };
  const known = seen.get(family);
  const about = report.families[family];
  let added = 0;
  for (const [id, kind] of Object.entries(result.passed)) {
    // Nothing of a failed batch counts. It runs again after the repair.
    if (!known || !about || known.has(id) || result.failures.length) continue;
    known.add(id);
    added++;
    about.kinds[kind] = (about.kinds[kind] ?? 0) + 1;
  }
  if (about) about.distinct = known?.size ?? 0;
  report.distinct += added;
  report.attempts += result.attempts;
  report.batches.push({
    ...{ n, family, seed, count, added, attempts: result.attempts },
    ...{
      ms: result.ms,
      slowestMs: result.slowestMs,
      memoryMb: result.memoryMb,
    },
    digest: createHash("sha256")
      .update(Object.keys(result.passed).sort().join())
      .digest("hex")
      .slice(0, 16),
    result: result.failures.length ? "failed" : "passed",
  });
  report.failures.push(
    ...result.failures.map((failure) => ({ family, count, ...failure })),
  );
  save();
  console.log(
    `${result.failures.length ? "✗" : "✓"} ${family} #${String(n)} seed ${String(seed)}: ${String(added)} new, ${String(Math.round(result.ms / 1_000))} s. Total ${String(report.distinct)}`,
  );
  if (result.failures.length) {
    console.log(JSON.stringify(result.failures, null, 2));
    // A failure is looked into before anything else is counted.
    stopping = true;
  }
}
const issued = new Map<string, number>();

const lane = async () => {
  while (!stopping && report.attempts < maxAttempts) {
    const job = next();
    if (!job) return;
    const { family, missing } = job;
    // A few more than needed, because some may repeat earlier ones.
    const count = Math.min(batchSize, Math.max(missing, 25));
    running.set(family.id, (running.get(family.id) ?? 0) + count);
    await batch(family.id, count);
    running.set(family.id, (running.get(family.id) ?? 0) - count);
  }
};
try {
  await Promise.all(Array.from({ length: parallel }, lane));
} finally {
  const container = postgres?.remove();
  const queue = redis?.remove();
  for (const directory of [scratch, inMemory])
    rmSync(directory, { recursive: true, force: true });
  report.cleanup = {
    ...(container ? { container } : {}),
    ...(queue ? { redis: queue } : {}),
    temporaryFilesLeft: existsSync(scratch) || existsSync(inMemory),
  };
  report.finishedAt = new Date().toISOString();
  report.passed =
    report.failures.length === 0 &&
    chosen.every(({ id }) => (seen.get(id)?.size ?? 0) >= (goal.get(id) ?? 0));
  save();
}
if (fingerprint(root) !== build) {
  console.log("The code changed while the campaign ran.");
  report.passed = false;
  save();
}
console.log(
  `${report.passed ? "Passed" : "NOT passed"}: ${String(report.distinct)} distinct scenarios, ${String(report.attempts)} attempts, ${String(report.failures.length)} failures. ${out}`,
);
process.exitCode = report.passed ? 0 : 1;
