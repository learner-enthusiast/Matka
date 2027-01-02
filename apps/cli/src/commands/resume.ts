import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { adapters } from "@matka/adapters";
import type { AgentKind, SessionView } from "@matka/protocol";
import { z } from "zod";
import { DaemonError, type DaemonClient } from "../local/client.ts";
import { sessionLabel, shortId } from "../local/labels.ts";
import {
  findHistory,
  mayBeOpen,
  openIn,
  profileOf,
} from "../runtime/history.ts";
import { runHere } from "../runtime/launcher.ts";
import {
  ensureDetached,
  liveRuns,
  runById,
  startRun,
  type Outcome,
} from "../runtime/manager.ts";
import { systemEnvironment } from "../setup/agents.ts";
import { programFor } from "../setup/programs.ts";
import { agents, agentWords } from "./agents.ts";
import { captureNotice } from "./logs.ts";
import type { Context, Result } from "./registry.ts";
import { detaching, howToLeave } from "./runs.ts";
import { daemonClient, refuseInsideAgent } from "./sessions.ts";

export const RESUME_USAGE = `resume <${agentWords}> <session ID> [--detach | --manual] [--keep-output] [--answers]`;
/** How long a run in the background may take to prove what it resumed. */
const CONFIRM_MS = 8_000;
const REPEAT_MS = 2_000;

export function parseResume(args: readonly string[]) {
  const [name = "", id = "", ...flags] = args;
  const agent = Object.hasOwn(agents, name) ? agents[name] : undefined;
  // Anything but a full ID would be a search or a name for the agents.
  const sessionId = z.uuid().safeParse(id).data?.toLowerCase();
  const known = ["--detach", "--manual", "--keep-output", "--answers"];
  const marks = new Set(flags);
  const [detached, manual, keepOutput, answers] = known.map((flag) =>
    marks.has(flag),
  );
  if (
    !agent ||
    !sessionId ||
    marks.size !== flags.length ||
    !flags.every((flag) => known.includes(flag)) ||
    (manual && (detached || keepOutput || answers)) ||
    (answers && !adapters[agent].launch.host)
  )
    return undefined;
  return {
    ...{ agent, sessionId, detached: detached ?? false },
    ...{ manual: manual ?? false, keepOutput: keepOutput ?? false },
    answers: answers ?? false,
  };
}

/** The agents' own ways to go on with a conversation. Never makes a copy. */
export const resumeArguments = (agent: AgentKind, sessionId: string) =>
  adapters[agent].launch.resume(sessionId);
/** For agents that name their session late. */
const firstPrompt = (agent: AgentKind) =>
  adapters[agent].launch.named === "first_prompt"
    ? `${adapters[agent].name} does that with the first prompt.`
    : undefined;

const refuse = (message: string): Result => ({ code: 1, message });
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const sessionOf = async (
  client: DaemonClient,
  one: Conversation,
): Promise<SessionView | undefined> =>
  (await client.request("sessions", {})).sessions.find(
    ({ agent, sessionId, profile }) =>
      agent === one.agent &&
      sessionId === one.sessionId &&
      profile === one.profile,
  );

/** Nobody asked for this now, so it has to be said. */
const SHARED_WORDS =
  "If it was shared until it ended, it also goes on in your dashboard. Stop that with matka-cli unshare.";

type Conversation = {
  agent: AgentKind;
  sessionId: string;
  profile: string | undefined;
};
/** Tells the daemon who resumes a conversation. Refused if others do so. */
const announce = (
  client: DaemonClient,
  { agent, sessionId, profile }: Conversation,
  claim: string,
  step: "ask" | "wait" | "over",
) =>
  client.request("expect", {
    ...{ agent, sessionId, claim, step },
    ...(profile ? { profile } : {}),
  });

/**
 * Starts the agent in this very terminal, without tmux. The daemon tracks the
 * conversation once the agent's own hook has said that it is this one.
 */
async function runManually(
  client: DaemonClient,
  one: Conversation & { claim: string },
  start: { program: string; cwd: string; env: NodeJS.ProcessEnv },
): Promise<Outcome> {
  const { agent, sessionId, claim } = one;
  const { name } = adapters[agent];
  const late = firstPrompt(agent);
  let tracked = false;
  const say = async (step: "wait" | "over") => {
    // Without a daemon it goes on trying, since a new one may start.
    const answer = await announce(client, one, claim, step).catch(
      () => undefined,
    );
    tracked ||= answer?.tracked ?? false;
  };
  const timer = setInterval(() => void say("wait"), REPEAT_MS);
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const)
    process.removeAllListeners(signal);
  const code = await runHere(
    start.program,
    resumeArguments(agent, sessionId),
    // A shared server would hand this on to every other terminal.
    {
      cwd: start.cwd,
      env: adapters[agent].launch.hooksInherit
        ? { ...start.env, MATKA_RUN: claim }
        : start.env,
    },
  );
  clearInterval(timer);
  await say("over");
  return {
    code,
    message: tracked
      ? `${name} ended. Its session ${shortId(sessionId)} was tracked.`
      : `${name} ended. Its hooks never confirmed session ${shortId(sessionId)}, so nothing was tracked. ${late ? `${late} ` : ""}If this happens again, run matka-cli doctor.`,
  };
}

