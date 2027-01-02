import {
  agentSessionIdSchema,
  launchModelSchema,
  launchPromptSchema,
  type LaunchAgent,
  type LaunchMode,
  type LaunchOffer,
  type LaunchReason,
  type LaunchSettings,
  type LaunchView,
} from "@matka/protocol";
import { readSetting, type Setting } from "./commands.ts";
import { agentNames, exactly, messageProblem } from "./words.ts";

export const modeWords: Record<LaunchMode, string> = {
  plan: "Plan only, change nothing",
};

/** Why an agent of a machine cannot be started, or nothing. */
export function agentProblem({ agent, state }: LaunchAgent): string {
  const name = agentNames[agent];
  switch (state) {
    case "ready":
      return "";
    case "missing":
      return `${name} was not found on that machine.`;
    case "ambiguous":
      return `That machine has several versions of ${name}. Remove all but one there.`;
    case "unsupported":
      return `${name} on that machine is older than what Matka was tested with. Update it there.`;
    case "not_set_up":
      return `Matka's hooks for ${name} are missing there. Run matka-cli setup on that machine.`;
  }
}

export function launchPromptProblem(text: string, isNeeded: boolean): string {
  if (!text.trim())
    return isNeeded
      ? "This agent names its session only with a first message. Write one."
      : "";
  if (/^\s*[$/]matka\b/iu.test(text)) return messageProblem(text);
  if (readSetting(text))
    return "Choose the model and the effort in their own fields. The first message is for the agent.";
  if (/^\s*[/!&]/u.test(text))
    return "A message cannot begin with /, ! or &, because agents read that as a command.";
  return launchPromptSchema.safeParse(text).success
    ? ""
    : "This message is too long, or has characters that cannot be sent.";
}

/** Instead of a model from the list. No model can have this name. */
export const BY_NAME = "?";
const asSetUp = (agent: LaunchAgent["agent"]) =>
  `As ${agentNames[agent]} is set up there`;
/** What can be chosen, or nothing when the machine could not tell. */
export function modelChoices({
  agent,
  models,
}: LaunchAgent): (readonly [string, string])[] | undefined {
  if (!models) return undefined;
  return [
    ["", asSetUp(agent)],
    ...models.items.map(({ id, name }) => [id, name] as const),
    [BY_NAME, "Another one, by its name"],
  ];
}
export function modelHelp(one: LaunchAgent): string {
  const from = modelSource(one);
  return one.savesModel
    ? `${from} ${agentNames[one.agent]} also keeps what you choose as its usual choice on that machine.`
    : from;
}
function modelSource({ agent, models }: LaunchAgent): string {
  const name = agentNames[agent];
  switch (models?.source) {
    case "account":
      return `What ${name} offers with its sign-in on that machine.`;
    case "version":
      return `What ${name} knows there. Your plan may not include all of them.`;
    default:
      return `The machine has not listed them. Write the name as ${name} does, for example in its /model.`;
  }
}
export const launchModelProblem = (text: string): string =>
  !text.trim() || launchModelSchema.safeParse(text.trim()).success
    ? ""
    : "That cannot be the name of a model. Write it as the agent does, without spaces.";

const levelWords: Record<string, string> = {
  minimal: "Minimal",
  xhigh: "Extra high",
};
export const effortWords = (level: string): string =>
  levelWords[level] ?? level.charAt(0).toUpperCase() + level.slice(1);
const listedModel = ({ models }: LaunchAgent, model: string) =>
  models?.items.find(({ id }) => id === model);
/** Whether `/effort` makes sense for it at all. */
export const hasEffort = ({ efforts, models }: LaunchAgent): boolean =>
  efforts.length > 0 ||
  models?.items.some((one) => one.efforts?.length) === true;
