import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { adapters } from "@matka/adapters";
import { MAX_KEPT, MAX_LAUNCH_PROJECTS, MAX_LAUNCHED } from "@matka/protocol";
import { Store } from "../auth/store.ts";
import { offerAll } from "../launch/offer.ts";
import {
  checkFolder,
  DEFAULT_LIMIT,
  policyFor,
  projectsOf,
  removePolicy,
  writePolicy,
  type LaunchPolicy,
} from "../launch/policy.ts";
import { DaemonError } from "../local/client.ts";
import { ensureDetached } from "../runtime/manager.ts";
import { systemEnvironment } from "../setup/agents.ts";
import { accountKey } from "../sync/account.ts";
import type { Context, Result } from "./registry.ts";
import { detaching } from "./runs.ts";
import { daemonClient, refuseInsideAgent } from "./sessions.ts";

export const LAUNCH_USAGE =
  "launch <status | forbid | allow --folder <path>... [--answers] [--sessions] [--max <number>] [--yes]>";

export function parseAllow(args: readonly string[]) {
  const options = {
    folders: [] as string[],
    answers: false,
    sessions: false,
    limit: DEFAULT_LIMIT,
    yes: false,
  };
  const seen = new Set<string>();
  for (let index = 0; index < args.length; index++) {
    const flag = args[index] ?? "";
    const value = args[index + 1];
    if (flag === "--folder" && value) {
      options.folders.push(value);
      index++;
      continue;
    }
    if (seen.has(flag)) return undefined;
    seen.add(flag);
    if (flag === "--answers") options.answers = true;
    else if (flag === "--sessions") options.sessions = true;
    else if (flag === "--yes") options.yes = true;
    else if (flag === "--max" && /^\d$/u.test(value ?? "")) {
      options.limit = Number(value);
      index++;
    } else return undefined;
  }
  const { folders, limit } = options;
  return folders.length &&
    folders.length <= MAX_LAUNCH_PROJECTS &&
    limit >= 1 &&
    limit <= MAX_LAUNCHED
    ? options
    : undefined;
}

/** What the person agrees to. Keep it equal to docs/remote-launch.md. */
const terms = (
  {
    folders,
    answers,
    sessions,
    limit,
  }: Pick<LaunchPolicy, "folders" | "answers" | "sessions" | "limit">,
  server: string,
) => [
  `Anyone signed in to your Matka account can then start your agents here, go on with their earlier sessions and stop what was started that way, only in: ${folders.map(({ path }) => path).join(", ")}.`,
  `Each agent is asked a few times a day which models your plan has there, so that you can choose one. That starts no session. The names go to ${server}.`,
  "The agents run as you, on this computer, with their own settings and permissions. They can use and cost what they do when you start them yourself. An allowed folder limits where they start, not what they can reach.",
  `At most ${String(limit)} at a time. The first message of each goes to ${server}, which deletes it once this machine has it. Other programs of this computer can see it while the agent runs.`,
  "Sessions that start this way are tracked and shared with your account without another question.",
  answers
    ? "Their permission requests and questions can be answered from the dashboard, and they can be sent messages at any time, where the agent supports it."
    : "Their permission requests can only be answered on this machine. Add --answers to change that.",
  sessions
    ? `Up to ${String(MAX_KEPT)} earlier sessions of each agent in these folders are listed in your account, also ones that Matka never followed: their ID, folder and time, never what was said or their title. ${server} keeps that list only while this machine is connected.`
    : "Earlier sessions that Matka never followed are not listed, but can be resumed by their full ID. Add --sessions to list them.",
  "It ends with matka-cli launch forbid and with logout. Agents that already run go on.",
];

const refuse = (message: string): Result => ({ code: 1, message });

