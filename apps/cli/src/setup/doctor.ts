import { adapters } from "@matka/adapters";
import { agentKindSchema } from "@matka/protocol";
import { access } from "node:fs/promises";
import { z } from "zod";
import { remoteLine } from "../commands/remote.ts";
import { logLine } from "../commands/logs.ts";
import { syncLine } from "../commands/sharing.ts";
import { linkLine } from "../commands/transport.ts";
import { DaemonError, type DaemonClient } from "../local/client.ts";
import { endpoint } from "../local/transport.ts";
import { detect, type SetupEnvironment, type Support } from "./agents.ts";
import { readCurrent } from "./changes.ts";
import { chooseWords, missingWords } from "./programs.ts";
import { countInstalled, isPlaced, parseSettings } from "./settings.ts";
import { readManifest } from "./setup.ts";

type Check = { ok: boolean; text: string };
const good = (text: string): Check => ({ ok: true, text });
const bad = (text: string): Check => ({ ok: false, text });

const versionNote = (support: Support, verified: string) => {
  switch (support.state) {
    case "missing":
      return "not found on PATH";
    case "ambiguous":
      return "several versions, so none is used";
    case "unsupported":
      return `${support.version ?? "unknown version"}, too old. ${verified} or later is needed`;
    case "newer":
      return `${support.version}, newer than the tested ${verified}`;
    case "verified":
      return `${support.version}, tested`;
  }
};

export async function daemonLine(client: DaemonClient, signal?: AbortSignal) {
  try {
    const { mode, sessions, tracked, sync, remote, logs, link } =
      await client.request(
        ...(["status", {}, { ...(signal ? { signal } : {}) }] as const),
      );
    const daemon = `Daemon: running${mode === "detached" ? " in the background" : ""}, ${String(sessions)} open ${sessions === 1 ? "session" : "sessions"} seen, ${String(tracked)} tracked.`;
    const text = [
      ...[daemon, linkLine(link), syncLine(sync)],
      ...[remoteLine(remote), logLine(logs)],
    ]
      .filter(Boolean)
      .join("\n");
    return sync.state === "paused" ||
      sync.blocked ||
      link.state === "refused" ||
      link.state === "outdated"
      ? bad(text)
      : good(text);
  } catch (error) {
    if (!(error instanceof DaemonError)) throw error;
    return error.code === "not_running"
      ? good("Daemon: not running. Run matka-cli daemon in another terminal.")
      : bad(
          "Daemon: something holds its socket but does not answer. Restart matka-cli daemon.",
        );
  }
}

/** Read-only. Reports what is set up, never what a session contains. */
export async function diagnose(
  environment: SetupEnvironment,
  client: DaemonClient,
  signal: AbortSignal,
): Promise<{ ok: boolean; lines: string[] }> {
  const checks: Check[] = [
    good(`Node ${process.versions.node}`),
    await daemonLine(client, signal),
    good(`Socket: ${endpoint(environment.matkaHome).socket}`),
  ];
  const { manifest } = await readManifest(environment);
  for (const agent of agentKindSchema.options) {
    const adapter = adapters[agent];
    const support = await detect(adapter, environment);
    checks.push(
      good(`${adapter.name}: ${versionNote(support, adapter.verifiedVersion)}`),
    );
    const why =
      support.state === "missing" ? missingWords(adapter, support) : undefined;
    if (why) checks.push(good(`  ${why}`));
    if (support.state === "ambiguous")
      checks.push(bad(`  ${chooseWords(adapter, support.candidates)}`));
    if ("others" in support)
      for (const { path } of support.others)
        checks.push(
          good(`  Also installed as ${path}, which Matka does not use.`),
        );
    const record = manifest.agents[agent];
    if (!record) {
      if (support.state !== "missing")
        checks.push(
          good("  Not set up. Preview with matka-cli setup --dry-run."),
        );
      continue;
    }
    const { text } = await readCurrent(record.settings);
    const { root, hooks, isOff } = parseSettings(
      ...[text, record.settings, adapter.hookFile.layout],
    );
    const installed = countInstalled(hooks, record.hooks);
    const count = `${String(installed)} of ${String(record.hooks.length)} hooks in ${record.settings}`;
    checks.push(
      installed === record.hooks.length
        ? good(`  ${count}`)
        : bad(`  ${count}. Some were edited or removed. Run setup to repair.`),
    );
    if (isOff) checks.push(bad(`  They are turned off in ${record.settings}.`));
    const { success: noneRun } = z
      .object({ hooksConfig: z.object({ enabled: z.literal(false) }) })
      .safeParse(root);
    if (noneRun)
      checks.push(bad("  hooksConfig.enabled is off, so no hook runs."));
    if (z.object({ disableAllHooks: z.literal(true) }).safeParse(root).success)
      checks.push(bad("  disableAllHooks is on, so no hook runs."));
    const words = JSON.stringify(record.hooks);
    const usable = await Promise.all(
      [environment.node, environment.entry].map((path) =>
        access(path).then(
          () => words.includes(JSON.stringify(path).slice(1, -1)),
          () => false,
        ),
      ),
    );
    if (usable.includes(false))
      checks.push(
        bad(
          "  The hooks use a different Node or Matka than this one. Run setup to update them.",
        ),
      );
    if (adapter.stateCommand) {
      const { state } = record;
      const isThere =
        state && isPlaced((await readCurrent(state.settings)).text, state);
      checks.push(
        isThere
          ? good(`  Sees when it waits for you, through ${state.key}`)
          : state
            ? bad(
                `  ${state.key} in ${state.settings} is not Matka's any more, so nothing shows when it waits for you. Run setup to repair.`,
              )
            : good(
                "  Does not see when it waits for you. See matka-cli setup.",
              ),
      );
    }
    if (record.skill) {
      const skill = await readCurrent(`${record.skill}/SKILL.md`);
      checks.push(
        skill.text === undefined
          ? bad(`  Skill missing from ${record.skill}. Run setup to repair.`)
          : good(`  Skill in ${record.skill}`),
      );
    }
    checks.push(...adapter.limitations.map((text_) => good(`  ${text_}`)));
  }
  return {
    ok: checks.every(({ ok }) => ok),
    lines: checks.map(({ ok, text }) =>
      ok ? text : text + "  ← needs attention",
    ),
  };
}
