import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { sleep, until, type Bench, type Json } from "./bench.ts";
import { Terminal } from "./interface.ts";
import type { Matka } from "./matka.ts";

type Options = {
  bench: Bench;
  matka: Matka;
  agent: "claude" | "codex";
  /** Answers what the agent asks at its first start, as a person would. */
  settleIn: (terminal: Terminal) => Promise<void>;
  /** How the agent shows the reply of the scripted model. */
  reply: RegExp;
  words: { start: string; quit: string };
};
const cli = resolve(import.meta.dirname, "../../../apps/cli/dist/main.js");
const UNKNOWN = "0199a213-81c0-7800-8aa1-bbab2a035a53";

/**
 * One conversation of the real agent, resumed in each way that Matka knows.
 * Everything happens in the agent's own interface, in terminals of a person.
 */
export async function resumeRun(options: Options): Promise<Json> {
  const { bench, matka, agent, settleIn, reply, words } = options;
  // Not where the conversation belongs, so its own folder has to be found.
  const elsewhere = join(bench.root, "elsewhere");
  mkdirSync(elsewhere);
  let windows = 0;
  const open = (cwd: string, command: string) => {
    const terminal = new Terminal(matka, cwd, `w${String(++windows)}`);
    terminal.open();
    terminal.type(`${command}; echo EXIT=$?`);
    terminal.key("Enter");
    return terminal;
  };
  const enter = async (terminal: Terminal, text: string) => {
    terminal.type(text);
    await terminal.shows(text);
    // The agents treat keys that arrive all at once as pasted.
    await sleep(600);
    terminal.key("Enter");
  };
  const command = (...args: string[]) =>
    [process.execPath, cli, "resume", agent, ...args].join(" ");
  const resume = (...args: string[]) => matka.run("resume", agent, ...args);
  const row = (id: string) =>
    matka
      .run("sessions")
      .text.split("\n")
      .find((line) => line.includes(id.slice(-8))) ?? "not listed";
  const isTracked = (id: string) => / {2}tracked, /u.test(row(id));
  const runOf = (id: string) => /run ([\da-f]{8})/u.exec(row(id))?.[1];
  const sequence = (id: string) =>
    matka
      .run("events", id)
      .text.split("\n")
      .map((line) => Number(line.split("  ")[0]));
  const inOrder = (numbers: number[]) =>
    numbers.every((number, index) => number === index + 1);
  const histories = () =>
    readdirSync(
      join(matka.home, agent === "claude" ? ".claude/projects" : ".codex"),
      { recursive: true },
    )
      .map(String)
      .filter((name) => /[\da-f-]{36}\.jsonl$/u.test(name));
  const ready = (terminal: Terminal) =>
    terminal.shows(agent === "claude" ? /^❯/mu : /^› /mu);
  /** One more turn. Its answer is told from those that are shown already. */
  const turn = async (terminal: Terminal, id: string) => {
    await ready(terminal);
    await sleep(1_000);
    await enter(terminal, "LAB:plain");
    await sleep(500);
    await until("turn", () => row(id).includes("  idle  "));
    await terminal.shows(reply);
  };
  const quit = async (terminal: Terminal, id: string) => {
    await sleep(1_000);
    await enter(terminal, words.quit);
    const screen = await terminal.shows(/EXIT=\d+/u);
    terminal.vanish();
    // Codex only leaves its local server, which keeps the conversation for a
    // while and reports no end. Of its own runs, Matka sees the end itself.
    if (agent === "codex" && !row(id).includes("run ")) {
      await sleep(2_000);
      return screen;
    }
    await until("end", () => row(id).includes("  ended  "), 30_000).catch(
      (error: unknown) => {
        const text = `window ${String(windows)}: ${row(id)}\n${screen}`;
        throw new Error(`${String(error)}\n${text}`);
      },
    );
    return screen;
  };

  // A daemon in somebody's terminal, and an agent that Matka did not start.
  await matka.startDaemon();
  const first = open(bench.project, agent);
  await settleIn(first);
  await enter(first, "LAB:plain");
  await first.shows(reply);
  const [history = ""] = await until("history", () => {
    const found = histories();
    return found.length > 0 && found;
  });
  const id = /[\da-f-]{36}(?=\.jsonl$)/u.exec(history)?.[0] ?? "";
  await until("idle", () => row(id).includes("  idle  "));
  await sleep(1_000);
  await enter(first, words.start);
  await until("tracked", () => isTracked(id));
  await turn(first, id);
  const [whileOpen, daemonBusy] = [
    resume(id, "--detach"),
    matka.run("daemon", "status").text.split("\n")[0],
  ];
  await quit(first, id);
  const before = sequence(id).length;

  // Resumed with the agent's own command. It has to be chosen again.
  const own = open(
    bench.project,
    agent === "claude" ? `claude --resume ${id}` : `codex resume ${id}`,
  );
  await turn(own, id);
  const untracked = !isTracked(id);
  await sleep(1_000);
  await enter(own, words.start);
  await until("tracked again", () => isTracked(id));
  await turn(own, id);
  const afterOwn = sequence(id);
  await quit(own, id);

  // By hand, from another folder, still with the daemon of the terminal.
  const refused = [
    resume(UNKNOWN, "--detach"),
    matka.run("resume", agent === "claude" ? "codex" : "claude", id),
  ].map(({ code }) => code);
  const manual = open(elsewhere, command(id, "--manual"));
  await ready(manual);
  const second = open(elsewhere, command(id, "--manual"));
  const secondScreen = await second.shows(/EXIT=\d+/u);
  second.vanish();
  await turn(manual, id);
  const manualRow = row(id);
  const afterManual = sequence(id);
  const farewell = await quit(manual, id);

  // In Matka's own tmux, first in the background. That needs a daemon there.
  // The one in the terminal gives way, but not while it still tracks something.
  const lingers = isTracked(id) && row(id).includes("  idle  ");
  const givesWay = lingers ? resume(id, "--detach").code : 0;
  if (lingers) await matka.stopDaemon();
  const detached = resume(id, "--detach");
  const run = /run ([\da-f]{8})/u.exec(detached.text)?.[1] ?? "";
  const again = resume(id, "--detach");
  const attached = open(elsewhere, command(id));
  await turn(attached, id);
  const managedRow = row(id);
  const managedRun = runOf(id);
  attached.vanish();
  await sleep(1_000);
  const survives = runOf(id) === run;
  const back = open(elsewhere, command(id));
  await turn(back, id);
  await quit(back, id);
  // The same run once more, now directly in a terminal.
  const last = open(elsewhere, command(id));
  await turn(last, id);
  const lastRun = runOf(id);
  const afterManaged = sequence(id);
  // Closed with its window by nobody, killed with its run by the person.
  last.vanish();
  const stopped = matka.run("stop", run, "--yes").code;
  await until("end", () => row(id).includes("  ended  "), 30_000);

  await matka.stopDaemon();
  const daemon = matka.run("daemon", "stop", "--yes").code;
  const result = {
    whileOpen: [whileOpen.code, whileOpen.text.replaceAll(/\d{2,}/gu, "N")],
    daemonBusy: daemonBusy?.replace(/, .*/u, ""),
    ownCommand: { untracked, goesOn: afterOwn.length > before },
    refused,
    manual: {
      tracked: manualRow.includes("  tracked, "),
      hasRun: manualRow.includes("run "),
      goesOn: afterManual.length > afterOwn.length,
      second: /EXIT=(\d+)/u.exec(secondScreen)?.[1],
      saysTracked: farewell.replaceAll(/\s+/gu, " ").includes("was tracked"),
    },
    managed: {
      ...{ lingers, givesWay, started: detached.code },
      again: [again.code, again.text.includes("already open in run " + run)],
      tracked: managedRow.includes("  tracked, "),
      ...{ sameRun: managedRun === run && lastRun === run, survives, stopped },
    },
    inOrder: [afterOwn, afterManual, afterManaged].map(inOrder),
    // The agent has kept one conversation and made no copy of it.
    conversations: histories().length,
    daemon,
  };
  writeFileSync(join(bench.root, "resume.json"), JSON.stringify(result));
  return result;
}
