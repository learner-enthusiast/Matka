import {
  agentSessionIdSchema,
  launchModelSchema,
  launchPromptSchema,
  type LaunchAgent,
  type LaunchMode,
  type LaunchOffer,
  type LaunchReason,
  type LaunchView,
} from "@matka/protocol";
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
      return `Matka's hooks for ${name} are missing there. Run matka setup on that machine.`;
  }
}

export function launchPromptProblem(text: string, isNeeded: boolean): string {
  if (!text.trim())
    return isNeeded
      ? "This agent names its session only with a first message. Write one."
      : "";
  if (/^\s*[$/]matka\b/iu.test(text)) return messageProblem(text);
  if (/^\s*[/!&]/u.test(text))
    return "A message cannot begin with /, ! or &, because agents read that as a command.";
  return launchPromptSchema.safeParse(text).success
    ? ""
    : "This message is too long, or has characters that cannot be sent.";
}

/** Instead of a model from the list. No model can have this name. */
export const BY_NAME = "?";
/** What can be chosen, or nothing when the machine could not tell. */
export function modelChoices(
  { agent, models }: LaunchAgent,
  isNeeded: boolean,
): (readonly [string, string])[] | undefined {
  if (!models) return undefined;
  return [
    ["", isNeeded ? "Choose one" : `As ${agentNames[agent]} is set up there`],
    ...models.items.map(({ id, name }) => [id, name] as const),
    [BY_NAME, "Another one, by its name"],
  ];
}
export function modelHelp(one: LaunchAgent): string {
  const from = modelSource(one);
  return one.savesModel
    ? `${from} ${agentNames[one.agent]} also keeps a chosen model as its usual one on that machine.`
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
export const launchModelProblem = (text: string, isNeeded = false): string =>
  isNeeded && !text.trim()
    ? "Enter the model to go on with."
    : !text.trim() || launchModelSchema.safeParse(text.trim()).success
      ? ""
      : "That cannot be the name of a model. Write it as the agent does, without spaces.";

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
    ? "The machine does not list earlier sessions. Run matka launch allow again there with --sessions to choose from a list."
    : choices
      ? "Listed by folder and the time of the last change. What was said stays on the machine."
      : "This agent has no earlier session in the allowed folders.";

const reasons: Record<LaunchReason, string> = {
  not_allowed: "The machine does not allow it any more.",
  policy_changed: "What the machine allows has changed. Look again.",
  folder_changed: "The folder is gone, or leads somewhere else now.",
  agent_unavailable: "The agent is not ready on that machine.",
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
    "The agent ended before it named its session. If you chose a model, check its name.",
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
      return `${agent} runs, but has not named its session yet. It may be asking something on the machine, such as whether to trust the folder or to sign in. Run matka attach there.`;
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
