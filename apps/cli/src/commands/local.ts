import type { AgentKind, DaemonMode } from "@matka/protocol";
import { defaultDirectory } from "../local/files.ts";
import { startDaemon } from "../local/daemon.ts";
import { systemEnvironment } from "../setup/agents.ts";
import { diagnose } from "../setup/doctor.ts";
import { applyPlan, planSetup, planUninstall } from "../setup/setup.ts";
import type { Context } from "./registry.ts";
import { daemonClient, guarded } from "./sessions.ts";

export const runDaemon = (
  options: { keepProjectNames: boolean; mode: DaemonMode },
  context: Context,
) =>
  guarded(async () => {
    const daemon = await startDaemon({
      home: defaultDirectory(),
      ...options,
    });
    context.notify?.(
      `Listening on ${daemon.socket}. Nothing is tracked until you choose a session. Ctrl+C stops.`,
    );
    const stop = () => void daemon.close();
    context.signal.addEventListener("abort", stop, { once: true });
    if (context.signal.aborted) stop();
    const ending = await daemon.closed;
    if (ending === "displaced")
      return {
        code: 1,
        message: "The daemon stopped because its socket was removed.",
      };
    if (ending === "replaced")
      return {
        ...{ code: 0, stopped: true },
        message: "The daemon moved to the background.",
      };
    return { code: 0, message: "The daemon stopped.", stopped: true };
  });

export type SetupOptions = { agent?: AgentKind; dryRun?: boolean };
export function parseSetup(args: readonly string[], allowDryRun: boolean) {
  const options: SetupOptions = {};
  for (let index = 0; index < args.length; index++) {
    const value = args[index + 1];
    if (args[index] === "--dry-run" && allowDryRun && !options.dryRun)
      options.dryRun = true;
    else if (
      args[index] === "--agent" &&
      !options.agent &&
      (value === "claude" || value === "codex")
    ) {
      options.agent = value === "claude" ? "claude_code" : "codex";
      index++;
    } else return undefined;
  }
  return options;
}

const nextSteps: Record<AgentKind, string> = {
  claude_code: "Claude Code: open a session and type /matka start to track it.",
  codex:
    "Codex: open /hooks, review the Matka hooks and trust them. Then type $matka start in a session.",
};

const backupLine = (backups: string[]) =>
  backups.length ? [`Previous versions: ${backups.join(", ")}`] : [];

export const setup = (options: SetupOptions, context: Context) =>
  guarded(async () => {
    const environment = context.setup ?? systemEnvironment();
    const plan = await planSetup(environment, options.agent);
    if (!plan.agents.length)
      return {
        code: 1,
        message: [...plan.lines, "Nothing was changed."].join("\n"),
      };
    if (options.dryRun)
      return {
        code: 0,
        kind: "info",
        message: [
          ...plan.lines,
          "This was a preview. Nothing was changed.",
        ].join("\n"),
      };
    const { backups } = await applyPlan(plan, environment);
    return {
      code: 0,
      kind: "success",
      message: [
        ...plan.lines,
        ...backupLine(backups),
        "Tracking stays off until you start it for a session.",
        ...plan.agents.map((agent) => nextSteps[agent]),
        "Keep matka daemon running in a terminal, or run matka --detach.",
      ].join("\n"),
    };
  });

export const uninstall = (options: SetupOptions, context: Context) =>
  guarded(async () => {
    const environment = context.setup ?? systemEnvironment();
    const plan = await planUninstall(environment, options.agent);
    const { backups } = await applyPlan(plan, environment);
    return {
      code: 0,
      kind: plan.changes.length ? "success" : "info",
      message: plan.lines.length
        ? [...plan.lines, ...backupLine(backups)].join("\n")
        : "Matka is not set up for any agent.",
    };
  });

export const doctor = (context: Context) =>
  guarded(async () => {
    const { ok, lines } = await diagnose(
      context.setup ?? systemEnvironment(),
      daemonClient(context),
      context.signal,
    );
    return {
      code: ok ? 0 : 1,
      kind: ok ? "result" : "warning",
      message: [`Matka ${context.version}`, ...lines].join("\n"),
    };
  });
