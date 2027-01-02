import { adapters } from "@matka/adapters";
import type { SessionView } from "@matka/protocol";
import { DaemonError } from "../local/client.ts";
import { shortId } from "../local/labels.ts";
import {
  ensureDetached,
  findRun,
  liveRuns,
  settle,
  startRun,
  stopRun,
} from "../runtime/manager.ts";
import type { Run } from "../runtime/runs.ts";
import { systemEnvironment } from "../setup/agents.ts";
import { daemonLine } from "../setup/doctor.ts";
import { agents, agentWords } from "./agents.ts";
import { captureNotice } from "./logs.ts";
import type { Context, Result } from "./registry.ts";
import { daemonClient, guarded, refuseInsideAgent } from "./sessions.ts";

export const RUN_USAGE = `run <${agentWords}> [--detach] [--keep-output] [--answers] [agent arguments]`;
export const ATTACH_USAGE = "attach <run>";
export const STOP_USAGE = "stop <run> [--yes]";
export const DAEMON_STOP_USAGE = "daemon stop [--yes]";

const environmentOf = (context: Context) =>
  context.setup ?? systemEnvironment();
export const nameOf = ({ agent, short }: Run) =>
  `${adapters[agent].name} run ${short}`;
const sessionWords = ({ session }: Run) =>
  session ? `session ${shortId(session)}` : "session not identified yet";
const row = (run: Run) =>
  [
    `run ${run.short}`,
    adapters[run.agent].name,
    run.state === "starting" ? "starting" : sessionWords(run),
  ].join("  ");

const inUse: Result = {
  code: 1,
  message:
    "A daemon in another terminal tracks sessions, which it would forget. Untrack them first, or stop it with Ctrl+C and try again. Nothing was changed.",
};
/** Turns the refusal of a daemon that is in use into advice. */
export const detaching = (action: () => Promise<Result>) =>
  guarded(async () => {
    try {
      return await action();
    } catch (error) {
      if (error instanceof DaemonError && error.code === "in_use") return inUse;
      throw error;
    }
  });

export const detach = (context: Context) =>
  detaching(async () => {
    const { outcome } = await ensureDetached(
      daemonClient(context),
      environmentOf(context),
    );
    return {
      code: 0,
      kind: outcome === "running" ? "info" : "success",
      message: {
        started:
          "The daemon runs in the background. It goes on when you close this terminal, but not after a restart of the computer. Stop it with matka-cli daemon stop.",
        moved:
          "The daemon moved to the background. It goes on when you close its terminal. Stop it with matka-cli daemon stop.",
        running: "The daemon already runs in the background.",
      }[outcome],
    };
  });

export function parseRun(args: readonly string[]) {
  const [name = "", ...rest] = args;
  const agent = Object.hasOwn(agents, name) ? agents[name] : undefined;
  if (!agent) return undefined;
  const own = [...rest];
  const marks = new Set<string>();
  while (["--detach", "--keep-output", "--answers"].includes(own[0] ?? ""))
    marks.add(own.shift() ?? "");
  // Everything after the agent is its own business, except for these marks.
  const passed = own[0] === "--" ? own.slice(1) : own;
  if (passed.some((argument) => argument.includes("\0"))) return undefined;
  return {
    ...{ agent, args: passed },
    detached: marks.has("--detach"),
    keepOutput: marks.has("--keep-output"),
    answers: marks.has("--answers"),
  };
}

const DETACH_KEYS = "Ctrl+B, then D";
export const howToLeave = (env: NodeJS.ProcessEnv) =>
  env["TMUX"]
    ? `Leave it with Ctrl+B twice, then D, since you are in another tmux.`
    : `Leave it with ${DETACH_KEYS}.`;

export function run(args: readonly string[], context: Context) {
  const options = parseRun(args);
  if (!options) return { code: 1, message: "Usage: " + RUN_USAGE };
  const refusal = refuseInsideAgent(context);
  if (refusal) return refusal;
  const { agent, detached, keepOutput, answers } = options;
  if (answers && !adapters[agent].launch.host)
    return {
      code: 1,
      message: `${adapters[agent].name} needs no --answers. Start it as usual, then run matka-cli remote.`,
    };
  if (!detached && !context.terminal)
    return {
      code: 1,
      message:
        "This needs a terminal. Add --detach to start the agent in the background.",
    };
  return detaching(async () => {
    const environment = environmentOf(context);
    await ensureDetached(daemonClient(context), environment);
    const { run: started } = await startRun(agent, options.args, environment, {
      cwd: context.cwd ?? process.cwd(),
      ...{ size: context.terminal, keepOutput },
      ...(answers ? { hosted: { stay: !detached } } : {}),
    });
    const said = `Started ${nameOf(started)}.${keepOutput ? ` ${captureNotice}` : ""}`;
    if (detached) {
      const { state, exitCode } = await settle(started, environment);
      if (state === "ended" && exitCode !== 0)
        return {
          code: 1,
          message: `${adapters[agent].name} ended at once${exitCode === null ? "" : ` with code ${String(exitCode)}`}. Run it without --detach to see why.`,
        };
    }
    return detached
      ? {
          ...{ code: 0, kind: "success" as const },
          message: `${said} Open it with matka-cli attach ${started.short}.`,
        }
      : {
          ...{ code: 0, attach: started.id },
          message: `${said} ${howToLeave(environment.env)}`,
        };
  });
}

