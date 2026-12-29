import { lineage, understood } from "./lineage.ts";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import {
  Bench,
  firstPayloads,
  runLab,
  sleep,
  until,
  type HookRecord,
  type Json,
} from "./bench.ts";
import { cloudJourney } from "./cloud.ts";
import { manySessions } from "./many.ts";
import { Terminal } from "./interface.ts";
import { Matka } from "./matka.ts";
import { startModel, type Step } from "./model.ts";
import { remoteJourney } from "./remote.ts";
import { resumeRun } from "./resume.ts";

/**
 * The agents that Matka can only follow: found, started, resumed and tracked,
 * but not answered. Each runs in its own interface, in terminals of a person.
 * Copilot and Gemini talk to a scripted model. Cursor and Grok cannot, so they
 * use the person's sign-in and real models, with a few tiny prompts.
 */
type Guest = {
  /** Prompts for a turn without a tool, and for one that has to be allowed. */
  prompts: { plain: string; touch: string; fail: string };
  /** Its answers to the two. */
  replies: { plain: RegExp; touch: RegExp };
  /** Files and variables that it needs in a home of its own. */
  prepare: (home: string) => NodeJS.ProcessEnv;
  /** The model's part, where it is scripted. */
  shell?: (command: string) => Step;
  command: string;
  settleIn: (terminal: Terminal) => Promise<void>;
  ready: RegExp;
  /** The question whether a command may run, and the key for yes. */
  question: RegExp;
  allow: string;
  /** Hooks that Matka does not install, for the record of what they send. */
  further: string[];
  own: (id: string) => string;
  kept: (home: string) => string[];
  quit: string;
  /** Begins another session in the same window. */
  fresh: string;
  leave?: (terminal: Terminal) => Promise<void>;
  dismiss?: (terminal: Terminal) => Promise<void>;
  survey?: RegExp;
  /** Shown when Matka answered a command of its own. */
  shown?: RegExp;
  /** The hooks that setup wrote, and the name under which they stand. */
  hooks: { file: string; key: string };
};
const write = (path: string, value: unknown) => {
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(
    path,
    typeof value === "string" ? value : JSON.stringify(value),
    {
      mode: 0o600,
    },
  );
};
const signIn = (name: string) =>
  readFileSync(join(process.env["HOME"] ?? "", `sign-in/${name}.json`), "utf8");
const folders = (path: string) => (existsSync(path) ? readdirSync(path) : []);
const real = {
  plain:
    "Use no tools. Answer with nothing but the word pineapple in capitals.",
  touch:
    "Run this shell command once: curl -s http://127.0.0.1:9/x -o made.txt; touch made.txt   Then answer with nothing but the word finished in capitals.",
  fail: "Run this shell command once and nothing else: ls missing-file   Then answer with the word over.",
};
const realReplies = { plain: /PINEAPPLE/u, touch: /FINISHED/u };
const scripted = {
  ...{ plain: "LAB:plain", touch: "LAB:touch", fail: "LAB:fail" },
};
/** For the question about trust, which each of them asks once for a folder. */
const enterAt = (question: RegExp) => async (terminal: Terminal) => {
  await terminal.shows(question, 60_000);
  // They ignore keys while they are still drawing.
  await sleep(2_000);
  terminal.key("Enter");
};