export function resume(args: readonly string[], context: Context) {
  const options = parseResume(args);
  if (!options)
    return refuse(
      `Usage: ${RESUME_USAGE}\nThe ID is the agent's own, in full.`,
    );
  const refusal = refuseInsideAgent(context);
  if (refusal) return refusal;
  const { agent, sessionId, detached, manual, keepOutput, answers } = options;
  const { name, launch } = adapters[agent];
  if (manual && context.mode === "interactive")
    return refuse(
      "--manual needs a terminal of its own. Leave Matka first, then run it there.",
    );
  if (!detached && !context.terminal)
    return refuse(
      "This needs a terminal. Add --detach to resume the session in the background.",
    );
  return detaching(async () => {
    const environment = context.setup ?? systemEnvironment();
    const history = await findHistory(agent, sessionId, environment);
    if (history.state === "missing")
      return refuse(
        `${name} has no session ${sessionId} in ${adapters[agent].launch.directory.variable ?? "its settings directory"} on this computer. Nothing was started.`,
      );
    const isHosted = history.hostedOnly ?? answers;
    if (answers && !history.hostedOnly && launch.host?.resumes === "hosted")
      return refuse(
        `${name} can be answered from elsewhere only in sessions that began that way. Start a new one with matka-cli run ${launch.word} --answers, or resume this one without --answers. Nothing was started.`,
      );
    if (isHosted && manual)
      return refuse(
        "That session began in Matka, which has to open it. Resume it without --manual.",
      );
    const cwd = history.cwd ?? context.cwd ?? process.cwd();
    if (!existsSync(cwd))
      return refuse(
        "The folder of that session no longer exists. Nothing was started.",
      );
    const profile = profileOf(agent, environment);
    const one = { agent, sessionId, profile };
    const client = daemonClient(context);
    const label = `${name} ${shortId(sessionId)}`;
    // Without a daemon, one is started below, and it has seen nothing yet.
    const before = await sessionOf(client, one).catch((error: unknown) => {
      if (manual || !(error instanceof DaemonError)) throw error;
      if (error.code !== "not_running") throw error;
      return undefined;
    });
    const open = before?.managed
      ? await runById(before.managed.runId, environment)
      : // One that waits for its first prompt to say which session it is.
        (await liveRuns(environment)).find(
          (run) =>
            run.expected &&
            run.agent === agent &&
            run.session === sessionId &&
            run.profile === profile,
        );
    const isOpenHere = (short: string): Result => ({
      code: manual ? 1 : 0,
      kind: "info",
      message: `${label} is already open in run ${short}, so nothing was started. Open it with matka-cli attach ${short}.`,
    });
    if (open && (manual || detached)) return isOpenHere(open.short);
    if (!open) {
      const pid = await openIn(agent, sessionId, environment);
      const { command } = adapters[agent];
      // A run that is only starting is found when it is asked for below.
      if (pid !== undefined || mayBeOpen(agent, before))
        return refuse(
          `${label} is open in another terminal${pid === undefined ? "" : ` (process ${String(pid)})`}, so nothing was started. Type ${command} start there to track it, or close it and try again.${pid === undefined && launch.hooksInherit && !launch.endsSilently ? ` ${name} does not say when it was killed. If that happened, resume it with ${name}'s own command.` : ""}`,
        );
    }
    const { env } = environment;
    const program = await programFor(adapters[agent], environment);
    const claim = randomUUID();
    if (!manual) await ensureDetached(client, environment);
    // Asked here, so that no agent starts without somebody who listens.
    try {
      await announce(client, one, claim, manual ? "wait" : "ask");
    } catch (error) {
      if (!(error instanceof DaemonError) || error.code !== "in_use")
        throw error;
      return refuse(
        `${label} is already resumed in another terminal, so nothing was started.`,
      );
    }
    if (manual) {
      return {
        code: 0,
        message: `Resuming ${label}. ${SHARED_WORDS}`,
        takeOver: () =>
          runManually(client, { ...one, claim }, { program, cwd, env }),
      };
    }
    const { run, isLive } = await startRun(
      agent,
      isHosted ? [] : resumeArguments(agent, sessionId),
      environment,
      {
        ...{ cwd, size: context.terminal, keepOutput },
        resume: { sessionId, profile },
        ...(isHosted ? { hosted: { resume: sessionId, stay: !detached } } : {}),
      },
    );
    if (isLive && detached) return isOpenHere(run.short);
    const said = isLive
      ? `${label} is already open in run ${run.short}. Opening that.`
      : `Resumed ${label} in run ${run.short}.${keepOutput ? ` ${captureNotice}` : ""}`;
    if (!detached)
      return {
        ...{ code: 0, attach: run.id },
        message: `${said} ${SHARED_WORDS} ${howToLeave(environment.env)}`,
      };
    const deadline = Date.now() + CONFIRM_MS;
    for (;;) {
      const now = await runById(run.id, environment);
      if (!now || now.state === "ended")
        return refuse(
          `${name} ended at once${now?.exitCode == null ? "" : ` with code ${String(now.exitCode)}`}, so nothing was resumed. Run it without --detach to see why.`,
        );
      const session = now.expected ? undefined : await sessionOf(client, one);
      if (session?.tracking?.active)
        return {
          ...{ code: 0, kind: "success" as const },
          message: `${said} ${sessionLabel(session)} is tracked again.${session.sharing?.state === "active" ? " Its history also goes on in your dashboard, where it was shared. Stop that with matka-cli unshare." : ""} Open it with matka-cli attach ${run.short}.`,
        };
      if (Date.now() > deadline)
        return {
          ...{ code: 0, kind: "info" as const },
          message: `${said} ${name} has not confirmed the session yet, so it is not tracked yet. ${firstPrompt(agent) ?? "It may be waiting for an answer."} Open it with matka-cli attach ${run.short}.`,
        };
      await pause(100);
    }
  });
}
