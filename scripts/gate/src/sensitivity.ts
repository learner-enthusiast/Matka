import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { startPostgres } from "./postgres.ts";
import { startRedis } from "./redis.ts";

/**
 * Checks the campaign itself: each family must pass as it is, and notice a
 * deliberate defect.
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
const connections = "packages/services/dist/mcp-connection.service.js";
const mailbox = models + "message.model.js";
const localDaemon = "apps/cli/dist/local/daemon.js";
const defects: readonly Defect[] = [
  {
    ...{ family: "agent-payloads", what: "an MCP server's name is kept" },
    file: "packages/adapters/dist/adapter.js",
    ...{ from: "/^(?:mcp_|MCP:)|__/u", to: "/^mcp__/u" },
  },
  {
    ...{ family: "agent-payloads", what: "a subagent counts as a session" },
    file: "packages/adapters/dist/antigravity.js",
    ...{
      from: 'payload["rootConversationId"] === payload.session_id',
      to: "true",
    },
  },
  {
    ...{ family: "agent-life", what: "a prompt before its start is lost" },
    ...{ file: localDaemon, from: 'named === "first_prompt"', to: "false" },
  },
  {
    ...{ family: "agent-life", what: "nobody sees that a program is gone" },
    ...{ file: localDaemon, from: "if (isAlive(pid))", to: "if (true)" },
  },
  {
    ...{ family: "agent-setup", what: "a hook has the shape of others" },
    file: "packages/adapters/dist/antigravity.js",
    ...{ from: 'grouped: ["PreToolUse", "PostToolUse"]', to: "grouped: []" },
  },
  {
    ...{ family: "agent-history", what: "the start of an ID is enough" },
    file: "apps/cli/dist/runtime/history.js",
    ...{
      from: 'head.includes(`"sessionId":"${sessionId}"`)',
      to: "head.length > 0",
    },
  },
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
      from: 'entry.state !== "open")\n            return "duplicate"',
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
      from: "where(and(readableRun(reader), eq(pendingInputs.id, id)))",
      to: "where(and(eq(pendingInputs.id, id)))",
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
    ...{
      from: "tell(...questionChange({ userId, deviceId, runId: found.runId, id }, false));",
      to: "",
    },
  },
  {
    ...{ family: "mcp-protocol", what: "text can hide its direction" },
    file: "packages/protocol/dist/v1/mcp.js",
    ...{ from: ".regex(/^[^\\u202A-\\u202E\\u2066-\\u2069]+$/u)", to: "" },
  },
  {
    ...{ family: "mcp-oauth", what: "a token's own scopes are ignored" },
    file: connections,
    ...{ from: ".filter((scope) => scopes.includes(scope))", to: "" },
  },
  {
    ...{ family: "mcp-oauth", what: "a revoked connection goes on" },
    file: models + "mcp-connection.model.js",
    ...{
      from: "eq(mcpConnections.userId, client.userId), activeConnection)",
      to: "eq(mcpConnections.userId, client.userId))",
    },
  },
  {
    ...{ family: "mcp-ownership", what: "later sessions are included" },
    file: models + "reader.js",
    ...{ from: "<= ${mcpAssignments.createdAt}", to: "IS NOT NULL" },
  },
  {
    ...{ family: "mcp-ownership", what: "foreign sessions can be assigned" },
    file: connections,
    ...{ from: "owned.runs.length !== wantedRuns.size", to: "false" },
  },
  {
    ...{ family: "mcp-messages", what: "a key can be used for other text" },
    file: "packages/services/dist/message.service.js",
    ...{ from: "known.bodyDigest !== bodyDigest", to: "false" },
  },
  {
    ...{ family: "mcp-messages", what: "an agent approves what was hidden" },
    file: service,
    ...{ from: "connection && needsPerson(request, decision)", to: "false" },
  },
  {
    ...{ family: "mcp-messages", what: "messages go out newest first" },
    file: mailbox,
    ...{
      from: ".orderBy(asc(sessionMessages.createdAt), asc(sessionMessages.id))\n        .limit(limit)",
      to: ".orderBy(sql`${sessionMessages.createdAt} DESC`)\n        .limit(limit)",
    },
  },
  {
    ...{ family: "mcp-delivery", what: "read messages come again" },
    file: mailbox,
    ...{
      from: '.set({ status: "retrieved", retrievedAt: clock })',
      to: '.set({ status: "queued" })',
    },
  },
  {
    ...{
      family: "mcp-delivery",
      what: "an agent's answer passes as a person's",
    },
    file: service,
    ...{
      from: 'responderType: "supervisor", via: "supervisor"',
      to: 'responderType: "human", via: "web"',
    },
  },
  {
    ...{ family: "mcp-browser", what: "the provider keeps the old scopes" },
    file: connections,
    ...{
      from: "await atProvider(clients.update(oauthApplicationId, { name: `Matka: ${name}`, scopes }),",
      to: "void ([name, oauthApplicationId],",
    },
  },
  {
    ...{ family: "runs", what: "an agent's own agent takes over its run" },
    file: "apps/cli/dist/runtime/runs.js",
    ...{ from: "(run.sessionOpen && !replaces)", to: "false" },
  },
  {
    ...{ family: "output", what: "output is deleted before it is stored" },
    file: "apps/cli/dist/logs/delivery.js",
    ...{
      from: "store.accepted(id, digest)",
      to: "store.persisted(id, digest)",
    },
  },
  {
    ...{ family: "queue", what: "output is stored after a person said no" },
    file: "packages/services/dist/batch.service.js",
    ...{ from: "!terminalOutput || isWithdrawn(run)", to: "false" },
  },
  {
    ...{ family: "upgrade", what: "a ticket works twice" },
    file: "packages/services/dist/utils/live-tickets.js",
    ...{ from: "this.waiting.delete(key);", to: "" },
  },
  {
    ...{ family: "lifetime", what: "deleted output stays after a break" },
    file: "packages/services/dist/terminal.service.js",
    from: "row?.seq === seq && !readEntry(row.content).removed",
    to: "true",
  },
  {
    ...{ family: "prompts", what: "a machine that was away misses a message" },
    file: models + "intervention.model.js",
    from: 'const undelivered = and(eq(pendingInputs.status, "answered")',
    to: 'const undelivered = and(eq(pendingInputs.status, "expired")',
  },
];

const only = process.argv.slice(2);
const chosen = defects.filter(
  ({ family, what }) =>
    !only.length || only.includes(family) || only.includes(what),
);
const stopping = new AbortController();
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.on(signal, () => {
    stopping.abort();
    process.exitCode = 1;
  });
const postgres = await startPostgres("sensitivity");
const redis = await startRedis("sensitivity").catch((error: unknown) => {
  postgres.remove();
  throw error;
});
const scratch = mkdtempSync(join(tmpdir(), "matka-gate-run-"));
const results: object[] = [];
/** The first failure of a batch with the build as it is, if there is one. */
async function attempt(family: string): Promise<string | undefined> {
  const temporary = mkdtempSync(join(scratch, "t-"));
  const result = join(temporary, "result.json");
  const child = spawn(
    process.execPath,
    ["src/batch.ts", family, "7", "250", result],
    {
      cwd: resolve(import.meta.dirname, ".."),
      env: {
        ...{ PATH: process.env["PATH"], HOME: process.env["HOME"] },
        ...{ TMPDIR: temporary, NODE_NO_WARNINGS: "1" },
        MATKA_TEST_DATABASE_URL: postgres.url,
        MATKA_TEST_REDIS_URL: redis.url,
        // The first failure is enough here.
        GATE_NO_SHRINK: "1",
      },
      ...{ stdio: "ignore", timeout: 900_000, killSignal: "SIGKILL" },
      signal: stopping.signal,
    },
  );
  child.on("error", () => undefined);
  const [status] = (await once(child, "close")) as [number | null];
  if (stopping.signal.aborted) return "stopped";
  // Anything else than a failed scenario is a problem of this script.
  if (status !== 0 && status !== 1)
    throw new Error(`${family} ended with ${String(status)}`);
  const { failures } = JSON.parse(readFileSync(result, "utf8")) as {
    failures: { error: string }[];
  };
  rmSync(temporary, { recursive: true, force: true });
  return failures[0]?.error.slice(0, 160);
}
try {
  // A family that fails anyway would seem to notice everything.
  const families = [...new Set(chosen.map(({ family }) => family))];
  // The ones with a browser take minutes, so they do not wait for the others.
  const isSlow = (family: string) => Number(/web|browser/u.test(family));
  const next = families.sort((a, b) => isSlow(b) - isSlow(a)).values();
  const sound = async () => {
    for (const family of next) {
      const problem = await attempt(family);
      if (problem !== undefined)
        throw new Error(`${family} fails without a defect: ${problem}`);
    }
  };
  await Promise.all([sound(), sound(), sound(), sound()]);
  console.log(`${String(families.length)} families pass without a defect`);
  for (const { family, what, file, from, to } of chosen) {
    const path = join(root, file);
    const original = readFileSync(path, "utf8");
    if (!original.includes(from)) throw new Error("Not found: " + what);
    writeFileSync(
      path,
      original.replaceAll(from, () => to),
    );
    let noticed: string | undefined;
    try {
      noticed = await attempt(family);
    } finally {
      writeFileSync(path, original);
    }
    if (stopping.signal.aborted) break;
    results.push({ family, defect: what, noticed: noticed ?? false });
    console.log(noticed ? "✓" : "✗", family, what, "→", noticed ?? "passed");
    if (!noticed) process.exitCode = 1;
  }
} finally {
  rmSync(scratch, { recursive: true, force: true });
  redis.remove();
  postgres.remove();
}
if (!only.length && !stopping.signal.aborted)
  writeFileSync(
    join(root, "docs/testing/results/sensitivity.json"),
    JSON.stringify(results, null, 2) + "\n",
  );
