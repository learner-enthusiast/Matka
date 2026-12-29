import { spawnSync } from "node:child_process";
import {
  existsSync,
  readdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { labRoot, sleep, until, type Bench, type Json } from "./bench.ts";
import { connectOutside, PORT } from "./cloud.ts";
import { Terminal } from "./interface.ts";
import type { Matka } from "./matka.ts";

const bridge = join(labRoot, "bridge");
const say = (name: string, value: unknown) => {
  const path = join(bridge, name);
  writeFileSync(`${path}.part`, JSON.stringify(value));
  renameSync(`${path}.part`, path);
};

/** Where the agents keep what they are set to. */
const settings = [
  ...[".claude.json", ".claude/settings.json", ".codex/config.toml"],
  ...[".copilot/config.json", ".copilot/settings.json"],
  ...[".gemini/settings.json", ".gemini/antigravity-cli/settings.json"],
  ...[".cursor/cli-config.json", ".config/cursor/cli-config.json"],
  ...[".grok/config.toml", ".grok/settings.json"],
];
/** The names of the settings that have this value, or a level of effort. */
function placesOf(text: string, wanted: string): string[] {
  const found: string[] = [];
  const isWanted = (at: string, value: string) =>
    value.includes(wanted) || /effort/iu.test(at);
  const walk = (value: unknown, at: string) => {
    if (typeof value === "string" && isWanted(at, value)) found.push(at);
    else if (value && typeof value === "object")
      for (const [key, one] of Object.entries(value)) walk(one, `${at}.${key}`);
  };
  try {
    walk(JSON.parse(text), "");
  } catch {
    for (const line of text.split("\n"))
      if (isWanted(line, line)) found.push(line.split("=")[0]?.trim() ?? "");
  }
  return found;
}
/** One conversation that a person has by hand, before Matka runs. */
export async function firstTime(options: {
  bench: Bench;
  matka: Matka;
  command: string;
  settleIn: (terminal: Terminal) => Promise<void>;
  prompt: string;
  reply: RegExp;
  quit: string;
  kept: () => string[];
}) {
  const { bench, matka, command, settleIn, prompt, reply, quit } = options;
  const terminal = new Terminal(matka, bench.project, "first");
  terminal.open();
  terminal.type(`${command}; echo EXIT=$?`);
  terminal.key("Enter");
  await settleIn(terminal);
  for (const [text, shown] of [
    [prompt, reply],
    [quit, /EXIT=\d+/u],
  ] as const) {
    terminal.type(text);
    await terminal.shows(text);
    // The agents treat keys that arrive all at once as pasted.
    await sleep(800);
    terminal.key("Enter");
    await terminal.shows(shown, 60_000);
    await sleep(1_000);
  }
  terminal.vanish();
  return options.kept()[0];
}

/**
 * A machine whose owner allows starting agents, and then does nothing. The
 * server outside, remote-lab.ts, starts, resumes and stops the real agent with
 * nothing but the calls of the dashboard.
 */
export async function remoteJourney({
  bench,
  matka,
  first,
}: {
  bench: Bench;
  matka: Matka;
  /**
   * What the person does once in this folder: trusts it. May return the ID of
   * a conversation that Matka never saw, since no daemon runs yet.
   */
  first: () => Promise<string | undefined>;
}): Promise<Json> {
  const unseen = await first();
  const network = connectOutside();
  await matka.login(`http://127.0.0.1:${String(PORT)}`, (code) => {
    writeFileSync(join(bridge, "code"), code);
  });
  const allow = ["launch", "allow", "--folder", bench.project, "--sessions"];
  const asked = matka.run(...allow);
  const allowed = matka.run(...allow, "--yes");
  if (allowed.code) throw new Error(allowed.text);
  await until("offer", () =>
    matka.run("launch", "status").text.includes("can be started here"),
  );
  say("ready.json", { unseen });
  const sockets = join(matka.home, ".matka/run/t");
  for (let n = 1; ; n++) {
    const path = join(bridge, `ask-${String(n)}.json`);
    while (!existsSync(path)) await sleep(50);
    const what = JSON.parse(readFileSync(path, "utf8")) as string;
    // What a person would see who attaches to it, by run.
    const screens = Object.fromEntries(
      readdirSync(sockets)
        .filter((name) => name !== "daemon")
        .map((name): [string, string] => [
          name,
          spawnSync(
            "tmux",
            ["-S", join(sockets, name), "capture-pane", "-p", "-J"],
            { encoding: "utf8" },
          ).stdout.trimEnd(),
        ])
        .filter(([, screen]) => screen),
    );
    say(`answer-${String(n)}.json`, {
      screens,
      sessions: matka.run("sessions").text,
      events: matka.run(
        "events",
        /[\da-f]{8}(?= {2})/u.exec(matka.run("sessions").text)?.[0] ?? "none",
      ).text,
      status: matka.run("launch", "status").text,
    });
    if (what === "done") break;
  }
  // A model that was chosen for one start must not become the usual one.
  const wanted = existsSync(join(bridge, "wanted"))
    ? readFileSync(join(bridge, "wanted"), "utf8")
    : undefined;
  const changedSettings = settings.flatMap((name) => {
    const path = join(matka.home, name);
    if (!wanted || !existsSync(path)) return [];
    return placesOf(readFileSync(path, "utf8"), wanted).map(
      (place) => `${name}: ${place}`,
    );
  });
  const forbidden = matka.run("launch", "forbid").code;
  const daemon = matka.run("daemon", "stop", "--yes").code;
  network.kill("SIGKILL");
  return {
    ...{ refusedWithoutYes: asked.code === 1, forbidden, daemon },
    ...(wanted ? { savedInSettings: changedSettings } : {}),
    ready: /Ready: [^\n]*/u.exec(allowed.text)?.[0],
  };
}