/** The levels for the chosen model, or nothing when it has none. */
export function effortChoices(
  agent: LaunchAgent,
  model: string,
): (readonly [string, string])[] | undefined {
  const one = listedModel(agent, model);
  const levels = one?.efforts ?? agent.efforts;
  if (!levels.length) return undefined;
  return [
    ["", one?.needsEffort ? "Choose one" : asSetUp(agent.agent)],
    ...levels.map((level) => [level, effortWords(level)] as const),
  ];
}
/** Why there is nothing to choose, or what to know about it. */
export function effortHelp(agent: LaunchAgent, model: string): string {
  const name = agentNames[agent.agent];
  const one = listedModel(agent, model);
  if (!hasEffort(agent)) return "";
  if (one?.efforts?.length === 0) return "This model has no levels of effort.";
  if (effortChoices(agent, model))
    return one?.efforts
      ? ""
      : `What ${name} knows. A model may not take all of them.`;
  return model
    ? `${name} has no levels of effort for this model.`
    : "Choose a model first. Each has its own levels of effort.";
}
export const effortProblem = (
  agent: LaunchAgent,
  model: string,
  effort: string,
): string =>
  !effort && listedModel(agent, model)?.needsEffort
    ? "Choose the effort. This model is offered only with one."
    : "";

/** What an agent was started with. It may have been changed there since. */
export function settingsWords(
  agent: LaunchAgent,
  { model, effort }: LaunchSettings,
): string {
  const name = agentNames[agent.agent];
  if (!model && !effort) return `Started as ${name} is set up there.`;
  return `Started with ${[
    ...(model ? [listedModel(agent, model)?.name ?? model] : []),
    ...(effort ? [`${effortWords(effort).toLowerCase()} effort`] : []),
  ].join(" and ")}.`;
}
/** The one that somebody means who writes `/model opus` or `/model Opus 5.6`. */
function findModel({ models }: LaunchAgent, text: string): string {
  const items = models?.items ?? [];
  const words = text.toLowerCase().split(/\s+/u);
  const exact = items.find(({ id, name }) =>
    [id, name].some((one) => one.toLowerCase() === words.join(" ")),
  );
  const close = items.filter(({ id, name }) =>
    words.every((word) => `${id} ${name}`.toLowerCase().includes(word)),
  );
  return (exact ?? (close.length === 1 ? close[0] : undefined))?.id ?? text;
}
/** What the fields show at first: what it runs with, and what was typed. */
export function firstSettings(
  agent: LaunchAgent,
  using: LaunchSettings,
  asked?: { setting: Setting; value: string },
): { model: string; effort: string } {
  const value = asked?.value ?? "";
  const level = value.toLowerCase().replace(/[\s_-]/gu, "");
  return {
    model:
      asked?.setting === "model" && value
        ? findModel(agent, value)
        : (using.model ?? ""),
    effort:
      asked?.setting === "effort" && value
        ? level === "extrahigh"
          ? "xhigh"
          : level
        : (using.effort ?? ""),
  };
}
export const isSame = (
  using: LaunchSettings,
  { model, effort }: { model: string; effort: string },
) => (using.model ?? "") === model && (using.effort ?? "") === effort;
export const SAME =
  "It runs with that already. Choose another model or effort.";
/** Why `/model` and `/effort` cannot be used for an open session. */
export const notChangeable = (agent: LaunchAgent["agent"]): string =>
  `Matka can change this only for agents that were started or resumed from here. Use the command of ${agentNames[agent]} in its own terminal, or end it there and resume it here.`;

/** Instead of a conversation from the list. */
export const BY_ID = "by-id";
/**
 * The conversations that the machine lists for one agent. Nothing is chosen at
 * first, because the list moves on while somebody looks at it.
 */
