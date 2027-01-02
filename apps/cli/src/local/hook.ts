import { createHash } from "node:crypto";
import { homedir } from "node:os";
import {
  adapters,
  isRunByOther,
  toolIdentity,
  type Adapter,
} from "@matka/adapters";
import {
  agentKindSchema,
  type LocalResult,
  type Observation,
} from "@matka/protocol";
import { z } from "zod";
import {
  createDaemonClient,
  DaemonError,
  type DaemonClient,
} from "./client.ts";
import { profileOf } from "../runtime/history.ts";
import { agentProcess } from "./ancestor.ts";
import { sessionLabel } from "./labels.ts";

const MAX_INPUT_BYTES = 4 * 1024 * 1024;
const INPUT_MS = 1_000;
const REQUEST_MS = 700;
/**
 * The agent drops what a hook printed if the hook does not end within five
 * seconds. A hook that started slowly takes no message, and one that cannot
 * be sure to end in time does not claim that it passed one on.
 */
const MAX_AGE_TO_ACCEPT_MS = 2_000;
const MAX_AGE_TO_CONFIRM_MS = 3_500;
/** The daemon ends the wait itself. This only covers a daemon that hangs. */
const WAIT_GRACE_MS = 1_500;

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
    ? "Matka: the daemon is not running. Run matka-cli daemon in a terminal, then try again."
    : error instanceof DaemonError && error.code === "limit_reached"
      ? "Matka: too many sessions are tracked. Stop one first."
      : "Matka: the daemon did not answer. Run matka-cli doctor in a terminal.";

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
  const place =
    session.sharing?.state === "active"
      ? "shared with your dashboard"
      : "kept on this machine";
  return `Matka: ${changed ? "now tracking" : "tracking"} ${label}. Metadata only, ${place}. Use ${adapter.command} stop to end it.`;
}

/** The run that this agent was started in, for the daemon to check. */
function withRun(observation: Observation, claim: string | undefined) {
  const run = z.uuid().safeParse(claim);
  return run.success ? { ...observation, managedRun: run.data } : observation;
}

/** Only when the agent does not use its usual settings directory. */
function withProfile(observation: Observation, home: string) {
  try {
    const profile = profileOf(observation.agent, { env: process.env, home });
    return profile ? { ...observation, profile } : observation;
  } catch {
    // A path that nobody can use. The agent decides what it does then.
    return observation;
  }
}

/** Links a permission request to its tool. The input stays in this process. */
function withToolKey(observation: Observation, payload: unknown) {
  const { hook } = observation;
  const identity =
    hook === "PermissionRequest" || hook?.startsWith("PostToolUse")
      ? toolIdentity(payload)
      : undefined;
  if (identity === undefined) return observation;
  const toolKey = createHash("sha256").update(identity).digest("hex");
  return { ...observation, toolKey: toolKey.slice(0, 32) };
}

export type HookOutput = {
  text: string;
  /** Call after the agent was given the text. */
  written?: () => Promise<unknown>;
};
type HookOptions = {
  /** Told how long the hook will wait, when it waits for a person. */
  onWait?: (ms: number) => void;
  home?: string;
  /** How long ago the agent started this hook. */
  ageMs?: () => number;
  /** What Matka's launcher left in the agent's environment. */
  managedRun?: string | undefined;
  /** Tells which agent runs this hook. */
  env?: NodeJS.ProcessEnv;
  /** Finds the agent that started this hook. */
  findAgent?: () => Promise<number | undefined>;
};

/**
 * Handles one hook call. Returns what to print, which is nothing unless a
 * person used a Matka command, answered this very request from the dashboard,
 * or sent the session a message. It never decides anything itself.
 */
