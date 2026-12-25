import { spawn } from "node:child_process";
import { once } from "node:events";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { startPostgres } from "./postgres.ts";

/**
 * Checks the campaign itself: each family must notice a deliberate defect.
 * Only built files and copies of them change, and each is restored at once.
 * Nothing else may use the build meanwhile. Run it after `pnpm build`.
 */
const root = resolve(import.meta.dirname, "../../..");
type Defect = {
  family: string;
  what: string;
  file: string;
  from: string;
  to: string;
};
const book = "packages/core/dist/tracking/interventions.js";
const service = "packages/services/dist/intervention.service.js";
const ingestion = "packages/services/dist/ingestion.service.js";
const models = "packages/db/dist/models/";
const defects: readonly Defect[] = [
  {
    ...{ family: "api", what: "what started a session is lost" },
    ...{ file: ingestion, from: "startSource: source", to: "" },
  },
  {
    ...{ family: "protocol", what: "a bearer token stays visible" },
    file: "packages/adapters/dist/redact.js",
    ...{ from: "bearer|basic|token", to: "basic" },
  },
  {
    ...{ family: "protocol", what: "a cut command can be approved" },
    file: "packages/adapters/dist/intervention.js",
    ...{
      from: 'complete ? ["approve", "deny"] : ["deny"]',
      to: '["approve", "deny"]',
    },
  },
  {
    ...{
      family: "state",
      what: "an answer crosses into another run",
      file: book,
    },
    ...{ from: "entry.runId !== runId", to: "false" },
  },
  {
    ...{ family: "state", what: "a second answer is delivered", file: book },
    ...{
      from: 'entry.state === "delivering")\n            return "duplicate"',
      to: 'false)\n            return "duplicate"',
    },
  },
  {
    ...{
      family: "api",
      what: "anyone can read a question",
      file: models + "intervention.model.js",
    },
    ...{
      from: "const [row] = await selectDetails(db).where(and(eq(devices.userId, userId), ",
      to: "const [row] = await selectDetails(db).where(and(",
    },
  },
  {
    ...{
      family: "api",
      what: "a changed event is taken for a repeated one",
      file: ingestion,
    },
    ...{
      from: "!repeated.every((row, index) => isSame(known[index], row))",
      to: "false",
    },
  },
  {
    ...{ family: "api", what: "a gap is accepted", file: ingestion },
    ...{ from: "first.seq !== last + 1n", to: "false" },
  },
  {
    ...{
      family: "delivery",
      what: "the daemon ignores that consent ended",
      file: "apps/cli/dist/remote/answers.js",
    },
    ...{
      from: "for (const { id } of this.book.of(tracked))\n            this.settle(id, reason);",
      to: "",
    },
  },
  {
    ...{
      family: "delivery",
      what: "a known fate is delivered again",
      file: service,
    },
    ...{
      from: "input.handedOffAt || (await models.hasFate(tx, id))",
      to: "false",
    },
  },
  {
    ...{
      family: "delivery",
      what: "another machine's question is answered as waiting",
      file: service,
    },
    ...{ from: 'return closed("unknown");', to: "return {};" },
  },
  {
    ...{
      family: "web",
      what: "the owner hears nothing of reports",
      file: service,
    },
    ...{ from: "this.signals.users.emit(", to: "void (" },
  },
];

const only = process.argv.slice(2);
const chosen = defects.filter(
  ({ family }) => !only.length || only.includes(family),
);
const stopping = new AbortController();
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.on(signal, () => {
    stopping.abort();
    process.exitCode = 1;
  });
const postgres = await startPostgres("sensitivity");
const scratch = mkdtempSync(join(tmpdir(), "matka-gate-run-"));
const results: object[] = [];
try {
  for (const { family, what, file, from, to } of chosen) {
    const path = join(root, file);
    const original = readFileSync(path, "utf8");
    if (!original.includes(from)) throw new Error("Not found: " + what);
    const temporary = join(scratch, "t");
    mkdirSync(temporary);
    const result = join(scratch, "result.json");
    writeFileSync(
      path,
      original.replaceAll(from, () => to),
    );
    let status: number | null;
    try {
      const child = spawn(
        process.execPath,
        ["src/batch.ts", family, "7", "250", result],
        {
          cwd: resolve(import.meta.dirname, ".."),
          env: {
            ...{ PATH: process.env["PATH"], HOME: process.env["HOME"] },
            ...{ TMPDIR: temporary, NODE_NO_WARNINGS: "1" },
            MATKA_TEST_DATABASE_URL: postgres.url,
            // The first failure is enough here.
            GATE_NO_SHRINK: "1",
          },
          ...{ stdio: "ignore", timeout: 240_000, killSignal: "SIGKILL" },
          signal: stopping.signal,
        },
      );
      child.on("error", () => undefined);
      [status] = (await once(child, "close")) as [number | null];
    } finally {
      writeFileSync(path, original);
    }
    if (stopping.signal.aborted) break;
    rmSync(temporary, { recursive: true, force: true });
    let noticed = "";
    if (status === 1)
      noticed =
        (
          JSON.parse(readFileSync(result, "utf8")) as {
            failures: { error: string }[];
          }
        ).failures[0]?.error.slice(0, 160) ?? "";
    rmSync(result, { force: true });
    results.push({ family, defect: what, noticed: noticed || false });
    console.log(
      noticed ? "✓" : "✗",
      family,
      what,
      "→",
      noticed || String(status),
    );
    if (!noticed) process.exitCode = 1;
  }
} finally {
  rmSync(scratch, { recursive: true, force: true });
  postgres.remove();
}
if (!only.length && !stopping.signal.aborted)
  writeFileSync(
    join(root, "docs/testing/results/sensitivity.json"),
    JSON.stringify(results, null, 2) + "\n",
  );