export function keptChoices(
  { conversations, projects }: LaunchOffer,
  agent: LaunchAgent["agent"],
): (readonly [string, string])[] | undefined {
  const mine = conversations?.filter((one) => one.agent === agent) ?? [];
  if (!mine.length) return undefined;
  return [
    ["", "Choose one"],
    ...mine.map(({ agentSessionId, projectId, at }) => {
      const project = projects.find(({ id }) => id === projectId)?.name ?? "";
      return [
        agentSessionId,
        `${project}, ${exactly(at)} (${agentSessionId.slice(0, 8)})`,
      ] as const;
    }),
    [BY_ID, "Another one, by its ID"],
  ];
}
/** The conversation to go on with, or what is missing. */
export function readKept(
  choices: ReturnType<typeof keptChoices>,
  picked: string,
  typed: string,
): { id: string } | { problem: string } {
  if (choices && picked !== BY_ID)
    return picked && choices.some(([id]) => id === picked)
      ? { id: picked }
      : { problem: "Choose a session." };
  const id = typed.trim();
  return agentSessionIdSchema.safeParse(id).success
    ? { id }
    : { problem: "Enter the agent's own full ID." };
}
/** Why no conversation is listed, or nothing. */
export const keptHelp = (
  { conversations }: LaunchOffer,
  choices: ReturnType<typeof keptChoices>,
): string =>
  !conversations
    ? "The machine does not list earlier sessions. Run matka-cli launch allow again there with --sessions to choose from a list."
    : choices
      ? "Listed by folder and the time of the last change. What was said stays on the machine."
      : "This agent has no earlier session in the allowed folders.";

const reasons: Record<LaunchReason, string> = {
  not_allowed: "The machine does not allow it any more.",
  policy_changed: "What the machine allows has changed. Look again.",
  folder_changed: "The folder is gone, or leads somewhere else now.",
  agent_unavailable:
    "The agent is not ready on that machine. Run matka-cli doctor there to see why.",
  agent_changed: "The agent was updated or replaced there. Look again.",
  not_supported: "The agent cannot do that.",
  too_many: "As many agents run there as the machine allows.",
  expired: "It took too long to get there.",
  not_found: "That machine has no such conversation.",
  other_folder:
    "That conversation belongs to a folder that is not allowed, or the machine does not know its folder.",
  already_open: "That conversation is already open on the machine.",
  stale: "What was to be stopped has ended, or was started again since.",
  start_failed: "The agent could not be started.",
  ended_early:
    "The agent ended before it named its session. Start it once in that folder without Matka, to sign in or to trust the folder. If you chose a model or an effort, check that it exists there.",
  stop_failed: "The agent could not be stopped.",
  daemon_stopped: "Matka stopped on the machine before it began.",
  access_revoked: "The machine lost its access.",
};

/** Requests whose end is not known yet. */
export const isLaunchOpen = ({ state }: Pick<LaunchView, "state">) =>
  ["requested", "received", "starting", "unconfirmed"].includes(state);

/** What is known about a request, and never more. */
export function launchWords(launch: LaunchView): string {
  const { state, kind, prompt, machineConnected, reason } = launch;
  const agent = agentNames[launch.agent];
  const why = reason ? ` ${reasons[reason]}` : "";
  switch (state) {
    case "requested":
      return machineConnected
        ? "Sent. Waiting for the machine to take it."
        : "Waiting for the machine to connect. It expires soon.";
    case "received":
      return "The machine has it.";
    case "starting":
      return kind === "stop" ? `Stopping ${agent}…` : `Starting ${agent}…`;
    case "unconfirmed":
      return `${agent} runs, but has not named its session yet. It may be asking something on the machine, such as whether to trust the folder or to sign in. Run matka-cli attach there.`;
    case "running":
      return [
        kind === "resume"
          ? `${agent} went on with the session.`
          : `${agent} started its session.`,
        ...(prompt === "applied" ? ["It has your message."] : []),
        ...(prompt === "waiting"
          ? ["It has not confirmed your message yet."]
          : []),
        ...(prompt === "unknown"
          ? ["Nothing shows that it got your message."]
          : []),
      ].join(" ");
    case "stopped":
      return `${agent} was stopped.`;
    case "refused":
      return `The machine refused it.${why} Nothing was changed.`;
    case "failed":
      return `It failed.${why}`;
    case "expired":
      return "The machine did not take it in time. Nothing was changed.";
    case "cancelled":
      return `Withdrawn before the machine took it.${why}`;
    case "uncertain":
      return `The machine stopped answering, so what happened is not known.${why} Look there before you try again.`;
  }
}
