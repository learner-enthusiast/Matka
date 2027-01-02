import { execFile } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { sleep, type Bench, type HookRecord, type Json } from "./bench.ts";
import type { Matka } from "./matka.ts";

const cli = resolve(import.meta.dirname, "../../../apps/cli/dist/main.js");
/** What the scripted model does, and how many tools that takes. */
const works = { plain: 0, touch: 1, look: 1, fail: 1, test: 1 };
type Work = keyof typeof works;
/** Repeats itself with the same seed. */
const random = (seed: number) => () => {
  seed = (seed * 48_271) % 2_147_483_647;
  return seed / 2_147_483_647;
};
const typeOf: Record<string, string> = {
  ...{ UserPromptSubmit: "prompt.submitted", BeforeAgent: "prompt.submitted" },
  ...{ PreToolUse: "tool.started", BeforeTool: "tool.started" },
  ...{ PostToolUse: "tool.finished", AfterTool: "tool.finished" },
  ...{ Stop: "turn.completed", AfterAgent: "turn.completed" },
  SessionEnd: "session.ended",
};

type Options = {
  bench: Bench;
  matka: Matka;
  agent: string;
  /** Its own option to do what it is told without asking. */
  free: string;
  /** The IDs that the agent itself has kept. */
  kept: () => string[];
  sessionOf: (payload: Json | undefined) => string;
  seed: number;
  minutes: number;
  /** How many agents work at the same time. */
  parallel: number;
  /** The part that goes on with an earlier conversation. */
  resumed: number;
};

/**
 * Real processes of the agent, one after the other and side by side, each with
 * one prompt. About half are started with `matka-cli run`, which tracks them. The
 * others are started by hand or resumed, and nobody chose to track those.
 *
 * What the lab's own hooks heard is compared with what Matka kept.
 */