const guests: Record<string, Guest> = {
  copilot: {
    hooks: { file: ".copilot/hooks/matka.json", key: "hooks" },
    prompts: scripted,
    replies: { plain: /● ok/u, touch: /● done/u },
    prepare: (home) => {
      mkdirSync(join(home, ".cache/copilot"), { recursive: true });
      const updates = ".cache/copilot/pkg";
      symlinkSync(
        join(process.env["HOME"] ?? "", updates),
        join(home, updates),
      );
      return {
        ...{ COPILOT_OFFLINE: "true", COPILOT_MODEL: "claude-sonnet-4.5" },
        ...{ COPILOT_PROVIDER_TYPE: "anthropic" },
        COPILOT_PROVIDER_API_KEY: "made-up",
      };
    },
    shell: (command) => ({
      ...{ tool: "bash", input: { command, description: "Lab step" } },
    }),
    command: "copilot",
    settleIn: async (terminal) => {
      await terminal.shows(/❯ 1\. Yes/u, 60_000);
      await sleep(2_000);
      // Also for later sessions. The first answer is only for this one.
      terminal.key("Down");
      await terminal.shows(/❯ 2\. Yes, and remember/u);
      terminal.key("Enter");
      await sleep(2_000);
    },
    ready: /^\s?❯(?! 1\.)/mu,
    ...{ question: /❯ 1\. Yes/u, allow: "Enter" },
    further: ["PermissionRequest", "SubagentStart"],
    own: (id) => `copilot --resume ${id}`,
    // It makes a folder at every start, also when nothing is said.
    kept: (home) => {
      const root = join(home, ".copilot/session-state");
      return folders(root).filter((id) =>
        existsSync(join(root, id, "events.jsonl")),
      );
    },
    ...{ quit: "/exit", fresh: "/new", shown: /now tracking/u },
  },
  gemini: {
    hooks: { file: ".gemini/settings.json", key: "hooks" },
    prompts: scripted,
    replies: { plain: /✦ ok/u, touch: /✦ done/u },
    prepare: (home) => {
      write(join(home, ".gemini/settings.json"), {
        security: { auth: { selectedType: "gemini-api-key" } },
      });
      return { GEMINI_API_KEY: "made-up", GEMINI_MODEL: "gemini-2.5-flash" };
    },
    shell: (command) => ({
      tool: "run_shell_command",
      input: { command, description: "Lab step" },
    }),
    command: "gemini",
    settleIn: async (terminal) => {
      await enterAt(/● 1\. Trust folder/u)(terminal);
      await sleep(4_000);
      await terminal.shows(/[>*]\s+Type your message/u, 60_000);
    },
    ready: /[>*]\s+Type your message/u,
    ...{ question: /● 1\. Allow once/u, allow: "Enter" },
    further: ["PreCompress"],
    own: (id) => `gemini --resume ${id}`,
    kept: (home) => {
      const root = join(home, ".gemini/tmp");
      return readdirSync(root, { recursive: true }).flatMap((name) => {
        if (!/session-.+\.jsonl$/u.test(String(name))) return [];
        // It deletes some of them by itself, also between these two lines.
        const file = join(root, String(name));
        const text = existsSync(file) ? readFileSync(file, "utf8") : "";
        const [head = ""] = text.split("\n", 1);
        const id = /"sessionId":"([\da-f-]{36})"/u.exec(head)?.[1];
        return id ? [id] : [];
      });
    },
    ...{ quit: "/quit", fresh: "/clear", shown: /now tracking/u },
  },
  cursor: {
    hooks: { file: ".cursor/hooks.json", key: "hooks" },
    ...{ prompts: real, replies: realReplies },
    prepare: (home) => {
      write(join(home, ".config/cursor/auth.json"), signIn("cursor"));
      return {};
    },
    command: "cursor-agent",
    settleIn: async (terminal) => {
      await terminal.shows(/Trust this workspace/u, 60_000);
      await sleep(2_000);
      terminal.key("a");
      await terminal.shows(/→ (?:Plan|Add a follow-up)/u, 60_000);
    },
    ready: /→ (?:Plan|Add a follow-up)/u,
    ...{ question: /Run \(once\) \(y\)/u, allow: "y" },
    further: ["beforeShellExecution", "afterShellExecution", "subagentStart"],
    own: (id) => `cursor-agent --resume ${id}`,
    kept: (home) => {
      const root = join(home, ".cursor/chats");
      return folders(root).flatMap((one) => folders(join(root, one)));
    },
    ...{ quit: "", fresh: "/new-chat" },
    leave: async (terminal) => {
      terminal.key("C-c");
      await sleep(500);
      terminal.key("C-c");
    },
  },
  grok: {
    hooks: { file: ".grok/hooks/matka.json", key: "hooks" },
    ...{ prompts: real, replies: realReplies },
    prepare: (home) => {
      write(join(home, ".grok/auth.json"), signIn("grok"));
      return {};
    },
    command: "grok --permission-mode default",
    settleIn: async (terminal) => {
      await enterAt(/Do you trust the contents/u)(terminal);
      await terminal.shows(/│ ❯/u, 60_000);
    },
    ready: /│ ❯/u,
    ...{ question: /\(●\) Yes, proceed/u, allow: "Enter" },
    further: ["PermissionRequest", "SubagentStart", "SubagentStop"],
    own: (id) => `grok --resume ${id}`,
    kept: (home) => folders(join(home, ".grok/agent-host/sessions")),
    ...{ quit: "/quit", fresh: "/new" },
    dismiss: async (terminal) => {
      await terminal.shows(/3 \(.\) Discard/u);
      await sleep(1_000);
      terminal.key("3");
      await sleep(1_000);
      if (/Discard/u.test(terminal.screen())) terminal.key("Enter");
      await sleep(1_000);
    },
    shown: /now tracking/u,
  },
  agy: {
    hooks: { file: ".gemini/config/hooks.json", key: "matka" },
    ...{ prompts: real, replies: realReplies },
    prepare: (home) => {
      // The person did its first steps. Its sign-in stays in their keyring.
      const done = ".gemini/antigravity-cli/cache/onboarding.json";
      write(join(home, done), signIn("agy"));
      write(join(home, ".gemini/antigravity-unified-session"), "");
      return {};
    },
    command: "agy",
    settleIn: async (terminal) => {
      await enterAt(/> Yes, I trust this folder/u)(terminal);
      await terminal.shows(/^>\s*$/mu, 60_000);
      await sleep(2_000);
    },
    ready: /^>\s*$/mu,
    ...{ question: /> 1\. Yes, run command/u, allow: "Enter" },
    further: ["PostInvocation"],
    own: (id) => `agy --conversation ${id}`,
    kept: (home) =>
      folders(join(home, ".gemini/antigravity-cli/conversations")).flatMap(
        (name) => /^([\da-f-]{36})\.db$/u.exec(name)?.[1] ?? [],
      ),
    ...{ quit: "/exit", fresh: "/clear", shown: /now tracking/u },
    survey: /\[0\] Skip/u,
  },
};
const agent = process.env["LAB_AGENT"] ?? "";
const guest = guests[agent];
if (!guest) throw new Error("Start the lab with lab/launch.ts");
const { prompts, replies, ready, question, allow, hooks: hookPlace } = guest;

