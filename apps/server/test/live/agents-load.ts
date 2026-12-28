/**
 * The same amount of work by two kinds of agents and by all seven:
 *   MATKA_TEST_DATABASE_URL=… node apps/server/test/live/agents-load.ts [seconds]
 *
 * One machine with one daemon and a real server and database. The agents are
 * played by what they really sent. Hooks, daemon and server are in this one
 * process, so its memory and CPU are those of all three together.
 */
import { randomUUID } from "node:crypto";
import { statSync } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";
import { schema } from "@matka/db/testing";
import { agentKindSchema, type AgentKind } from "@matka/protocol";
import { buildHarness, disposableDatabase } from "../helpers/harness.ts";
import { machine } from "../helpers/machine.ts";

const seconds = Number(process.argv[2] ?? 25);
const SESSIONS = 28;
const EVERY_MS = 500;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const turn = ["UserPromptSubmit", "PreToolUse", "PostToolUse", "Stop"];
const names: Partial<Record<AgentKind, string[]>> = {
  cursor: ["beforeSubmitPrompt", "preToolUse", "postToolUse", "stop"],
  gemini: ["BeforeAgent", "BeforeTool", "AfterTool", "AfterAgent"],
  antigravity: ["PreInvocation", "PreToolUse", "PostToolUse", "Stop"],
};
const at = (all: number[], share: number) =>
  Math.round(all.sort((a, b) => a - b)[Math.floor(all.length * share)] ?? 0);

async function measure(agents: readonly AgentKind[]) {
  const { database, cleanup } = await disposableDatabase();
  const api = buildHarness(database);
  const server = await api.listen();
  const own = await machine(api, server.origin, "load");
  try {
    const sessions = await Promise.all(
      Array.from({ length: SESSIONS }, async (_, index) => {
        const agent = agents[index % agents.length] ?? "codex";
        const id = randomUUID();
        const start = agent === "cursor" ? "sessionStart" : "SessionStart";
        await own.hook(agent, start, id);
        const selector = { agent, id };
        await own.client.request("track", { selector });
        const { destination } = own;
        await own.client.request("share", { selector, destination });
        return { agent, id };
      }),
    );
    const hooks: number[] = [];
    let [sent, memory, spool] = [0, 0, 0];
    const watch = setInterval(() => {
      memory = Math.max(memory, process.memoryUsage().rss);
      spool = Math.max(spool, statSync(join(own.home, "outbox.db")).size);
    }, 250);
    const cpu = process.cpuUsage();
    const until = Date.now() + seconds * 1_000;
    await Promise.all(
      sessions.map(async ({ agent, id }, index) => {
        await pause((index * EVERY_MS) / SESSIONS);
        for (let step = 0; Date.now() < until; step++) {
          const event = (names[agent] ?? turn)[step % 4] ?? "Stop";
          const begun = performance.now();
          const call = `call-${String(step >> 2)}`;
          await own.hook(agent, event, id, {
            ...(event.toLowerCase().includes("tool") && agent !== "antigravity"
              ? { tool_use_id: call, toolUseId: call }
              : {}),
            ...(agent === "antigravity" && event.includes("Tool")
              ? { toolCall: { id: call, name: "run_command", args: {} } }
              : {}),
          });
          hooks.push(performance.now() - begun);
          sent++;
          await pause(EVERY_MS);
        }
      }),
    );
    const { user, system } = process.cpuUsage(cpu);
    const drained = performance.now();
    let rows: (typeof schema.events.$inferSelect)[] = [];
    // The first event of each run is Matka's own.
    while (
      rows.length < sent + SESSIONS &&
      performance.now() - drained < 20_000
    ) {
      await pause(200);
      rows = await database.db.select().from(schema.events);
    }
    clearInterval(watch);
    const delays = rows.map((row) => +row.receivedAt - +row.occurredAt);
    return {
      ...{ agents: agents.length, sessions: SESSIONS, sent },
      stored: rows.length - SESSIONS,
      gaveUp: own.gaveUp.size,
      hookMs: { p50: at(hooks, 0.5), p95: at(hooks, 0.95) },
      hookToDatabaseMs: { p50: at(delays, 0.5), p95: at(delays, 0.95) },
      cpuPercentOfOneCore: Math.round((user + system) / seconds / 10_000),
      memoryMb: Math.round(memory / 1e6),
      spoolKb: Math.round(spool / 1e3),
    };
  } finally {
    await own.stop();
    await server.close();
    await cleanup();
  }
}
// The first round warms everything up and does not count.
await measure(agentKindSchema.options);
const results = [
  await measure(["claude_code", "codex"]),
  await measure(agentKindSchema.options),
];
console.log(JSON.stringify({ cores: cpus().length, results }, null, 2));
if (results.some(({ sent, stored, gaveUp }) => sent !== stored || gaveUp))
  process.exitCode = 1;
