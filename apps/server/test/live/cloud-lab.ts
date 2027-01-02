import { spawn } from "node:child_process";
import { EventEmitter, once } from "node:events";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { deepStrictEqual, ok } from "node:assert/strict";
import { eq, schema } from "@matka/db/testing";
import { ingestRequestSchema, paths, type AgentKind } from "@matka/protocol";
import { WebSocket } from "ws";
import { buildHarness, disposableDatabase } from "../helpers/harness.ts";

/**
 * Real agent binaries → real hooks → daemon → SQLite → WebSocket → PostgreSQL.
 *
 *   node --env-file=.env apps/server/test/live/cloud-lab.ts claude|codex|copilot|gemini|grok|cursor|agy [--sign-in FILE] [--record]
 *
 * The agents run without network in the namespace of scripts/agent-probe. A
 * Unix socket in a shared directory is their only way to this server. Two
 * things are simulated: the model's answers and the Clerk identity that
 * approves the pairing.
 */
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    record: { type: "boolean", default: false },
    "sign-in": { type: "string" },
  },
});
const [agent] = positionals;
const signIn = values["sign-in"];
const kinds: Record<string, AgentKind> = {
  ...{ claude: "claude_code", codex: "codex" },
  ...{ copilot: "copilot", gemini: "gemini" },
  // With --sign-in FILE and real models. The lab gives them few prompts.
  ...{ grok: "grok", cursor: "cursor", agy: "antigravity" },
};
const kind = kinds[agent ?? ""];
if (!agent || !kind)
  throw new Error(
    "Usage: cloud-lab.ts claude|codex|copilot|gemini|grok|cursor|agy [--sign-in FILE] [--record]",
  );
const probe = resolve(import.meta.dirname, "../../../../scripts/agent-probe");
/** The hooks that Matka installs. The lab itself listens to more. */
const { adapters } = await import("../../../../packages/adapters/src/index.ts");
const adapter = adapters[kind];
/** Gemini's own names for hooks that Matka stores under one name. */
const stored: Record<string, string> = {
  ...{ BeforeAgent: "UserPromptSubmit", AfterAgent: "Stop" },
  ...{ BeforeTool: "PreToolUse", AfterTool: "PostToolUse" },
  ...{ sessionStart: "SessionStart", sessionEnd: "SessionEnd" },
  ...{ beforeSubmitPrompt: "UserPromptSubmit", stop: "Stop" },
  ...{ preToolUse: "PreToolUse", postToolUse: "PostToolUse" },
  ...{ postToolUseFailure: "PostToolUseFailure" },
  PreInvocation: "UserPromptSubmit",
};
const installed = new Set<string>([
  ...adapter.hooks.map(({ event }) => event),
  // The lab's own mark for the end of a session that has no hook for it.
  "matka",
  // What Matka found out where no hook says it.
  ...["asked", "answered"],
]);

type Observed = {
  idA: string;
  idB: string;
  sharedAt: number;
  /** When it was tracked again, each time after it had been resumed. */
  chosenAt: number[];
  project: string;
  /** Lines of `matka-cli events`: sequence, time, meaning. */
  journal: string[];
  hooks: { label: string; at: number; session: string }[];
};
type Report = {
  version: string;
  results: Record<string, Record<string, unknown>>;
};

const bridge = mkdtempSync(join(tmpdir(), "matka-lab-"));
const { database, cleanup } = await disposableDatabase();
const requests: { path: string; body: string }[] = [];
const frames: string[] = [];
const api = buildHarness(database, { pollIntervalSeconds: 1 });
const { fetch } = api.app;
api.app.fetch = async (request, ...rest) => {
  const body = await request.clone().text();
  requests.push({ path: new URL(request.url).pathname, body });
  return fetch(request, ...rest);
};
// Everything that arrives over the machine's connection, as it was sent.
WebSocket.prototype.emit = function (event: string | symbol, ...args) {
  if (event === "message") frames.push(String(args[0]));
  return EventEmitter.prototype.emit.call(this, event, ...(args as unknown[]));
};
const server = await api.listen({}, join(bridge, "server.sock"));