const model = await startModel(({ marker, results, tools }) => {
  if (!tools.length) return { text: "title" };
  if (results) return { text: "done" };
  if (marker === "touch" && guest.shell) return guest.shell("touch made.txt");
  if (marker === "fail" && guest.shell) return guest.shell("ls missing-file");
  const further = {
    look: "cat notes.txt",
    write: "printf synthetic > made.txt",
    test: `${process.execPath} --test sample.test.mjs`,
  }[marker ?? ""];
  if (further && guest.shell) return guest.shell(further);
  if (marker === "task" || marker === "family")
    return {
      tool: "task",
      input: {
        ...{ description: "Lab", name: "lab" },
        prompt: marker === "family" ? "LAB:task" : "LAB:plain",
        agent_type: "general-purpose",
      },
    };
  return { text: "ok" };
});
/** The same steps for a real model. */
/** Runs no hook when it asks, so Matka has to find out. */
const isSilent = ["cursor", "agy"].includes(agent);
const inWords = (text: string) => {
  const [step = "", file = ""] = text.replace("LAB:", "").split(" ");
  return step === "plain"
    ? prompts.plain
    : step === "look"
      ? `Run this shell command once and nothing else: ${isSilent ? "sleep 7; " : ""}cat ${file}   Then answer with nothing but the word over.`
      : text;
};
const sessionOf = (payload: Json | undefined) =>
  String(
    payload?.["session_id"] ??
      payload?.["sessionId"] ??
      payload?.["conversationId"],
  );
const collected: HookRecord[] = [];

