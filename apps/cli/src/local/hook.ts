import { adapters, type Adapter } from "@matka/adapters";
import { agentKindSchema, type LocalResult } from "@matka/protocol";
import {
  createDaemonClient,
  DaemonError,
  type DaemonClient,
} from "./client.ts";
import { sessionLabel } from "./labels.ts";

const MAX_INPUT_BYTES = 4 * 1024 * 1024;
const INPUT_MS = 1_000;
const REQUEST_MS = 700;

async function readInput(
  stream: AsyncIterable<unknown>,
): Promise<string | undefined> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of stream) {
    if (!Buffer.isBuffer(chunk)) return undefined;
    size += chunk.length;
    if (size > MAX_INPUT_BYTES) return undefined;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

const problem = (error: unknown) =>
  error instanceof DaemonError && error.code === "not_running"
    ? "Matka: the daemon is not running. Run matka daemon in a terminal, then try again."
    : error instanceof DaemonError && error.code === "limit_reached"
      ? "Matka: too many sessions are tracked. Stop one first."
      : "Matka: the daemon did not answer. Run matka doctor in a terminal.";

function describe(
  adapter: Adapter,
  action: "start" | "stop" | "status",
  { session, changed }: LocalResult<"control">,
) {
  const label = sessionLabel(session);
  const active = session.tracking?.active ?? false;
  if (action === "stop")
    return changed
      ? `Matka: stopped tracking ${label} and deleted its events.`
      : `Matka: ${label} was not tracked.`;
  if (!active)
    return `Matka: ${label} is not tracked. Use ${adapter.command} start.`;
  return `Matka: ${changed ? "now tracking" : "tracking"} ${label}. Metadata only, kept on this machine. Use ${adapter.command} stop to end it.`;
}

/**
 * Handles one hook call. Returns what to print, which is nothing unless a
 * person used a Matka command. It never allows or denies anything.
 */
export async function handleHook(
  agent: string | undefined,
  event: string | undefined,
  stream: AsyncIterable<unknown>,
  client: DaemonClient,
): Promise<string | undefined> {
  const kind = agentKindSchema.safeParse(agent);
  if (!kind.success || !event) return undefined;
  const adapter = adapters[kind.data];
  const input = await readInput(stream);
  if (input === undefined) return undefined;
  let payload: unknown;
  try {
    payload = JSON.parse(input);
  } catch {
    return undefined;
  }
  const outcome = adapter.normalize(event, payload);
  if (outcome.kind === "ignored") return undefined;
  const { observation } = outcome;
  const options = { timeoutMs: REQUEST_MS };
  if (outcome.kind === "observation") {
    await client.request("observe", { observation }, options);
    return undefined;
  }
  const { action } = outcome;
  if (!action)
    return adapter.controlReply(
      `Matka: use ${adapter.command} start, ${adapter.command} stop or ${adapter.command} status.`,
    );
  try {
    const result = await client.request(
      "control",
      { action, observation },
      options,
    );
    return adapter.controlReply(describe(adapter, action, result));
  } catch (error) {
    return adapter.controlReply(problem(error));
  }
}

/**
 * `matka hook AGENT EVENT [--home DIR]`, run by the agents. Whatever happens,
 * it exits 0 and writes nothing else, which both agents take as no decision.
 */
export async function runHook(args: readonly string[]): Promise<never> {
  process.on("uncaughtException", () => process.exit(0));
  setTimeout(() => process.exit(0), INPUT_MS + REQUEST_MS);
  try {
    const [agent, event, flag, home] = args;
    const client = createDaemonClient(flag === "--home" ? home : undefined);
    const output = await handleHook(agent, event, process.stdin, client);
    if (output)
      await new Promise((resolve) => process.stdout.write(output, resolve));
  } catch {
    // The agent must never notice a problem in Matka.
  }
  process.exit(0);
}