try {
  const lab = spawn(
    process.execPath,
    [
      ...[join(probe, "lab/launch.ts"), agent, "slowCloudSharesOnlyA"],
      ...["--shards", "1", "--out", join(bridge, "out")],
      ...(signIn ? ["--sign-in", `${agent}=${resolve(signIn)}`] : []),
    ],
    { env: { ...process.env, LAB_BRIDGE: bridge }, stdio: "inherit" },
  );
  const exited = once(lab, "exit");
  const codeFile = join(bridge, "code");
  while (!existsSync(codeFile) && lab.exitCode === null)
    await new Promise((done) => setTimeout(done, 100));
  if (existsSync(codeFile))
    await api
      .human("lab")
      .deviceAuth.approve.mutate(
        await api.review("lab", readFileSync(codeFile, "utf8")),
      );
  const [code] = (await exited) as [number | null];
  ok(code === 0, "The lab failed");
  const read = (path: string) =>
    JSON.parse(readFileSync(join(bridge, path), "utf8")) as unknown;
  const report = read(`out/${agent}-slowCloudSharesOnlyA.json`) as Report;
  const seen = read("observed.json") as Observed;

  const rows = await database.db
    .select()
    .from(schema.events)
    .innerJoin(schema.sessions, eq(schema.events.sessionId, schema.sessions.id))
    .orderBy(schema.events.seq);
  const [start, ...events] = rows.map((row) => row.events);
  const sessions = await database.db.select().from(schema.sessions);
  deepStrictEqual(
    sessions.map(({ agentSessionId, endReason, status }) => [
      ...[agentSessionId, endReason, status],
    ]),
    [[seen.idA, "session_ended", "ended"]],
    "Exactly one run, of session A, although it was resumed twice",
  );
  deepStrictEqual(
    rows.map((row) => row.events.seq),
    rows.map((_, index) => BigInt(index + 1)),
  );
  ok(start?.type === "tracking.started");

  // Hooks that the lab recorded itself, independently of Matka.
  const hooks = seen.hooks.filter(
    ({ at, label, session }) =>
      at >= seen.sharedAt && session === seen.idA && installed.has(label),
  );
  // From each choice until the agent said that the session ended.
  const stretches = [seen.sharedAt, ...seen.chosenAt].map((from) => {
    const later = hooks.filter(({ at }) => at >= from);
    const end = later.findIndex(({ label }) =>
      ["SessionEnd", "matka"].includes(stored[label] ?? label),
    );
    return later
      .slice(0, end + 1)
      .map(({ label }) =>
        ["asked", "answered"].includes(label)
          ? "matka"
          : (stored[label] ?? label),
      );
  });
  const [beforeResume = []] = stretches;
  const sources = events.map(({ payload }) => payload.data["source"]);
  // Nothing of the time between, and a mark where that is.
  deepStrictEqual(
    sources,
    stretches.flatMap((labels, index) =>
      index ? ["matka", ...labels] : labels,
    ),
  );
  if (["cursor", "agy"].includes(agent))
    deepStrictEqual(
      events
        .map(({ type }) => type)
        .filter((type) => type.startsWith("permission.")),
      ["permission.requested", "permission.answered"],
      "It asked once, and was allowed once",
    );
  const marks = events.filter(({ type }) => type === "tracking.resumed");
  deepStrictEqual(
    marks.map(({ payload }) => payload.data["after"]),
    ["session_ended", "session_ended"],
  );
  // The local journal began earlier, so its end must be the same.
  deepStrictEqual(
    seen.journal.slice(-beforeResume.length).map((line) => line.split("  ")[1]),
    events
      .slice(0, beforeResume.length)
      .map(({ occurredAt }) => occurredAt.toISOString()),
  );
  const sent = frames
    .map((text) => JSON.parse(text) as { type: string; body: string })
    .filter(({ type }) => type === "batch");
  const sentIds = new Set(
    sent.flatMap(({ body }) =>
      ingestRequestSchema.parse(JSON.parse(body)).events.map(({ id }) => id),
    ),
  );
  // Over HTTP there was nothing but the pairing.
  const pairing: string[] = [paths.start, paths.poll, paths.me];
  deepStrictEqual(
    requests.filter(
      // The person who approves the pairing is in this process.
      ({ path }) => !pairing.includes(path) && !path.startsWith("/trpc/"),
    ),
    [],
  );
  deepStrictEqual(sentIds, new Set(rows.map((row) => row.events.id)));

  // B did the same work at the same time.
  const hooksOfB = seen.hooks.filter(({ session }) => session === seen.idB);
  ok(hooksOfB.length >= beforeResume.length);
  const wire = [...requests.map(({ body }) => body), ...frames].join("\n");
  for (const secret of [
    ...[seen.idB, seen.project, "LAB:", "PRIVATE-CONTENT", "notes.txt"],
    ...["made.txt", "sample.test", "synthetic"],
  ])
    ok(!wire.includes(secret), "Sent: " + secret);

  const delays = rows
    .map(({ events: { occurredAt, receivedAt } }) => +receivedAt - +occurredAt)
    .sort((a, b) => a - b);
  console.log(
    `Hook to database: median ${String(delays[delays.length >> 1])} ms`,
  );
  const evidence = {
    agent,
    version: report.version,
    real: `agent binary, hooks, CLI, daemon, SQLite, WebSocket, PostgreSQL${signIn ? ", model" : ""}`,
    simulated: signIn ? "Clerk identity" : "model answers, Clerk identity",
    ...report.results["slowCloudSharesOnlyA"],
    rowsOfA: rows.map(({ events: { seq, type, payload } }) =>
      [
        ...[seq, type, payload.data["source"], payload.data["status"]],
        ...(payload.data["category"] ? [payload.data["category"]] : []),
      ].join(" "),
    ),
    hooksOfA: beforeResume.length,
    hooksOfB: hooksOfB.length,
    rowsOfB: sessions.filter((row) => row.agentSessionId === seen.idB).length,
    batchesOfEvents: sent.length,
    connections: api.logs.records("device connected").length,
    endReason: sessions[0]?.endReason,
  };
  console.log(JSON.stringify(evidence, null, 2));
  if (values.record) {
    const directory = join(probe, "fixtures", agent);
    mkdirSync(directory, { recursive: true });
    writeFileSync(
      join(directory, "evidence-cloud.json"),
      JSON.stringify(evidence, null, 2) + "\n",
    );
  }
} finally {
  await server.close();
  await cleanup();
  rmSync(bridge, { recursive: true, force: true });
}