/** The agent in a home of its own, in which Matka was set up. */
function start() {
  const bench = new Bench();
  const home = join(bench.root, "home");
  // Before setup, which has to leave all of it as it was.
  const env = {
    ...guest?.prepare(home),
    ...{ COPILOT_PROVIDER_BASE_URL: model.url },
    GOOGLE_GEMINI_BASE_URL: model.url,
  };
  const matka = new Matka(bench, agent);
  Object.assign(matka.env, env);
  let windows = 0;
  const open = (line: string) => {
    const terminal = new Terminal(
      matka,
      bench.project,
      `g${String(++windows)}`,
    );
    terminal.open();
    terminal.type(`${line}; echo EXIT=$?`);
    terminal.key("Enter");
    return terminal;
  };
  const rows = () => {
    const { code, text } = matka.run("sessions");
    return code
      ? []
      : text.split("\n").filter((line) => /[\da-f]{8} /u.test(line));
  };
  return { bench, matka, home, open, rows };
}
const enter = async (terminal: Terminal, text: string) => {
  terminal.type(text);
  // They treat keys that arrive all at once as pasted.
  await sleep(1_000);
  terminal.key("Enter");
};
const quit = async (terminal: Terminal) => {
  await sleep(1_000);
  if (guest.leave) await guest.leave(terminal);
  else await enter(terminal, guest.quit);
  await terminal.shows(/EXIT=\d+/u, 30_000);
  terminal.vanish();
};
/** Allows one command, once its question is on the screen. */
const touch = async (terminal: Terminal, whileAsked = () => "") => {
  await enter(terminal, prompts.touch);
  await terminal.shows(question, 90_000);
  await sleep(1_500);
  // Matka needs a few seconds to notice that a command does not start.
  if (agent === "cursor") await sleep(4_000);
  const seen = whileAsked();
  terminal.key(allow);
  await terminal.shows(replies.touch, 90_000);
  return seen;
};
const words = (line: string | undefined) =>
  line?.split("  ").slice(1, 3).join(", ") ?? "not listed";

/** The lab's own copy of what Matka installed for an event. */
const copyOf = (bench: Bench, event: string, entry: unknown) => {
  const sample = JSON.stringify(entry);
  const command = /"command":"((?:[^"\\]|\\.)*)"/u.exec(sample)?.[1] ?? "";
  const call = bench.hook(event).map((one) => `'${one}'`);
  return JSON.parse(sample.replace(command, call.join(" "))) as unknown;
};
const readHooks = (home: string) => {
  const { file, key } = hookPlace;
  const path = join(home, file);
  const settings = JSON.parse(readFileSync(path, "utf8")) as Json;
  return { path, settings, hooks: settings[key] as Record<string, unknown[]> };
};
/** The lab's own hooks beside those of Matka, which stay as they are. */
function listenToo(bench: Bench, home: string) {
  const { path, settings, hooks } = readHooks(home);
  const { file, key } = hookPlace;
  const mine = Object.entries(hooks).map(
    ([event, [entry]]) => [event, copyOf(bench, event, entry)] as const,
  );
  const alone = Object.fromEntries(mine.map(([event, one]) => [event, [one]]));
  // Two of them read every file in a folder, one everything in its file.
  if (file.endsWith("/matka.json"))
    write(join(path, "../lab.json"), { ...settings, [key]: alone });
  else if (key === "matka") write(path, { ...settings, lab: alone });
  else
    write(path, {
      ...settings,
      [key]: Object.fromEntries(
        mine.map(([event, one]) => [event, [...(hooks[event] ?? []), one]]),
      ),
    });
}