const missing: Result = {
  code: 1,
  message:
    "No such run. Run sessions to list them. Only agents that Matka started can be opened or stopped here.",
};
/** Interactive mode may choose from a list. Scripts must name the run. */
async function choose(
  title: string,
  command: "attach" | "stop",
  context: Context,
): Promise<Result> {
  const runs = await liveRuns(environmentOf(context));
  if (!runs.length)
    return {
      ...{ code: 0, kind: "info" },
      message: "Matka has not started any agent that is still running.",
    };
  const options = runs.map((one) => ({
    label: row(one),
    args: [command, one.id],
  }));
  return { code: 0, message: "", choose: { title, options } };
}

export const attach = (args: readonly string[], context: Context) =>
  guarded(async () => {
    const [target, ...rest] = args;
    if (!target && context.mode === "interactive")
      return choose("Open which run?", "attach", context);
    if (!target || rest.length)
      return { code: 1, message: "Usage: " + ATTACH_USAGE };
    if (!context.terminal)
      return { code: 1, message: "This needs a terminal." };
    const environment = environmentOf(context);
    const found = await findRun(target, environment);
    return found
      ? {
          ...{ code: 0, attach: found.id },
          message: `Opening ${nameOf(found)}. ${howToLeave(environment.env)}`,
        }
      : missing;
  });

export const stop = (args: readonly string[], context: Context) =>
  guarded(async () => {
    const [target, flag, ...rest] = args;
    if (!target && context.mode === "interactive")
      return choose("Stop which run?", "stop", context);
    if (!target || rest.length || (flag !== undefined && flag !== "--yes"))
      return { code: 1, message: "Usage: " + STOP_USAGE };
    const environment = environmentOf(context);
    const found = await findRun(target, environment);
    if (!found) return missing;
    if (!flag) {
      const warning = `This ends ${nameOf(found)} and whatever it is doing. Its conversation stays with the agent.`;
      return context.mode === "interactive"
        ? {
            ...{ code: 0, message: "" },
            choose: {
              title: `Stop ${nameOf(found)}?`,
              detail: warning,
              options: [
                { label: "Stop it", args: ["stop", found.id, "--yes"] },
              ],
            },
          }
        : {
            code: 1,
            message: `${warning} To go ahead, run matka-cli stop ${found.short} --yes`,
          };
    }
    return (await stopRun(found, environment))
      ? { code: 0, kind: "success", message: `Stopped ${nameOf(found)}.` }
      : { code: 1, message: `${nameOf(found)} did not stop. Try again.` };
  });

export const daemonStatus = (context: Context) =>
  guarded(async () => {
    const { ok, text } = await daemonLine(
      daemonClient(context),
      context.signal,
    );
    const runs = await liveRuns(environmentOf(context));
    const count = `Agents started by Matka: ${String(runs.length)} running.`;
    return { code: ok ? 0 : 1, message: `${text}\n${count}` };
  });

export const daemonStop = (args: readonly string[], context: Context) =>
  guarded(async () => {
    const [flag, ...rest] = args;
    if (rest.length || (flag !== undefined && flag !== "--yes"))
      return { code: 1, message: "Usage: " + DAEMON_STOP_USAGE };
    const force = flag === "--yes";
    try {
      await daemonClient(context).request("stop", { handover: false, force });
    } catch (error) {
      if (!(error instanceof DaemonError) || error.code !== "in_use")
        throw error;
      return {
        code: 1,
        message:
          "Sessions are tracked. Stopping ends their tracking, sharing and remote answers, but not the agents. To go ahead, run matka-cli daemon stop --yes",
      };
    }
    const running = (await liveRuns(environmentOf(context))).length;
    return {
      ...{ code: 0, kind: "success" },
      message: [
        "The daemon stopped. Nothing is monitored or sent until it runs again.",
        ...(running
          ? [
              `${String(running)} ${running === 1 ? "agent goes" : "agents go"} on. Open one with matka-cli attach.`,
            ]
          : []),
      ].join(" "),
    };
  });

export const allRuns = async (context: Context) =>
  (await liveRuns(environmentOf(context))).map(row);
/** Runs that none of the listed sessions accounts for. */
export async function unidentified(
  sessions: readonly SessionView[],
  context: Context,
) {
  const shown = new Set(sessions.map(({ managed }) => managed?.runId));
  return (await liveRuns(environmentOf(context)))
    .filter(({ id }) => !shown.has(id))
    .map(row);
}