export async function handleHook(
  agent: string | undefined,
  event: string | undefined,
  stream: AsyncIterable<unknown>,
  client: DaemonClient,
  {
    onWait,
    home = homedir(),
    ageMs = () => 0,
    managedRun,
    env = {},
    findAgent = agentProcess,
  }: HookOptions = {},
): Promise<HookOutput | undefined> {
  const kind = agentKindSchema.safeParse(agent);
  if (!kind.success || !event) return undefined;
  const adapter = adapters[kind.data];
  if (isRunByOther(adapter, env)) return undefined;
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
  const options = { timeoutMs: REQUEST_MS };
  const { endsSilently, asksSilently } = adapter.launch;
  const isWatched = endsSilently === true || asksSilently !== undefined;
  const pid = isWatched ? await findAgent() : undefined;
  const from = pid === undefined ? {} : { process: pid };
  if (outcome.kind === "observation") {
    const { state } = outcome.observation;
    const observation = withRun(
      withToolKey(withProfile(outcome.observation, home), payload),
      managedRun,
    );
    // These follow each other so fast that their hooks can overtake.
    if (state)
      observation.occurredAt = new Date(Date.now() - ageMs()).toISOString();
    const interaction = adapter.describe(event, payload, { home });
    if (!interaction) {
      const passOn =
        ageMs() < MAX_AGE_TO_ACCEPT_MS
          ? adapter.passOn(event, payload)
          : undefined;
      const { prompt } = await client.request(
        "observe",
        { observation, ...(passOn ? { accepts: true } : {}), ...from },
        options,
      );
      if (!prompt || !passOn) return undefined;
      const { id: interventionId, text } = prompt;
      onWait?.(REQUEST_MS);
      return {
        text: passOn(text),
        // Otherwise the daemon counts it as uncertain, and never repeats it.
        written: () =>
          ageMs() < MAX_AGE_TO_CONFIRM_MS
            ? client.request("handed", { interventionId }, options)
            : Promise.resolve(),
      };
    }
    const { request, reply } = interaction;
    const { interventionId, waitMs } = await client.request(
      ...(["ask", { observation, request }, options] as const),
    );
    if (!interventionId) return undefined;
    onWait?.(waitMs + WAIT_GRACE_MS);
    const { decision } = await client.request(
      "await",
      { interventionId },
      { timeoutMs: waitMs + WAIT_GRACE_MS },
    );
    const text = decision && reply(decision);
    if (!text) return undefined;
    return {
      text,
      written: () => client.request("handed", { interventionId }, options),
    };
  }
  const { action } = outcome;
  const observation = withProfile(outcome.observation, home);
  const say = (message: string) => ({ text: adapter.controlReply(message) });
  if (!action)
    return say(
      `Matka: use ${adapter.command} start, ${adapter.command} stop or ${adapter.command} status.`,
    );
  try {
    const result = await client.request(
      "control",
      { action, observation, ...from },
      options,
    );
    return say(describe(adapter, action, result));
  } catch (error) {
    return say(problem(error));
  }
}

/**
 * `matka-cli hook AGENT EVENT [--home DIR]`, run by the agents. Whatever happens,
 * it exits 0 and writes nothing else, which both agents take as no decision.
 */
export async function runHook(args: readonly string[]): Promise<never> {
  process.on("uncaughtException", () => process.exit(0));
  // Its host reports everything already.
  if (process.env["MATKA_HOSTED"]) process.exit(0);
  let limit = setTimeout(() => process.exit(0), INPUT_MS + REQUEST_MS);
  const onWait = (ms: number) => {
    clearTimeout(limit);
    limit = setTimeout(() => process.exit(0), ms + REQUEST_MS);
  };
  try {
    const [agent, event, flag, home] = args;
    const client = createDaemonClient(flag === "--home" ? home : undefined);
    const output = await handleHook(agent, event, process.stdin, client, {
      onWait,
      env: process.env,
      ageMs: () => process.uptime() * 1_000,
      // Codex marks what its own shell starts. Such an agent is another one.
      managedRun: process.env["CODEX_THREAD_ID"]
        ? undefined
        : process.env["MATKA_RUN"],
    });
    if (output) {
      const { text, written } = output;
      const failed = await new Promise((resolve) =>
        process.stdout.write(text, resolve),
      );
      if (!failed) await written?.();
    }
  } catch {
    // The agent must never notice a problem in Matka.
  }
  process.exit(0);
}