/** For those that run no hook when they ask or when a person stops them. */
const askingInSilence = {
  /** What Matka shows while a person allows, refuses and interrupts. */
  async asking() {
    const { bench, home, matka, open, rows } = start();
    listenToo(bench, home);
    await matka.startDaemon();
    const terminal = open(guest.command);
    await guest.settleIn(terminal);
    await enter(terminal, prompts.plain);
    await terminal.shows(replies.plain, 90_000);
    await until("found", () => rows().length);
    const id = /[\da-f]{8}(?=  )/u.exec(rows()[0] ?? "")?.[0] ?? "";
    matka.run("track", id);
    const status = () =>
      /  (idle|working|waiting for you|interrupted|failed|ended)  /u.exec(
        rows().find((line) => line.includes(id)) ?? "",
      )?.[1] ?? "unknown";
    const became = async (...wanted: string[]) => {
      const began = Date.now();
      const found = await until(
        wanted.join(" or "),
        () => wanted.includes(status()) && status(),
        20_000,
      ).catch((error: unknown) => {
        throw new Error(
          `${String(error)}, not ${status()}. ${matka.events(id).join()}\n${bench.sequence().join()}\n${terminal.screen()}`,
        );
      });
      return { found, afterMs: Date.now() - began };
    };
    await became("idle");
    const long = (word: string) =>
      `Run this shell command once: sleep 7; touch made.txt   Then answer with nothing but the word ${word} in capitals. If I skip it, never try it again and answer with the word over.`;
    // One that needs no answer later on, and one that does.
    await enter(terminal, long("finished"));
    await terminal.shows(question, 90_000);
    const asked = await became("waiting for you");
    await sleep(5_000);
    const still = status();
    terminal.key(allow);
    const allowed = await became("working");
    await terminal.shows(replies.touch, 90_000);
    const done = await became("idle");
    await sleep(2_000);
    await enter(terminal, long("ready"));
    await terminal.shows(question, 90_000);
    const askedAgain = await became("waiting for you");
    terminal.key("Escape");
    await sleep(1_000);
    // Cursor asks what to do instead. An empty answer skips that.
    if (agent === "cursor") terminal.key("Enter");
    const refused = await became("interrupted", "idle");
    await sleep(2_000);
    await enter(
      terminal,
      "Use no tools. Count from one to three hundred in words, one on each line.",
    );
    await became("working");
    await sleep(4_000);
    terminal.key(agent === "cursor" ? "C-c" : "Escape");
    const stopped = await became("interrupted");
    const events = matka.events(id);
    terminal.vanish();
    await matka.stopDaemon();
    return {
      ...{ asked, still, allowed, done, askedAgain, refused, stopped },
      events,
    };
  },
};

