import { createHash } from "node:crypto";
import { realpathSync } from "node:fs";
import { adapters } from "@matka/adapters";
import {
  agentKindSchema,
  launchModeSchema,
  type AgentKind,
  type LaunchAgent,
} from "@matka/protocol";
import { profileOf } from "../runtime/history.ts";
import { detect, type SetupEnvironment } from "../setup/agents.ts";
import { findProgram } from "../setup/programs.ts";
import { countInstalled, parseSettings } from "../setup/settings.ts";
import { readCurrent } from "../setup/changes.ts";
import { readManifest } from "../setup/setup.ts";

/** Whether every hook is there. Without them no session is ever recognized. */
async function hasHooks(agent: AgentKind, environment: SetupEnvironment) {
  const record = (await readManifest(environment)).manifest.agents[agent];
  if (!record) return false;
  const { text } = await readCurrent(record.settings);
  const { hooks, isOff } = parseSettings(
    ...[text, record.settings, adapters[agent].hookFile.layout],
  );
  return !isOff && countInstalled(hooks, record.hooks) === record.hooks.length;
}

/** What this agent can be asked to do here, as it is installed right now. */
export async function offerOf(
  agent: AgentKind,
  environment: SetupEnvironment,
): Promise<LaunchAgent> {
  const adapter = adapters[agent];
  const { named, resumesSilently, modes } = adapter.launch;
  const late = named === "first_prompt";
  const describe = (
    state: LaunchAgent["state"],
    version: string | null = null,
    target = "",
  ): LaunchAgent => ({
    ...{ agent, state, version },
    runtime: createHash("sha256")
      .update(
        JSON.stringify([
          ...[agent, target, version],
          profileOf(agent, environment) ?? "",
        ]),
      )
      .digest("hex")
      .slice(0, 16),
    needsPrompt: { start: late, resume: late || resumesSilently === true },
    modes: launchModeSchema.options.filter((mode) => modes[mode]),
    // Asked for apart, since that takes a while.
    models: null,
    efforts: [...(adapter.launch.effort?.levels ?? [])],
    savesModel: adapter.launch.savesModel === true,
  });
  try {
    const support = await detect(adapter, environment);
    if (support.state === "missing") return describe("missing");
    if (support.state === "ambiguous") return describe("ambiguous");
    const { version } = support;
    if (support.state === "unsupported")
      return describe("unsupported", version ?? null);
    const found = await findProgram(adapter, environment);
    if (found.state !== "found") return describe("missing");
    const target = realpathSync(found.program.path);
    return describe(
      (await hasHooks(agent, environment)) ? "ready" : "not_set_up",
      ...([version ?? null, target] as const),
    );
  } catch {
    // Its settings cannot be read, so its hooks cannot be relied on.
    return describe("not_set_up");
  }
}

export const offerAll = (environment: SetupEnvironment) =>
  Promise.all(
    agentKindSchema.options.map((agent) => offerOf(agent, environment)),
  );