export function launch(args: readonly string[], context: Context) {
  const [action, ...rest] = args;
  const options = action === "allow" ? parseAllow(rest) : undefined;
  const isKnown =
    options ?? (["status", "forbid"].includes(action ?? "") && !rest.length);
  if (!isKnown)
    return refuse(
      action === "allow" && !rest.includes("--folder")
        ? [
            "Name the folder in which agents may be started. This shows what you agree to:",
            "  matka-cli launch allow --folder ~/your-project --answers",
            "Then run it again with --yes. Without --answers, permission requests can only be answered on this machine.",
          ].join("\n")
        : `Usage: ${LAUNCH_USAGE}`,
    );
  const refusal = action === "status" ? undefined : refuseInsideAgent(context);
  if (refusal) return refusal;
  return detaching(async (): Promise<Result> => {
    const environment = context.setup ?? systemEnvironment();
    const { matkaHome } = environment;
    const client = daemonClient(context);
    /** Undefined when no daemon runs, so nothing can be started either. */
    const tell = () =>
      client
        .request("launching", {}, { timeoutMs: 30_000 })
        .catch((error: unknown) => {
          if (error instanceof DaemonError && error.code === "not_running")
            return undefined;
          throw error;
        });
    if (action === "forbid") {
      await removePolicy(matkaHome);
      await tell();
      return {
        ...{ code: 0, kind: "success" },
        message:
          "Nothing can be started here from elsewhere. Agents that already run go on. End one with matka-cli stop.",
      };
    }
    const account = await (
      context.store ?? new Store(matkaHome)
    ).readCredentials();
    if (!account) return refuse("This machine is not paired. Run login first.");
    const before = await policyFor(matkaHome, account);
    if (!options) {
      if (!before)
        return {
          ...{ code: 0, kind: "info" },
          message: "Nothing can be started here from elsewhere.",
        };
      const names = projectsOf(before);
      const now = await tell();
      return {
        code: 0,
        message: [
          now?.state === "offered"
            ? "Agents can be started here from your dashboard."
            : now
              ? "Allowed, but the server does not know yet. Run matka-cli transport status."
              : "Allowed, but the daemon is not running. Run matka-cli --detach.",
          ...before.folders.map(
            ({ id, path }) =>
              `  ${names.find((one) => one.id === id)?.name ?? ""}  ${path}`,
          ),
          `Remote answers for them: ${before.answers ? "on" : "off"}. Earlier sessions listed: ${before.sessions ? "on" : "off"}. At most ${String(before.limit)} at a time, ${String(now?.running ?? 0)} running.`,
        ].join("\n"),
      };
    }
    const folders: LaunchPolicy["folders"] = [];
    for (const text of options.folders) {
      const path = resolve(context.cwd ?? process.cwd(), text);
      const checked = await checkFolder(path, environment);
      if ("problem" in checked)
        return refuse(`${checked.problem} Nothing was changed.`);
      if (folders.some((one) => one.path === checked.path)) continue;
      const known = before?.folders.find((one) => one.path === checked.path);
      folders.push(known ?? { id: randomUUID(), path: checked.path });
    }
    const { answers, sessions, limit } = options;
    const wanted = {
      ...{ account: accountKey(account), folders },
      ...{ answers, sessions, limit },
    };
    const detail = terms(wanted, account.server);
    if (!options.yes) {
      const command = [
        ...[
          "launch",
          "allow",
          ...folders.flatMap(({ path }) => ["--folder", path]),
        ],
        ...(answers ? ["--answers"] : []),
        ...(sessions ? ["--sessions"] : []),
        ...["--max", String(limit), "--yes"],
      ];
      const title = "Let your account start agents on this machine?";
      if (context.mode === "direct")
        return refuse(
          [
            before
              ? "Nothing was changed. This would replace what is allowed now."
              : "Nothing was changed.",
            ...detail,
            "To agree, run the same command with --yes.",
          ].join("\n"),
        );
      return {
        ...{ code: 0, message: "" },
        choose: {
          ...{ title, detail: detail.join("\n") },
          options: [{ label: "Allow it", args: command }],
        },
      };
    }
    await ensureDetached(client, environment);
    await writePolicy(matkaHome, wanted);
    const now = await tell();
    const offers = await offerAll(environment);
    const ready = offers
      .filter(({ state }) => state === "ready")
      .map(({ agent }) => adapters[agent].name);
    return {
      ...{ code: 0, kind: ready.length ? "success" : "warning" },
      message: [
        now?.state === "offered"
          ? "Your account can now start agents on this machine."
          : "Allowed. The server learns of it when it is reached.",
        ready.length
          ? `Ready: ${ready.join(", ")}.`
          : "No agent is ready for it. Run matka-cli setup, then matka-cli doctor.",
        ...detail,
      ].join("\n"),
    };
  });
}