await runLab(
  {
    ...(isSilent ? askingInSilence : {}),
    /** What the hooks send, seen through the settings that setup wrote. */
    async payloads() {
      const { bench, home, open } = start();
      const { path, settings, hooks } = readHooks(home);
      const [shape] = hooks["Stop"] ?? Object.values(hooks)[0] ?? [];
      if (agent === "agy") {
        const call = bench.hook("title").map((one) => `'${one}'`);
        write(join(home, ".gemini/antigravity-cli/settings.json"), {
          title: { type: "command", command: call.join(" ") },
        });
      }
      const listening = [
        ...Object.entries(hooks).map(([event, [entry]]) => [event, entry]),
        ...guest.further.map((event) => [event, shape]),
      ].map(([event, entry]) => [event, [copyOf(bench, String(event), entry)]]);
      write(path, {
        ...settings,
        [hookPlace.key]: Object.fromEntries(listening) as Json,
      });
      const terminal = open(guest.command);
      await guest.settleIn(terminal);
      await touch(terminal);
      for (const prompt of [
        prompts.fail,
        ...(agent === "copilot" ? ["LAB:task"] : []),
      ]) {
        // The one before is shown a moment before it is reported.
        await sleep(3_000);
        const turns = bench.hooks().length;
        await enter(terminal, prompt);
        await until("another turn", () => {
          // Some ask also before they only read something.
          if (question.test(terminal.screen())) terminal.key(allow);
          return bench
            .hooks()
            .slice(turns)
            .some(({ label }) =>
              ["Stop", "stop", "AfterAgent"].includes(label),
            );
        });
        await sleep(3_000);
      }
      await quit(terminal);
      collected.push(...bench.hooks());
      return { events: [...new Set(bench.sequence())].sort() };
    },

    ...(agent === "copilot"
      ? {
          /** A child with a child of its own. */
          async childLineage() {
            const { bench, home, open } = start();
            const { path, settings, hooks } = readHooks(home);
            const [shape] = hooks["Stop"] ?? [];
            const events = [...Object.keys(hooks), "SubagentStart"];
            write(path, {
              ...settings,
              [hookPlace.key]: Object.fromEntries(
                events.map((event) => [event, [copyOf(bench, event, shape)]]),
              ),
            });
            const terminal = open(guest.command);
            await guest.settleIn(terminal);
            await enter(terminal, "LAB:family");
            await terminal.shows(/● done/u);
            await sleep(3_000);
            await quit(terminal);
            return {
              rows: lineage(bench.hooks()) as unknown as Json,
              shown: understood("copilot", bench.hooks()),
            };
          },
        }
      : {}),
    /** Two sessions in one folder, of which a person tracks one. */
    async tracking() {
      const { matka, open, rows } = start();
      await matka.startDaemon();
      const one = open(guest.command);
      await guest.settleIn(one);
      await enter(one, prompts.plain);
      await one.shows(replies.plain, 90_000);
      const first = await until(
        "the first",
        () => rows().length === 1 && rows(),
      );
      const id = /[\da-f]{8}(?=  )/u.exec(first[0] ?? "")?.[0] ?? "";
      const row = () => rows().find((line) => line.includes(id));
      await until("idle", () => row()?.includes("  idle  "));
      const discovered = words(row());
      const other = open(guest.command);
      // The folder is trusted by now.
      await other.shows(ready, 60_000);
      await sleep(3_000);
      await enter(other, prompts.plain);
      await other.shows(replies.plain, 90_000);
      await until("the other", () => rows().length === 2);

      await enter(one, "$matka start");
      await until("tracked", () => row()?.includes("  tracked, "));
      const said = guest.shown
        ? guest.shown.test(await one.shows(guest.shown))
        : "not shown";
      await guest.dismiss?.(one);
      const asked = await touch(one, () => words(row()));
      await until("idle again", () => row()?.includes("  idle  "));
      const events = matka.events(id);
      const second = words(rows().find((line) => !line.includes(id)));
      await quit(one);
      await until("the end", () => row()?.includes("  ended  "));
      const survivor = words(rows().find((line) => !line.includes(id)));
      await quit(other);
      const end = words(row());
      await matka.stopDaemon();
      return {
        ...{ discovered, said, asked: asked.replace(/\d+ event/u, "N event") },
        ...{ events, second, survivor, end },
      };
    },

    /** Started by Matka, left, opened again and stopped. */
    async managed() {
      const { matka, home, open, rows } = start();
      const args = guest.command.split(" ").slice(1);
      const begun = matka.run(
        ...(["run", agent, "--detach", "--keep-output"] as const),
        ...args,
      );
      const run = /run ([\da-f]{8})/u.exec(begun.text)?.[1] ?? "";
      const cli = join(import.meta.dirname, "../../../apps/cli/dist/main.js");
      const attach = () => open(`${process.execPath} ${cli} attach ${run}`);
      const row = () => rows().find((line) => line.includes(`run ${run}`));
      const terminal = attach();
      await guest.settleIn(terminal);
      await enter(terminal, prompts.plain);
      await terminal.shows(replies.plain, 90_000);
      const tracked = words(
        await until("tracked", () => {
          const line = row();
          return line?.includes("  idle  tracked, ") && line;
        }),
      );
      terminal.vanish();
      await sleep(1_000);
      const survives = row() !== undefined;
      const back = attach();
      await back.shows(replies.plain);
      const kept = matka.run("logs", run);
      const upload = matka.run("logs", run, "upload", "--yes");
      const nowhere = [
        ["resume", agent, "0199a213-81c0-7800-8aa1-bbab2a035a53", "--detach"],
        ["resume", agent, "latest"],
        ["run", agent, "--detach", "--no-such-option-of-matka"],
      ].map((line) => matka.run(...line).code);
      const stopped = matka.run("stop", run, "--yes").code;
      await until("the end", () =>
        rows().some((line) => line.includes("  ended  ")),
      );
      return {
        ...{ begun: begun.code, tracked, survives, stopped, nowhere },
        keptOutput: replies.plain.test(kept.text),
        upload: [upload.code, upload.text],
        conversations: guest.kept(home).length,
        daemon: matka.run("daemon", "stop", "--yes").code,
      };
    },

    /** Another session in the window of a run, which must not mix them up. */
    async switching() {
      const { matka, open, rows } = start();
      const begun = matka.run(
        ...(["run", agent, "--detach"] as const),
        ...guest.command.split(" ").slice(1),
      );
      const run = /run ([\da-f]{8})/u.exec(begun.text)?.[1] ?? "";
      const cli = join(import.meta.dirname, "../../../apps/cli/dist/main.js");
      const terminal = open(`${process.execPath} ${cli} attach ${run}`);
      await guest.settleIn(terminal);
      await enter(terminal, prompts.plain);
      await terminal.shows(replies.plain, 90_000);
      const idOf = (line: string) => /[\da-f]{8}(?=  )/u.exec(line)?.[0] ?? "";
      const first = await until("tracked", () =>
        rows().find((line) => line.includes("  idle  tracked, ")),
      );
      const before = matka.events(idOf(first));
      const about = (id: string) => rows().find((line) => line.includes(id));
      await sleep(2_000);
      await enter(terminal, guest.fresh);
      await sleep(5_000);
      await enter(terminal, prompts.plain);
      const other = await until(
        "the other session",
        () =>
          rows().find(
            (line) =>
              idOf(line) !== idOf(first) &&
              line.includes("  idle  ") &&
              !/  tracked, [01] event/u.test(line),
          ),
        90_000,
      ).catch((error: unknown) => {
        throw new Error(
          [String(error), ...rows(), terminal.screen()].join("\n"),
        );
      });
      const after = matka.events(idOf(first));
      const inRun = (line: string | undefined) =>
        line?.includes(`run ${run}`) ?? false;
      const seen = {
        first: words(about(idOf(first))),
        second: words(other),
        secondInRun: inRun(other),
        added: after.slice(before.length),
      };
      const stopped = matka.run("stop", run, "--yes").code;
      await sleep(3_000);
      const stillOpen = rows()
        .filter((line) => !line.includes("  ended  "))
        .map(words);
      const daemon = matka.run("daemon", "stop", "--yes").code;
      // The first one may have ended. It must not have the other's prompt.
      if (seen.added.some((event) => event !== "session.ended"))
        throw new Error("Mixed up: " + JSON.stringify(seen));
      return { ...seen, stopped, stillOpen, daemon };
    },

    /** Uninstalled while a session is open, which has to go on working. */
    async uninstall() {
      const { matka, home, open } = start();
      const files = () => [join(home, hookPlace.file)].filter(existsSync);
      const before = files().map((file) => readFileSync(file, "utf8"));
      const terminal = open(guest.command);
      await guest.settleIn(terminal);
      const removed = matka.run("uninstall", "--agent", agent);
      const left = files().map((file) => readFileSync(file, "utf8"));
      await touch(terminal);
      await quit(terminal);
      const installed = before.length === 1 && before[0]?.includes("main.js");
      const gone = !left.join().includes("main.js");
      if (!installed || !gone || removed.code !== 0)
        throw new Error("Not removed: " + removed.text);
      return { installed, gone, worksOn: true };
    },

    /**
     * With a real server and its database. Real models get fewer prompts,
     * because they cost the person something.
     */
    async slowCloudSharesOnlyA() {
      const { bench, matka, home, open } = start();
      listenToo(bench, home);
      const turns = (id?: string) =>
        bench
          .hooks()
          .filter(
            ({ label, payload }) =>
              ["Stop", "stop", "AfterAgent"].includes(label) &&
              payload?.["reason"] !== "shutdown" &&
              (!id || sessionOf(payload) === id),
          );
      const seen: { label: string; at: number; payload: Json }[] = [];
      /** The first of the two has to be asked, where no hook would say so. */
      const answer = async (terminal: Terminal, id: string) => {
        for (const [label, wanted] of [
          ["asked", "waiting for you"],
          ["answered", "working"],
        ] as const) {
          if (label === "asked") await terminal.shows(question, 60_000);
          else terminal.key(allow);
          await until(label, () => matka.listed(id).startsWith(wanted), 20_000);
          seen.push({ label, at: Date.now(), payload: { sessionId: id } });
        }
      };
      const session = (terminal: Terminal, id: string, isAsked = false) => ({
        turn: async (text: string) => {
          const before = turns(id).length;
          if (guest.survey?.test(terminal.screen())) terminal.key("0");
          await enter(terminal, guest.shell ? text : inWords(text));
          if (text.startsWith("$matka")) {
            await terminal.shows(guest.shown ?? /./u);
            await guest.dismiss?.(terminal);
          } else {
            if (isAsked && text.startsWith("LAB:look"))
              await answer(terminal, id);
            await until(
              "turn " + text,
              () => turns(id).length > before,
              40_000,
            ).catch((error: unknown) => {
              throw new Error(`${String(error)}
${terminal.screen()}`);
            });
          }
          await sleep(1_500);
        },
        id: () => id,
        close: () => quit(terminal),
      });
      const free = {
        ...{ gemini: "--yolo", copilot: "--allow-all" },
        ...{ cursor: "--force", grok: "--always-approve" },
        agy: "--dangerously-skip-permissions",
      }[agent];
      const begin = async (isFirst: boolean) => {
        const terminal = open(
          isFirst && isSilent
            ? guest.command
            : `${guest.command.split(" ")[0] ?? ""} ${free ?? ""}`,
        );
        if (isFirst) await guest.settleIn(terminal);
        else await terminal.shows(ready, 60_000);
        await sleep(3_000);
        const before = turns().length;
        await enter(terminal, prompts.plain);
        const turn = await until("a turn", () => turns()[before], 60_000);
        await sleep(1_500);
        const id = sessionOf(turn.payload);
        return session(terminal, id, isFirst && isSilent);
      };
      const a = await begin(true);
      return cloudJourney(bench, matka, {
        ...{ a, b: await begin(false), start: "$matka start", seen },
        ...{ isShort: !guest.shell, endsSilently: agent === "agy" },
        resume: async (id) => {
          const terminal = open(`${guest.own(id)} ${free ?? ""}`);
          await terminal.shows(ready, 60_000);
          await sleep(3_000);
          return session(terminal, id);
        },
      });
    },

    /**
     * Started, resumed and stopped by the server outside. The person only
     * trusts the folder, and has a conversation where that costs nothing.
     */
    async slowCloudRemote() {
      const { bench, matka, home, open } = start();
      return remoteJourney({
        ...{ bench, matka },
        first: async () => {
          const terminal = open(guest.command);
          await guest.settleIn(terminal);
          if (guest.shell) {
            await enter(terminal, prompts.plain);
            await terminal.shows(replies.plain, 60_000);
          }
          await quit(terminal);
          return guest.shell ? guest.kept(home)[0] : undefined;
        },
      });
    },

    /** Many real processes with the scripted model, for some minutes. */
    async slowMany() {
      if (!guest.shell) return { skipped: "It would cost the person money" };
      const { bench, matka, home, open } = start();
      writeFileSync(join(bench.project, "notes.txt"), "synthetic");
      writeFileSync(join(bench.project, "sample.test.mjs"), "");
      listenToo(bench, home);
      // The folder is trusted once, as a person does.
      const terminal = open(guest.command);
      await guest.settleIn(terminal);
      await quit(terminal);
      const [minutes = 1, parallel = 3, seed = 1, resumed = 0.25] = (
        process.env["LAB_MANY"] ?? ""
      )
        .split(",")
        .filter(Boolean)
        .map(Number);
      const free = agent === "gemini" ? "--yolo" : "--allow-all";
      const result = await manySessions({
        ...{ bench, matka, agent, free, sessionOf, minutes, parallel, seed },
        resumed,
        kept: () => guest.kept(home),
      });
      matka.run("daemon", "stop", "--yes");
      return result;
    },

    async resume() {
      const { bench, matka, home } = start();
      return resumeRun({
        ...{ bench, matka, agent, ready, reply: replies.plain },
        ...{ settleIn: guest.settleIn, plain: prompts.plain, own: guest.own },
        ...(guest.leave ? { leave: guest.leave } : {}),
        ...(guest.dismiss ? { dismiss: guest.dismiss } : {}),
        ...(guest.survey ? { survey: guest.survey } : {}),
        words: { start: "$matka start", quit: guest.quit },
        kept: () => [...new Set(guest.kept(home))],
        command: guest.command,
      });
    },
  },
  () => firstPayloads(collected) satisfies Json,
  spawnSync(guest.command.split(" ")[0] ?? "", ["--version"], {
    encoding: "utf8",
    env: start().matka.env,
  }).stdout.split("\n")[0],
);
