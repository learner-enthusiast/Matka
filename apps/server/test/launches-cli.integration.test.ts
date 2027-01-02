import { execFile, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { DatabaseHandle } from "@matka/db";
import type { LaunchInput } from "@matka/protocol";
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from "vitest";
import { until } from "./helpers/device.ts";
import {
  buildHarness,
  disposableDatabase,
  postgresReady,
} from "./helpers/harness.ts";
import { machine } from "./helpers/machine.ts";

const cli = `${import.meta.dirname}/../../cli`;
const main = `${cli}/dist/main.js`;
const { writePolicy, readPolicy } = (await import(
  `${cli}/dist/launch/policy.js`
)) as typeof import("../../cli/src/launch/policy.ts");
const { accountKey } = (await import(
  `${cli}/dist/sync/account.js`
)) as typeof import("../../cli/src/sync/account.ts");
const { LaunchJournal } = (await import(
  `${cli}/dist/launch/journal.js`
)) as typeof import("../../cli/src/launch/journal.ts");

const tmux = spawnSync("sh", ["-c", "command -v tmux"], {
  encoding: "utf8",
}).stdout.trim();
if (!tmux) console.warn("tmux was not found, so launches are NOT tested.");

/**
 * Reports like Claude Code does, through the shipped hook. It proves nothing
 * about the real one, which scripts/agent-probe/lab/remote.ts starts.
 */
const AGENT = `#!${process.execPath}
const { spawnSync } = require("node:child_process");
const { appendFileSync, existsSync } = require("node:fs");
const { join } = require("node:path");
const home = process.env.HOME;
const args = process.argv.slice(2);
if (args[0] === "--version") {
  if (existsSync(join(home, "slow"))) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2_500);
  console.log("2.1.358 (Claude Code)");
  process.exit(0);
}
if (args[0] === "-p") {
  appendFileSync(join(home, "asked"), "x");
  const answer = () => existsSync(join(home, "ponders")) ? setTimeout(answer, 50) : console.log(JSON.stringify({ type: "control_response", response: { response: { models: [{ value: "opus", displayName: "Opus", supportedEffortLevels: ["low", "max"] }] } } }));
  answer();
  setInterval(() => undefined, 1_000);
  return;
}
const has = (name) => existsSync(join(home, name));
appendFileSync(join(home, "starts"), JSON.stringify({ args, cwd: process.cwd() }) + "\\n");
if (has("fails")) process.exit(1);
const at = args.indexOf("--resume");
const session_id = at < 0 ? crypto.randomUUID() : args[at + 1];
const last = args.at(-1) ?? "";
const report = (event, more) =>
  spawnSync(process.execPath, [${JSON.stringify(main)}, "hook", "claude_code", event], {
    input: JSON.stringify({ session_id, hook_event_name: event, cwd: process.cwd(), transcript_path: "/x.jsonl", ...more }),
  });
const begin = () => {
  report("SessionStart", { source: at < 0 ? "startup" : "resume" });
  if (last.startsWith(" ")) report("UserPromptSubmit", { prompt: last, permission_mode: "default" });
};
const wait = () => (has("trust") ? setTimeout(wait, 50) : begin());
wait();
setInterval(() => {
  if (!has("finish")) return;
  report("SessionEnd", { reason: "other" });
  process.exit(0);
}, 50);
`;

describe.runIf((await postgresReady()) && tmux)("agents on a machine", () => {
  let database: DatabaseHandle;
  let cleanup: () => Promise<void>;
  let harness: ReturnType<typeof buildHarness>;
  let server: Awaited<ReturnType<typeof harness.listen>>;
  let people = 0;
  beforeAll(async () => {
    ({ database, cleanup } = await disposableDatabase());
    harness = buildHarness(database);
    server = await harness.listen({ receiptMs: 300 });
  });
  afterAll(async () => {
    await server.close();
    await cleanup();
  });

  async function world(
    use: (one: Awaited<ReturnType<typeof make>>) => Promise<void>,
    options: { unconfirmedMs?: number; limit?: number; answers?: boolean } = {},
  ) {
    const one = await make(options);
    try {
      await use(one);
    } finally {
      await one.mine.stop();
      const sockets = join(one.mine.home, "run/t");
      if (existsSync(sockets))
        for (const name of readdirSync(sockets))
          spawnSync(tmux, ["-S", join(sockets, name), "kill-server"]);
      rmSync(one.home, {
        ...{ recursive: true, force: true },
        ...{ maxRetries: 10, retryDelay: 100 },
      });
    }
  }
  async function make({
    unconfirmedMs,
    limit = 4,
    answers = false,
  }: {
    unconfirmedMs?: number;
    limit?: number;
    answers?: boolean;
  }) {
    const owner = `remote${String(++people)}`;
    const home = realpathSync(mkdtempSync(join(tmpdir(), "matka-")));
    const [bin, project] = [join(home, "bin"), join(home, "project")];
    for (const one of [bin, project]) mkdirSync(one);
    writeFileSync(join(bin, "claude"), AGENT, { mode: 0o755 });
    const env = {
      ...{ HOME: home, MATKA_HOME: join(home, "m") },
      PATH: [bin, dirname(tmux), "/usr/bin", "/bin"].join(":"),
    };
    const matka = (...args: string[]) =>
      new Promise<{ code: number; output: string }>((resolve) => {
        execFile(
          ...([process.execPath, [main, ...args], { env, cwd: home }] as const),
          (error, stdout, stderr) => {
            const code = typeof error?.code === "number" ? error.code : 0;
            resolve({ code, output: stdout + stderr });
          },
        );
      });
    const environment = {
      ...{ env, home, matkaHome: join(home, "m") },
      ...{ node: process.execPath, entry: realpathSync(main) },
    };
    const mine = await machine(harness, server.origin, owner, {
      home,
      launch: {
        environment,
        ...(unconfirmedMs === undefined ? {} : { unconfirmedMs }),
      },
    });
    const setup = await matka("setup");
    if (setup.code) throw new Error(setup.output);
    const allow = async (folders = [project]) => {
      const account = await mine.store.readCredentials();
      if (!account) throw new Error("not paired");
      await writePolicy(mine.home, {
        account: accountKey(account),
        folders: folders.map((path) => ({ id: randomUUID(), path })),
        ...{ answers, sessions: true, limit },
      });
      return mine.client.request("launching", {});
    };
    const api = harness.human(owner).launches;
    const target = () =>
      until(async () => (await api.targets.query()).items[0], "offer");
    /** What the dashboard sends for the first folder. */
    const input = async (changes: object = {}): Promise<LaunchInput> => {
      const { offer } = await target();
      const claude = offer.agents.find(({ agent }) => agent === "claude_code");
      return {
        ...{ deviceId: mine.deviceId, idempotencyKey: randomUUID() },
        request: {
          ...{ type: "start", agent: "claude_code" },
          ...{ runtime: claude?.runtime, policy: offer.policy },
          projectId: offer.projects[0]?.id,
          ...changes,
        },
      } as LaunchInput;
    };
    const request = async (changes: object = {}) =>
      (await api.request.mutate(await input(changes))).launch.id;
    const reaches = (id: string, state: string) =>
      until(
        async () => {
          const one = await api.get.query({ id });
          return one.state === state && one;
        },
        `${state} for ${id}`,
        15_000,
      ).catch(async (error: unknown) => {
        const one = await api.get.query({ id });
        throw new Error(`${String(error)}, but ${one.state} ${one.reason}`);
      });
    const starts = () =>
      existsSync(join(home, "starts"))
        ? readFileSync(join(home, "starts"), "utf8")
            .trim()
            .split("\n")
            .map((line) => JSON.parse(line) as { args: string[]; cwd: string })
        : [];
    const mark = (name: string, isSet = true) => {
      if (isSet) writeFileSync(join(home, name), "");
      else rmSync(join(home, name));
    };
    const sessions = async () =>
      (await mine.client.request("sessions", {})).sessions;
    /** As the real one leaves it, so that it can be resumed. */
    const record = (id: string, cwd = project) => {
      const folder = join(home, ".claude/projects/x");
      mkdirSync(folder, { recursive: true });
      writeFileSync(
        join(folder, `${id}.jsonl`),
        JSON.stringify({ sessionId: id, cwd }) + "\n",
      );
    };
    return {
      ...{ owner, home, project, mine, matka, allow, api, target, input },
      ...{ request, reaches, starts, mark, sessions, record },
    };
  }

  it(
    "can be answered although the server was busy or far away at first",
    () =>
      world(
        async ({ allow, mine, reaches, request, sessions }) => {
          const { interventions } = harness.auth;
          const allowAnswers = interventions.setRemote.bind(interventions);
          const spy = vi
            .spyOn(interventions, "setRemote")
            .mockRejectedValueOnce(new Error("busy"))
            .mockImplementationOnce(async (...args) => {
              await new Promise((resolve) => setTimeout(resolve, 6_000));
              await allowAnswers(...args);
            });
          onTestFinished(() => {
            spy.mockRestore();
          });
          await allow();
          await reaches(await request(), "running");
          const remote = async () => (await mine.status()).remote.sessions;
          expect(await remote()).toBe(0);
          await until(async () => (await remote()) === 1, "answers", 30_000);
          // Its owner has the last word. Nothing turns it on again.
          const [session] = await sessions();
          await mine.client.request("unremote", {
            selector: { agent: "claude_code", id: session?.sessionId ?? "" },
          });
          await new Promise((resolve) => setTimeout(resolve, 11_000));
          expect(await remote()).toBe(0);
        },
        { answers: true },
      ),
    60_000,
  );
  it(
    "start with a message, get tracked and are stopped",
    () =>
      world(async (one) => {
        const { api, mine, reaches, request, starts, allow } = one;
        expect((await mine.client.request("launching", {})).state).toBe("off");
        expect((await api.targets.query()).items).toEqual([]);
        expect(await allow()).toEqual({ state: "offered", running: 0 });
        const { offer } = await one.target();
        expect(offer.projects).toMatchObject([{ name: "project" }]);
        expect(JSON.stringify(offer)).not.toContain(one.home);
        // Text that a shell, an option parser or tmux would take differently.
        const prompt = `--version; $(touch ${one.home}/hacked) \`id\` "q" 'q' #{pane_id} \\n`;
        const id = await request({ prompt, mode: "plan" });
        const view = await reaches(id, "running");
        expect(starts()).toEqual([
          {
            args: ["--permission-mode", "plan", ` ${prompt}`],
            cwd: one.project,
          },
        ]);
        expect(existsSync(join(one.home, "hacked"))).toBe(false);
        await until(
          async () => (await api.get.query({ id })).prompt === "applied",
        );
        const [session] = await one.sessions();
        expect(session).toMatchObject({
          tracking: { active: true },
          sharing: { state: "active", runId: view.sessionId },
        });
        // It asks here, since the owner did not allow answers from elsewhere.
        expect(session?.remote).toBeUndefined();
        for (const file of ["launches.db", "launches.db-wal", "launch.json"])
          if (existsSync(join(mine.home, file)))
            expect(readFileSync(join(mine.home, file), "latin1")).not.toContain(
              "touch",
            );
        await until(
          async () =>
            (await api.controls.query({ sessionId: view.sessionId ?? "" }))
              .stop === id,
        );
        const { launch } = await api.request.mutate({
          ...{ deviceId: mine.deviceId, idempotencyKey: randomUUID() },
          request: { type: "stop", launchId: id },
        });
        await reaches(launch.id, "stopped");
        await until(
          async () => (await one.target()).offer.running.length === 0,
        );
        expect(starts()).toHaveLength(1);
      }),
    40_000,
  );

  it(
    "resume the same conversation in the same session",
    () =>
      world(async (one) => {
        const { allow, request, reaches, mark, record, starts, api } = one;
        await allow();
        const first = await reaches(await request(), "running");
        const [session] = await one.sessions();
        const native = session?.sessionId ?? "";
        const { sessionId } = first;
        const resume = {
          ...{ type: "resume_native", agentSessionId: native },
          projectId: undefined,
        };
        // Open in the terminal that Matka gave it.
        record(native);
        const taken = await reaches(await request(resume), "refused");
        expect(taken.reason).toBe("already_open");
        mark("finish");
        await until(
          async () => (await one.target()).offer.running.length === 0,
        );
        mark("finish", false);
        await until(
          async () =>
            (await api.controls.query({ sessionId: sessionId ?? "" })).resume,
          "resume",
        );
        const id = await request({
          ...{ type: "resume", sessionId },
          ...{ agent: undefined, projectId: undefined },
          prompt: "go on",
        });
        expect(await reaches(id, "running")).toMatchObject({ sessionId });
        expect(starts()[1]?.args).toEqual(["--resume", native, " go on"]);
        expect(await one.sessions()).toHaveLength(1);
      }),
    40_000,
  );

  it(
    "resume what Matka never saw, but only in an allowed folder",
    () =>
      world(async (one) => {
        const { allow, request, reaches, record, starts, home } = one;
        await allow();
        const [known, elsewhere] = [randomUUID(), randomUUID()];
        record(known);
        record(elsewhere, home);
        const resume = (agentSessionId: string) =>
          request({
            ...{ type: "resume_native", agentSessionId },
            projectId: undefined,
          });
        for (const [id, reason] of [
          [randomUUID(), "not_found"],
          [elsewhere, "other_folder"],
        ] as const)
          expect((await reaches(await resume(id), "refused")).reason).toBe(
            reason,
          );
        expect(starts()).toEqual([]);
        await reaches(await resume(known), "running");
        const [session] = await one.sessions();
        expect(session).toMatchObject({ sessionId: known });
        expect(starts()).toHaveLength(1);
      }),
    40_000,
  );

  it(
    "are looked at in peace, and asked for their models once",
    () =>
      world(async (one) => {
        const { allow, home, mark, matka } = one;
        const asked = () =>
          existsSync(join(home, "asked"))
            ? readFileSync(join(home, "asked"), "utf8").length
            : 0;
        await allow();
        await until(() => asked() === 1, "the question");
        // Longer than a client may stay silent, but here the daemon is at work.
        mark("slow");
        expect(await matka("launch", "status")).toMatchObject({ code: 0 });
        mark("slow", false);
        for (let n = 0; n < 3; n++)
          expect((await matka("launch", "status")).code).toBe(0);
        expect(asked()).toBe(1);
        await allow();
        await until(() => asked() === 2, "the question after a change");
      }),
    40_000,
  );

  it(
    "are not started once the owner has changed what is allowed",
    () =>
      world(async (one) => {
        const { allow, home, mark, reaches, request, starts } = one;
        const asked = () =>
          existsSync(join(home, "asked"))
            ? readFileSync(join(home, "asked"), "utf8").length
            : 0;
        mark("ponders");
        await allow();
        await until(() => asked() === 1, "the question", 20_000);
        // The list is not known yet, so this start asks for itself.
        const id = await request({ model: "opus" });
        await until(() => asked() === 2, "its own question", 20_000);
        await allow();
        mark("ponders", false);
        expect((await reaches(id, "refused")).reason).toBe("policy_changed");
        expect(starts()).toEqual([]);
      }),
    60_000,
  );

  it(
    "offer their models and earlier conversations, and change the model",
    () =>
      world(
        async (one) => {
          const { allow, request, reaches, record, starts, home, api } = one;
          const [known, elsewhere] = [randomUUID(), randomUUID()];
          record(known);
          record(elsewhere, home);
          await allow();
          const offer = await until(
            async () => {
              const { offer } = await one.target();
              return offer.agents.some(({ models }) => models) && offer;
            },
            "models",
            20_000,
          );
          expect(
            offer.agents.find(({ agent }) => agent === "claude_code")?.models,
          ).toEqual({
            source: "account",
            items: [{ id: "opus", name: "Opus", efforts: ["low", "max"] }],
          });
          expect(offer.conversations).toEqual([
            {
              ...{ agent: "claude_code", agentSessionId: known },
              projectId: offer.projects[0]?.id,
              at: expect.any(String) as string,
            },
          ]);
          const first = await reaches(await request(), "running");
          const { sessionId } = first;
          const native = (await one.sessions())[0]?.sessionId ?? "";
          const controls = () =>
            api.controls.query({ sessionId: sessionId ?? "" });
          await until(async () => (await controls()).change, "change");
          const change = {
            ...{ type: "resume", sessionId, replaces: first.id },
            ...{ agent: undefined, projectId: undefined },
            ...{ model: "opus", effort: "max", prompt: "go on" },
          };
          // It keeps running if its conversation could not be opened again.
          expect((await reaches(await request(change), "refused")).reason).toBe(
            "not_found",
          );
          expect((await controls()).stop).toBe(first.id);
          expect(starts()).toHaveLength(1);

          record(native);
          // A level that this model does not have stops nothing either.
          const wrong = await request({ ...change, effort: "high" });
          expect((await reaches(wrong, "refused")).reason).toBe(
            "not_supported",
          );
          expect((await controls()).change?.using).toEqual({
            ...{ model: null, effort: null },
          });
          // Also where no further agent would be allowed.
          const next = await reaches(await request(change), "running");
          expect(next).toMatchObject({ kind: "resume", sessionId });
          expect(starts()[1]?.args).toEqual([
            ...["--resume", native, "--model", "opus"],
            ...["--effort", "max", " go on"],
          ]);
          expect(await one.sessions()).toHaveLength(1);
          await until(async () => (await controls()).stop === next.id, "stop");
          expect((await one.target()).offer.running).toEqual([next.id]);
          expect((await controls()).change?.using).toEqual({
            ...{ model: "opus", effort: "max" },
          });
          // The one before is gone, so it cannot be replaced again.
          await expect(request(change)).rejects.toThrow("does not run");
        },
        { limit: 1 },
      ),
    40_000,
  );

  // Antigravity does not write it down for a message it was started with.
  it(
    "resume without a recorded folder only where they were started",
    () =>
      world(async (one) => {
        const { allow, request, reaches, mark, record, starts, project } = one;
        await allow();
        await reaches(await request(), "running");
        const native = (await one.sessions())[0]?.sessionId ?? "";
        mark("finish");
        await until(
          async () => (await one.target()).offer.running.length === 0,
        );
        mark("finish", false);
        const unknown = randomUUID();
        record(native, "");
        record(unknown, "");
        const resume = (agentSessionId: string) =>
          request({
            ...{ type: "resume_native", agentSessionId },
            projectId: undefined,
          });
        expect((await reaches(await resume(unknown), "refused")).reason).toBe(
          "other_folder",
        );
        const id = await resume(native);
        await reaches(id, "running");
        expect(starts()[1]).toEqual({
          args: ["--resume", native],
          cwd: project,
        });
        mark("finish");
        await until(
          async () => (await one.target()).offer.running.length === 0,
        );
        // The folder that it was started in is not allowed any more.
        await allow([one.home + "/bin"]);
        expect((await reaches(await resume(native), "refused")).reason).toBe(
          "other_folder",
        );
      }),
    40_000,
  );

  it(
    "refuse when the machine is not as it was offered",
    () =>
      world(
        async (one) => {
          const { allow, input, request, reaches, project, home, api } = one;
          await allow();
          const old = await input();
          await allow();
          await expect(api.request.mutate(old)).rejects.toThrow("has changed");
          // The folder now leads elsewhere, which the offer cannot show.
          renameSync(project, join(home, "moved"));
          symlinkSync(home, project);
          expect((await reaches(await request(), "refused")).reason).toBe(
            "folder_changed",
          );
          unlinkSync(project);
          renameSync(join(home, "moved"), project);
          // The agent was replaced since.
          const file = join(home, "bin/claude");
          writeFileSync(file, AGENT.replace("2.1.358", "2.1.999"));
          expect((await reaches(await request(), "refused")).reason).toBe(
            "agent_changed",
          );
          writeFileSync(file, AGENT);
          const id = await request();
          await reaches(id, "running");
          await until(
            async () => (await one.target()).offer.running.length === 1,
          );
          await expect(request()).rejects.toThrow("as the machine allows");
          expect(one.starts()).toHaveLength(1);
          // Nothing more is offered, but the agent goes on.
          expect((await one.matka("launch", "forbid")).code).toBe(0);
          await until(async () => !(await api.targets.query()).items.length);
          expect(await readPolicy(one.mine.home)).toBeUndefined();
          expect((await api.get.query({ id })).state).toBe("running");
        },
        { limit: 1 },
      ),
    40_000,
  );

  it(
    "say when one ends early or waits for somebody at the machine",
    () =>
      world(
        async (one) => {
          const { allow, request, reaches, mark } = one;
          await allow();
          mark("fails");
          expect((await reaches(await request(), "failed")).reason).toBe(
            "ended_early",
          );
          mark("fails", false);
          mark("trust");
          const id = await request({ prompt: "hello" });
          await reaches(id, "unconfirmed");
          expect(await one.sessions()).toEqual([]);
          mark("trust", false);
          await reaches(id, "running");
        },
        { unconfirmedMs: 300 },
      ),
    40_000,
  );

  it(
    "are neither lost nor started again by another daemon",
    () =>
      world(
        async (one) => {
          const { allow, request, reaches, mark, mine, starts } = one;
          await allow();
          mark("trust");
          const id = await request({ prompt: "hello" });
          await reaches(id, "unconfirmed");
          await mine.restart();
          mark("trust", false);
          const { sessionId } = await reaches(id, "running");
          expect(sessionId).toBeTruthy();
          expect(starts()).toHaveLength(1);
          // It died between its note and the start, or before the note.
          await mine.daemon().close();
          const journal = new LaunchJournal(mine.home);
          const account = await mine.store.readCredentials();
          if (!account) throw new Error("not paired");
          const [planned, received] = [randomUUID(), randomUUID()];
          for (const each of [planned, received])
            journal.receive(each, accountKey(account), "start");
          journal.plan(planned, {
            ...{ agent: "claude_code", run: randomUUID(), runStarted: 1 },
          });
          journal.close();
          await mine.restart();
          await until(() => {
            const after = new LaunchJournal(mine.home);
            const states = [planned, received].map(
              (each) => after.get(each)?.state,
            );
            const isTold = !after.hasReports();
            after.close();
            return isTold && states.every((state) => state === "done");
          });
          expect(starts()).toHaveLength(1);
        },
        { unconfirmedMs: 300 },
      ),
    40_000,
  );

  it(
    "can be answered from elsewhere when the owner agreed",
    () =>
      world(
        async (one) => {
          await one.allow();
          const { sessionId } = await one.reaches(
            await one.request(),
            "running",
          );
          const [session] = await one.sessions();
          await until(
            async () => (await one.sessions())[0]?.remote,
            "remote answers",
          );
          expect(session?.sharing).toMatchObject({ runId: sessionId });
        },
        { answers: true },
      ),
    40_000,
  );

  it(
    "are allowed with one command that says what it means",
    () =>
      world(async (one) => {
        const { matka, project, home, mine, reaches, request } = one;
        for (const [folder, words] of [
          [home, "whole home directory"],
          ["/", "whole home directory"],
          [mine.home, "Matka's own"],
          [join(home, "none"), "not a folder"],
        ] as const) {
          const refused = await matka("launch", "allow", "--folder", folder);
          expect(refused.code).toBe(1);
          expect(refused.output).toContain(words);
        }
        const args = ["launch", "allow", "--folder", project];
        const asked = await matka(...args);
        expect(asked.code).toBe(1);
        expect(asked.output).toContain("Nothing was changed");
        expect(await readPolicy(mine.home)).toBeUndefined();
        // Takes the place of the daemon of this test, in a terminal of its own.
        const allowed = await matka(...args, "--yes");
        expect(allowed).toMatchObject({ code: 0 });
        expect(allowed.output).toContain("Claude Code");
        const view = await reaches(await request({ prompt: "hi" }), "running");
        expect(view.sessionId).toBeTruthy();
        expect((await matka("launch", "status")).output).toContain("1 running");
        expect((await matka("logout")).output).not.toContain("rror");
        expect(await readPolicy(mine.home)).toBeUndefined();
      }),
    40_000,
  );
});
