import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Bench, labRoot, sanitize, until, type Json } from "./bench.ts";

/**
 * First contact with agents that Matka does not support yet, started by
 * inventory.ts inside a namespace without network, sign-in or settings. The
 * keys are made up and no model answers, so nothing after the prompt is seen.
 */
type Newcomer = {
  program: string;
  /** What its help has to offer to go on with one exact conversation. */
  resume: RegExp;
  /** Writes its hooks, and returns how to send it a prompt. */
  start?: (bench: Bench) => { args: string[]; env: Record<string, string> };
  /** Why it cannot be started here. */
  blocked?: string;
};
const home = process.env["HOME"] ?? "";
const nowhere = "http://127.0.0.1:9";
const write = (path: string, value: unknown) => {
  mkdirSync(join(home, path, ".."), { recursive: true });
  writeFileSync(join(home, path), JSON.stringify(value));
};
const command = (bench: Bench, label: string) => bench.hook(label).join(" ");

const newcomers: Record<string, Newcomer> = {
  cursor: {
    program: "cursor-agent",
    resume: /--resume \[chatId\]/u,
    blocked: "It asks its server about the key before it runs any hook.",
  },
  copilot: {
    program: "copilot",
    resume: /--resume/u,
    start: (bench) => {
      const events = ["SessionStart", "UserPromptSubmit", "SessionEnd"];
      const native = ["sessionStart", "userPromptSubmitted", "sessionEnd"];
      write(".copilot/hooks/matka.json", {
        version: 1,
        hooks: Object.fromEntries([
          ...events.map((event): [string, object[]] => [
            event,
            [{ type: "command", command: command(bench, event) }],
          ]),
          ...native.map((event): [string, object[]] => {
            const [exec, ...args] = bench.hook(event);
            return [event, [{ type: "command", exec, args }]];
          }),
        ]),
      });
      return {
        args: ["-p", "hello"],
        env: {
          ...{ COPILOT_OFFLINE: "true", COPILOT_MODEL: "none" },
          COPILOT_PROVIDER_BASE_URL: `${nowhere}/v1`,
          COPILOT_PROVIDER_API_KEY: "made-up",
        },
      };
    },
  },
  antigravity: {
    program: "agy",
    resume: /--conversation\s+Resume a previous conversation by ID/u,
    blocked: "It wants a sign-in in the browser before it runs any hook.",
  },
  gemini: {
    program: "gemini",
    resume: /--resume/u,
    start: (bench) => {
      const events = ["SessionStart", "BeforeAgent", "SessionEnd"];
      write(".gemini/settings.json", {
        security: { auth: { selectedType: "gemini-api-key" } },
        hooks: Object.fromEntries(
          events.map((event) => [
            event,
            [{ hooks: [{ type: "command", command: command(bench, event) }] }],
          ]),
        ),
      });
      return {
        args: ["--skip-trust", "-p", "hello"],
        env: { GEMINI_API_KEY: "made-up", GOOGLE_GEMINI_BASE_URL: nowhere },
      };
    },
  },
};

/** Times that the usual clean-up does not know. */
const still = (value: unknown) =>
  JSON.parse(
    JSON.stringify(value)
      .replace(/"timestamp":\d{13}/gu, '"timestamp":946684800000')
      .replace(/session-[\dT-]+-[\da-f]{8}\.jsonl/gu, "session.jsonl"),
  ) as unknown;

const ask = (program: string, flag: string) => {
  const { stdout, stderr } = spawnSync(program, [flag], {
    encoding: "utf8",
    timeout: 20_000,
  });
  return stdout + stderr;
};

async function meet({ program, resume, start, blocked }: Newcomer) {
  const said = ask(program, "--version");
  const version = /\d+\.\d+\.\d+[\w.-]*/u.exec(said)?.[0].replace(/\.$/u, "");
  if (!version) return { program, blocked: "It is not installed." };
  const facts = { program, version, resume: resume.test(ask(program, "-h")) };
  if (!start) return { ...facts, blocked };
  const bench = new Bench();
  const { args, env } = start(bench);
  const agent = spawn(program, args, {
    cwd: bench.project,
    env: { ...process.env, ...env },
    stdio: "ignore",
  });
  try {
    await until("a prompt", () =>
      bench
        .sequence()
        .some((one) => ["UserPromptSubmit", "BeforeAgent"].includes(one)),
    );
    agent.kill("SIGINT");
    await until("the end", () =>
      bench.sequence().some((one) => one.toLowerCase() === "sessionend"),
    ).catch(() => undefined);
  } finally {
    agent.kill("SIGKILL");
  }
  const events = Object.fromEntries(
    bench.hooks().map(({ label, payload }) => [label, payload]),
  );
  const ids = Object.values(events).map(
    (payload) => payload?.["session_id"] ?? payload?.["sessionId"],
  );
  return { ...facts, oneSession: new Set(ids).size === 1, events };
}

const met = await Promise.all(
  Object.entries(newcomers).map(async ([name, one]) => {
    const result: Json = await meet(one).catch((error: unknown) => ({
      ...{ program: one.program, failed: String(error) },
    }));
    return [name, still(sanitize(result))] as const;
  }),
);
writeFileSync(
  join(labRoot, "out/report.json"),
  JSON.stringify(Object.fromEntries(met)),
);
