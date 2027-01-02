import { adapters } from "@matka/adapters";
import {
  answersWhenHosted,
  remoteCommands,
  type AgentKind,
  type RemoteStatus,
  type SessionView,
} from "@matka/protocol";
import { Store } from "../auth/store.ts";
import { sessionLabel } from "../local/labels.ts";
import type { Context, Result } from "./registry.ts";
import {
  daemonClient,
  guarded,
  parseChoice,
  refuseInsideAgent,
  usages,
} from "./sessions.ts";

const canAnswer = (agent: AgentKind) =>
  Object.values(adapters[agent].capabilities.remote).includes(true);
/** What the person agrees to. Keep it equal to docs/remote-answers.md. */
type Also = { prompts: boolean; commands: boolean };
const runs = (agent: AgentKind) =>
  remoteCommands[agent].map((name) => `/${name}`).join(" and ");
const delivery = (agent: AgentKind) =>
  answersWhenHosted(agent)
    ? "It gets a message once its turn is over."
    : agent === "codex"
      ? "A message joins the turn that is running, or starts one."
      : "Claude gets a message after its next tool or at the end of its turn. While it is idle, the message waits for up to an hour.";

function terms({ agent }: SessionView, server: string, also: Also) {
  const { prompts, commands } = also;
  const { name, capabilities, waitMs } = adapters[agent];
  const { question, reply } = capabilities.remote;
  return [
    `Anyone signed in to your Matka account can then answer this ${name} session's permission requests${question ? " and questions" : ""}${reply ? ", and send it messages while it is idle" : ""}.`,
    `Sent to ${server} and kept there: the command, file names or address that needs permission${question ? ", the agent's questions" : ""}, and the answers. Text that looks like a password or key is hidden, but not every secret can be recognized.`,
    ...(prompts
      ? [
          `They can also send it messages at any time, without being asked, and ${name} acts on them with the permissions that this session has. ${delivery(agent)} The messages are kept on the server too.`,
        ]
      : []),
    ...(commands
      ? [
          `They can also run ${name}'s own ${runs(agent)} in it while it is idle. /compact replaces the conversation so far with a summary, which cannot be undone. /review lets ${name} look at the changes that are not committed. No other command can be run.`,
        ]
      : []),
    "Nothing is approved without an answer. You can always answer in the terminal instead.",
    ...(agent === "codex"
      ? [
          `Codex shows its own prompt only after ${String(waitMs / 60_000)} minutes without an answer.`,
        ]
      : []),
    "It ends with unremote, unshare or untrack, and when the session or the daemon ends.",
  ];
}

const noCommands = (agent: AgentKind) =>
  `Matka knows no safe way to run ${adapters[agent].name}'s own commands from elsewhere.`;

export const remote = (args: readonly string[], context: Context) =>
  guarded(async (): Promise<Result> => {
    const [target, ...flags] = args;
    const selector = target && parseChoice(target);
    const yes = flags.includes("--yes");
    const prompts = flags.includes("--prompts");
    const commands = flags.includes("--commands");
    const count = Number(yes) + Number(prompts) + Number(commands);
    // A command takes the place of a message.
    if (!selector || flags.length !== count || (commands && !prompts))
      return { code: 1, message: `Usage: ${usages.remote}` };
    const refusal = refuseInsideAgent(context);
    if (refusal) return refusal;
    const { signal } = context;
    const account = await (context.store ?? new Store()).readCredentials();
    if (!account)
      return {
        code: 1,
        message: "This machine is not paired. Run login first.",
      };
    const client = daemonClient(context);
    const { server, deviceId } = account;
    const chosen = [
      ...(prompts ? ["--prompts"] : []),
      ...(commands ? ["--commands"] : []),
      "--yes",
    ];
    const what = commands
      ? "Remote answers, messages and commands"
      : prompts
        ? "Remote answers and messages"
        : "Remote answers";
    if (!yes) {
      const { sessions } = await client.request("sessions", {}, { signal });
      const found = sessions.filter(
        ({ agent, sessionId, instanceId }) =>
          (!selector.agent || agent === selector.agent) &&
          (!selector.instanceId || instanceId === selector.instanceId) &&
          (sessionId === selector.id || sessionId.endsWith(selector.id)),
      );
      const [session] = found;
      if (!session || found.length > 1 || session.sharing?.state !== "active")
        return {
          code: 1,
          message:
            "No single shared session matches, so nothing was changed. Run sessions to list them.",
        };
      if (!canAnswer(session.agent))
        return {
          code: 1,
          message: `Matka can follow ${sessionLabel(session)}, but it cannot answer ${adapters[session.agent].name} from elsewhere. Nothing was changed.`,
        };
      if (commands && !remoteCommands[session.agent].length)
        return { code: 1, message: noCommands(session.agent) };
      const detail = terms(session, server, { prompts, commands });
      if (context.mode === "direct")
        return {
          code: 1,
          message: [
            `${what} are off for ${sessionLabel(session)}.`,
            ...detail,
            `To turn them on, run: remote ${target} ${chosen.join(" ")}`,
          ].join("\n"),
        };
      return {
        code: 0,
        message: "",
        choose: {
          title: `Turn on ${what.toLowerCase()} for ${sessionLabel(session)}?`,
          detail: detail.join("\n"),
          options: [
            {
              label: `Turn on ${what.toLowerCase()}`,
              args: ["remote", target, ...chosen],
            },
          ],
        },
      };
    }
    const { session, changed } = await client.request(
      "remote",
      {
        ...{ selector, destination: { server, deviceId } },
        ...(prompts ? { prompts: true } : {}),
        ...(commands ? { commands: true } : {}),
      },
      // The daemon waits for the server.
      { signal, timeoutMs: 30_000 },
    );
    if (commands && !session.commands)
      return {
        code: 1,
        message: `${noCommands(session.agent)} Remote answers and messages are on.`,
      };
    return {
      code: 0,
      kind: changed ? "success" : "info",
      message: [
        `${what} are ${changed ? "now" : "already"} on for ${sessionLabel(session)}.`,
        ...terms(session, server, {
          prompts: session.prompts === true,
          commands: session.commands === true,
        }),
      ].join("\n"),
    };
  });

const connections: Record<RemoteStatus["connection"], string> = {
  closed: "not connected to the server",
  connecting: "trying to reach the server",
  open: "connected to the server",
  refused: "refused by the server. Run status",
};
/** One line for status and doctor. */
export const remoteLine = ({ sessions, waiting, connection }: RemoteStatus) =>
  sessions
    ? `Remote answers: on for ${String(sessions)} ${sessions === 1 ? "session" : "sessions"}, ${String(waiting)} waiting, ${connections[connection]}.`
    : "Remote answers: off.";
