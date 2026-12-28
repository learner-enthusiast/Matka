import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Bench, runLab, sleep, until } from "./bench.ts";
import { configure, installedHooks } from "./codex-client.ts";
import { Matka } from "./matka.ts";
import { startModel, type Step } from "./model.ts";

/**
 * Real agents of every kind at work in one folder with one daemon. Some are
 * started by Matka and some by hand. They use their print modes, so that
 * nobody has to answer. The other labs show their interfaces.
 */
const signedIn = (process.env["LAB_SIGN_IN"] ?? "").split(",").filter(Boolean);
const scripted = ["claude", "codex", "copilot", "gemini"];
/** How many of each Matka starts. Real models cost the person something. */
const COPIES = 3;

const model = await startModel(({ tools, marker, results }): Step => {
  if (!tools.length) return { text: "title" };
  if (results || marker !== "touch") return { text: "done" };
  const command = "echo synthetic";
  const tool = ["Bash", "exec_command", "bash", "run_shell_command"].find(
    (name) => tools.includes(name),
  );
  if (!tool) return { text: "no shell" };
  return tool === "exec_command"
    ? { tool, input: { cmd: command } }
    : { tool, input: { command, description: "Lab step" } };
});
const real =
  "Run the shell command echo synthetic once. Then answer with the word done.";
const programs: Record<string, { program: string; args: string[] }> = {
  claude: {
    program: "claude",
    args: ["-p", "LAB:touch", "--allowedTools", "Bash"],
  },
  codex: {
    program: "codex",
    args: [
      ...["exec", "--skip-git-repo-check"],
      // Its sandbox cannot start inside the namespace of the lab.
      ...["--sandbox", "danger-full-access", "LAB:touch"],
    ],
  },
  copilot: {
    program: "copilot",
    args: ["--allow-all-tools", "-p", "LAB:touch"],
  },
  gemini: {
    program: "gemini",
    args: ["--skip-trust", "--yolo", "-p", "LAB:touch"],
  },
  cursor: {
    program: "cursor-agent",
    args: ["-p", "--trust", "--force", real],
  },
  grok: { program: "grok", args: ["--always-approve", "-p", real] },
  agy: {
    program: "agy",
    args: ["--dangerously-skip-permissions", "-p", real],
  },
};
const signInAt = (home: string, name: string) => {
  const place =
    {
      cursor: ".config/cursor/auth.json",
      agy: ".gemini/antigravity-cli/cache/onboarding.json",
    }[name] ?? ".grok/auth.json";
  mkdirSync(join(home, place, ".."), { recursive: true });
  if (name === "agy")
    writeFileSync(join(home, ".gemini/antigravity-unified-session"), "");
  writeFileSync(
    join(home, place),
    readFileSync(join(process.env["HOME"] ?? "", `sign-in/${name}.json`)),
    { mode: 0o600 },
  );
};

await runLab(
  {
    async oneDaemon() {
      const bench = new Bench();
      const matka = new Matka(bench);
      Object.assign(matka.env, {
        ...{ ANTHROPIC_BASE_URL: model.url, ANTHROPIC_API_KEY: "synthetic" },
        CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
        ENABLE_TOOL_SEARCH: "false",
        ...{ COPILOT_OFFLINE: "true", COPILOT_MODEL: "claude-sonnet-4.5" },
        COPILOT_PROVIDER_TYPE: "anthropic",
        COPILOT_PROVIDER_BASE_URL: model.url,
        COPILOT_PROVIDER_API_KEY: "made-up",
        ...{ GEMINI_API_KEY: "made-up", GEMINI_MODEL: "gemini-2.5-flash" },
        GOOGLE_GEMINI_BASE_URL: model.url,
      });
      const settings = join(matka.home, ".gemini/settings.json");
      const own = JSON.parse(readFileSync(settings, "utf8")) as object;
      const auth = { selectedType: "gemini-api-key" };
      writeFileSync(settings, JSON.stringify({ ...own, security: { auth } }));
      const hooks = { home: matka.home, extraHooks: installedHooks(matka) };
      configure(bench, model.url, hooks);
      for (const name of signedIn) signInAt(matka.home, name);

      const agents = [...scripted, ...signedIn];
      const started = agents.flatMap((agent) =>
        Array.from({ length: scripted.includes(agent) ? COPIES : 1 }, () => {
          const { args } = programs[agent] ?? { args: [] };
          const { code, text } = matka.run("run", agent, "--detach", ...args);
          if (code !== 0) throw new Error(`${agent}: ${text}`);
          return agent;
        }),
      );
      // The same agents beside them, in the same folder, by hand.
      const byHand = agents.map(async (agent) => {
        const { program, args } = programs[agent] ?? { program: "", args: [] };
        const child = spawn(program, args, {
          ...{ cwd: bench.project, env: matka.env },
          stdio: ["ignore", "ignore", "pipe"],
        });
        let error = "";
        child.stderr.on("data", (chunk) => (error += String(chunk)));
        const code = await new Promise((done) => child.on("exit", done));
        if (code !== 0) throw new Error(`${agent} by hand: ${error}`);
      });
      const rows = () =>
        matka
          .run("sessions")
          .text.split("\n")
          .filter((line) =>
            / {2}(?:not tracked|tracked|was tracked)/u.test(line),
          );
      await Promise.all(byHand);
      const tracked = () => rows().filter((row) => row.includes("was tracked"));
      await until(
        "all of them",
        () => tracked().length >= started.length,
        60_000,
      ).catch((error: unknown) => {
        throw new Error(`${String(error)}\n${rows().join("\n")}`);
      });
      await sleep(2_000);
      const events = Object.fromEntries(
        agents.map((agent) => [
          agent,
          [
            ...new Set(
              tracked()
                .filter((row) => row.startsWith(agent))
                .map((row) => {
                  const id = /([\da-f]{8}) {2}/u.exec(row)?.[1] ?? "";
                  return matka.events(id).join(", ");
                }),
            ),
          ],
        ]),
      );
      const count = (lines: string[]) =>
        Object.fromEntries(
          agents.map((agent) => [
            agent,
            lines.filter((row) => row.startsWith(agent)).length,
          ]),
        );
      const others = rows().filter((row) => row.includes("not tracked"));
      const seen = { tracked: count(tracked()), byHand: count(others) };
      const daemon = matka.run("daemon", "stop", "--yes").code;
      const wrong = agents.filter(
        (agent) =>
          seen.tracked[agent] !==
            started.filter((one) => one === agent).length ||
          seen.byHand[agent] !== 1 ||
          // Every copy did the same, so none has an event of another.
          events[agent]?.length !== 1,
      );
      if (wrong.length)
        throw new Error(`${wrong.join()}: ${JSON.stringify({ seen, events })}`);
      return { ...seen, events, daemon };
    },
  },
  () => ({}),
);