export async function manySessions(options: Options): Promise<Json> {
  const { bench, matka, agent, free, sessionOf, minutes } = options;
  const next = random(options.seed);
  const pick = <T>(from: readonly T[]) =>
    from[Math.floor(next() * from.length)] as T;
  const run = (program: string, args: string[]) =>
    new Promise<{ code: number; text: string }>((done) => {
      execFile(
        ...([program, args] as const),
        {
          ...{ env: matka.env, cwd: bench.project, timeout: 120_000 },
          maxBuffer: 16_000_000,
        },
        (error, stdout, stderr) => {
          const code = error ? Number(error.code ?? 1) : 0;
          // Some end without a word, so at least how that happened is kept.
          const end = error
            ? ` (${String(error.code)}, ${String(error.signal)})`
            : "";
          done({ code, text: (stdout + stderr).trim() + end });
        },
      ).stdin?.end();
    });
  const command = (...args: string[]) => run(process.execPath, [cli, ...args]);

  // The log grows for a long time, so only what is new is read.
  let position = 0;
  const heard = new Map<string, HookRecord[]>();
  const sessions = new Map<string, string>();
  const listen = () => {
    const text = readFileSync(join(bench.log, "hooks.jsonl"), "utf8");
    const end = text.lastIndexOf("\n") + 1;
    for (const line of text.slice(position, end).split("\n").filter(Boolean)) {
      const record = JSON.parse(line) as HookRecord;
      if (record.kind !== "start") continue;
      const id = sessionOf(record.payload);
      heard.set(id, [...(heard.get(id) ?? []), record]);
      const prompt = /LAB:\w+ (n\d+)/u.exec(
        String(record.payload?.["prompt"]),
      )?.[1];
      if (prompt) sessions.set(prompt, id);
    }
    position = end;
  };
  const wait = async <T>(what: string, read: () => T | undefined | false) => {
    for (const deadline = Date.now() + 90_000; ;) {
      listen();
      const value = read();
      if (value) return value;
      if (Date.now() > deadline) throw new Error("Timed out: " + what);
      await sleep(150);
    }
  };

  const counts = {
    processes: 0,
    tracked: 0,
    byHand: 0,
    resumed: 0,
    lostByAgent: 0,
  };
  const failures: string[] = [];
  const delays: number[] = [];
  const doneBefore: string[] = [];
  let hooks = 0;
  let number = 0;

  const one = async () => {
    const mark = `n${String(++number)}`;
    const work = pick(Object.keys(works) as Work[]);
    const old = next() < options.resumed ? doneBefore.pop() : undefined;
    const isRun = !old && next() < 0.6;
    const words = `LAB:${work} ${mark}`;
    const args = [free, "-p", words];
    const began = Date.now();
    const result = isRun
      ? await command("run", agent, "--detach", ...args)
      : await run(agent, [...(old ? ["--resume", old] : []), ...args]);
    const what = `${mark} ${work}${isRun ? " run" : old ? " resumed" : ""}`;
    // Then nobody could resume it, with Matka or without.
    if (old && result.code && !options.kept().includes(old)) {
      counts.lostByAgent++;
      return;
    }
    if (result.code) {
      listen();
      const hooks = (old ? (heard.get(old) ?? []) : []).slice(-8);
      const last = hooks.map(
        ({ label, at }) => `${label} ${String(at - began)}`,
      );
      throw new Error(
        `${what}: ${result.text.slice(0, 400)} after ${String(Date.now() - began)} ms. ${last.join()}`,
      );
    }
    const id = await wait(`${what}: the prompt`, () => sessions.get(mark));
    if (old && old !== id) throw new Error(`${what}: another conversation`);
    // Its own, from this prompt until the first report of its end.
    const mine = await wait(`${what}: the end`, () => {
      const all = heard.get(id) ?? [];
      const from = all.findIndex(({ payload }) =>
        String(payload?.["prompt"]).endsWith(mark),
      );
      const end = all.findIndex(
        ({ label }, index) => index > from && label === "SessionEnd",
      );
      return from >= 0 && end > 0 && all.slice(from, end + 1);
    });
    delays.push(Date.now() - began);
    const expected = mine.flatMap(({ label }) => typeOf[label] ?? []);
    const tools = expected.filter((type) => type === "tool.started").length;
    if (tools !== works[work])
      throw new Error(`${what}: ${String(tools)} tools, ${expected.join()}`);
    // The last hook may still be on its way.
    let kept = { code: 0, text: "" };
    const types = () =>
      kept.text.split("\n").map((line) => line.split("  ")[2]?.split(" ")[0]);
    for (let tries = 0; tries < 20; tries++) {
      kept = await command("events", id);
      if (!isRun || types().length >= expected.length) break;
      await sleep(250);
    }
    if (!isRun && !kept.code)
      throw new Error(`${what}: tracked, although nobody chose it`);
    if (isRun && types().join() !== expected.join())
      throw new Error(
        `${what}: heard ${expected.join()}, kept ${kept.text.slice(0, 600)}`,
      );
    hooks += mine.length;
    counts.processes++;
    if (isRun) counts.tracked++;
    else if (old) counts.resumed++;
    else counts.byHand++;
    doneBefore.push(id);
  };

  const until = Date.now() + minutes * 60_000;
  const progress = setInterval(() => {
    const seconds = Math.round((until - Date.now()) / 1_000);
    console.log(JSON.stringify({ ...counts, seconds, failures }));
  }, 60_000);
  await Promise.all(
    Array.from({ length: options.parallel }, async () => {
      while (Date.now() < until && failures.length < 10)
        await one().catch((error: unknown) => {
          failures.push(String(error));
        });
    }),
  );
  clearInterval(progress);
  // Matka keeps no words of a prompt. Its copies of the terminal are apart.
  const home = join(matka.home, ".matka");
  const withWords = readdirSync(home, { recursive: true })
    .map(String)
    .filter((name) => !name.startsWith("logs.db") && !name.includes("sock"))
    .filter((name) => statSync(join(home, name)).isFile())
    .filter((name) => readFileSync(join(home, name)).includes("LAB:"));
  delays.sort((a, b) => a - b);
  const result = {
    ...{ ...counts, conversations: heard.size, hooks, withWords },
    medianMs: delays[delays.length >> 1],
  };
  if (failures.length || withWords.length)
    return { ...result, failed: failures.join("\n") || "Words were kept" };
  return result;
}
