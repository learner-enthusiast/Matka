import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { adapters } from "@matka/adapters";
import type { SessionRegistry } from "@matka/core/tracking";
import {
  agentKindSchema,
  answersWhenHosted,
  type AgentKind,
  type Command,
  type InterventionDecision,
  type InterventionRequest,
} from "@matka/protocol";
import { expect, onTestFinished, test, vi } from "vitest";
import { Store } from "../src/auth/store.ts";
import { parseResume } from "../src/commands/resume.ts";
import { parseRun } from "../src/commands/runs.ts";
import { show } from "../src/host/tools.ts";
import { offerOf } from "../src/launch/offer.ts";
import { writePolicy } from "../src/launch/policy.ts";
import { Launches } from "../src/launch/service.ts";
import type { DeviceLink, LinkListener } from "../src/link/connection.ts";
import { createDaemonClient } from "../src/local/client.ts";
import { startDaemon } from "../src/local/daemon.ts";
import type { RemoteOptions } from "../src/remote/answers.ts";
import { findHistory } from "../src/runtime/history.ts";
import { liveRuns, stopRun } from "../src/runtime/manager.ts";
import { Runs } from "../src/runtime/runs.ts";
import { findBinary } from "../src/setup/programs.ts";
import { accountKey } from "../src/sync/account.ts";
import { isolated, main, matka, temporaryHome } from "./helpers.ts";

vi.setConfig({ testTimeout: 30_000 });
const server = "https://matka.example";
const DEVICE = "00000000-0000-4000-8000-00000000000d";
const hosts = agentKindSchema.options.filter(answersWhenHosted);
const wait = <T>(check: () => T | Promise<T>) =>
  vi.waitFor(check, { timeout: 10_000, interval: 25 });

/** A real host and a real daemon, between a scripted agent and a server. */
async function world(
  agent: AgentKind,
  extra: NodeJS.ProcessEnv = {},
  isResumed = false,
) {
  const home = join(temporaryHome(), "m");
  const session = randomUUID();
  const log = join(home, "agent.log");
  await new Store(home).saveCredentials({
    ...{ version: 1, server, webOrigin: server, deviceId: DEVICE },
    token: "matka_dev_" + "x".repeat(43),
    expiresAt: "2099-01-01T00:00:00.000Z",
  });
  const asked: { id: string; runId: string; request: InterventionRequest }[] =
    [];
  const reports: { id: string; outcome: string }[] = [];
  let listener: LinkListener = {};
  const link = {
    ...{ open: true, refused: false, takesCommands: false },
    listen: (one: LinkListener) => {
      listener = one;
      return () => undefined;
    },
    opened: () => Promise.resolve(),
    sync: () => undefined,
    status: () => ({ state: "connected" }),
  };
  const daemon = await startDaemon({
    ...{ home, link: false },
    sharing: {
      minIntervalMs: 1,
      api: () => ({
        ingest: (_token, { events }) =>
          Promise.resolve({
            status: "committed" as const,
            committedSeq: events.at(-1)?.seq ?? "",
            ...{ accepted: events.length, duplicates: 0 },
          }),
        endRun: () => Promise.resolve({ status: "ended" as const }),
        continueRun: () => Promise.resolve({ status: "none" as const }),
      }),
    },
    remote: {
      link: link as unknown as NonNullable<RemoteOptions["link"]>,
      api: () => ({
        remote: () => Promise.resolve({ status: "updated" as const }),
        register: (_token, { id, runId, request }) => {
          asked.push({ id, runId, request });
          return Promise.resolve({
            status: "registered" as const,
            expiresAt: "2099-01-01T00:00:00.000Z",
          });
        },
        report: (_token, { id, outcome }) => {
          reports.push({ id, outcome });
          return Promise.resolve({ status: "recorded" as const });
        },
      }),
    },
  });
  onTestFinished(() => daemon.close());
  const client = createDaemonClient(home);

  const program = join(home, agent);
  const script = join(import.meta.dirname, "fixtures/acp-agent.mjs");
  writeFileSync(
    program,
    `#!/bin/sh\n[ "$1" = --version ] && echo 99.0.0 && exit\nexport ACP_DIALECT='${agent}' ACP_SESSION='${session}' ACP_LOG='${log}'\nexec '${process.execPath}' '${script}' "$@"\n`,
    { mode: 0o755 },
  );
  const runs = new Runs(home);
  const run = isResumed
    ? runs.resume({ agent, sessionId: session, profile: undefined }).run
    : runs.create(agent);
  const start = (options: object = {}) => {
    const child = spawn(
      process.execPath,
      [
        ...[main, "hosted", home, run.id, program],
        JSON.stringify({ args: ["--own"], ...options }),
      ],
      {
        cwd: home,
        env: isolated(home, {
          ...extra,
        }),
      },
    );
    onTestFinished(() => {
      child.kill("SIGKILL");
      runs.close();
    });
    const screen = { text: "" };
    for (const stream of [child.stdout, child.stderr])
      stream.on("data", (chunk) => (screen.text += String(chunk)));
    const closed = new Promise<number | null>((resolve) =>
      child.on("close", resolve),
    );
    const type = (text: string) => child.stdin.write(text + "\n");
    return { child, screen, closed, type };
  };
  const selector = { agent, id: session };
  const seen = async () =>
    (await client.request("sessions", {})).sessions.find(
      ({ sessionId }) => sessionId === session,
    );
  const allow = async (prompts = false) => {
    await wait(async () => {
      expect((await seen())?.tracking?.active).toBe(true);
    });
    const destination = { server, deviceId: DEVICE };
    await client.request("share", { selector, destination });
    await client.request("remote", {
      ...{ selector, destination },
      ...(prompts ? { prompts: true } : {}),
    });
  };
  const question = (kind: InterventionRequest["kind"], after = 0) =>
    wait(() => {
      const found = asked.filter(({ request }) => request.kind === kind)[after];
      if (!found) throw new Error(`No ${kind} was asked`);
      return found;
    });
  const answer = (
    { id, runId }: { id: string; runId: string },
    decision: InterventionDecision,
  ) => {
    const command: Command = {
      ...{ commandId: id, deliveryId: randomUUID(), deviceId: DEVICE, runId },
      issuedAt: new Date().toISOString(),
      expiresAt: "2099-01-01T00:00:00.000Z",
      payload: { type: "answer", decision },
    };
    listener.command?.(command);
  };
  // Matka may also ask it which models there are. That is no conversation.
  const entries = () =>
    (existsSync(log) ? readFileSync(log, "utf8") : "")
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line) as Record<string, unknown>)
      .filter(
        ({ args, hosted, client }) =>
          !client && !(Array.isArray(args) && args[0] === "--acp" && !hosted),
      );
  return {
    ...{ agent, client, runs, run, start, selector, seen, allow },
    ...{ question, answer, reports, entries, asked, session, home },
  };
}
const permission = (action: "approve" | "deny") =>
  ({ kind: "permission", action }) as const;
const outcomes = (entries: Record<string, unknown>[]) =>
  entries.flatMap(({ outcome }) =>
    outcome ? [(outcome as { optionId?: string }).optionId ?? "cancelled"] : [],
  );

test("every agent can be answered from elsewhere, one way or the other", () => {
  for (const agent of agentKindSchema.options) {
    const { capabilities, launch } = adapters[agent];
    expect(capabilities.remote.permission, agent).toBe(true);
    expect(launch.host !== undefined, agent).toBe(answersWhenHosted(agent));
  }
  expect(hosts).toHaveLength(5);
});

test.each(hosts)(
  "%s: approved and refused from elsewhere, only this once",
  async (agent) => {
    const one = await world(agent);
    const { type } = one.start();
    await one.allow();
    type("run echo hello > a.txt");
    const first = await one.question("permission");
    expect(first.request).toMatchObject({
      ...{ kind: "permission", category: "shell" },
      allowed: ["approve", "deny"],
    });
    const { detail } = first.request as { detail: string };
    expect(detail.split("\n")[0]).toBe("echo hello > a.txt");
    expect((await one.seen())?.status).toBe("waiting_for_input");
    one.answer(first, permission("approve"));
    await wait(() => {
      expect(outcomes(one.entries())).toEqual(["once"]);
    });
    await wait(async () => {
      expect((await one.seen())?.status).toBe("idle");
      expect(one.reports).toContainEqual({
        ...{ id: first.id, outcome: "handed_off" },
      });
    });
    type("run rm a.txt");
    one.answer(await one.question("permission", 1), permission("deny"));
    await wait(() => {
      expect(outcomes(one.entries())).toEqual(["once", "no"]);
    });
  },
);

/** What each real agent was seen to take as the answer "Blue" or "Green". */
const replies: Partial<Record<AgentKind, (answer: string) => unknown>> = {
  grok: (answer) => ({
    ...{ outcome: "accepted" },
    answers: { "Which colour do you want?": [answer] },
  }),
  copilot: (colour) => ({ action: "accept", content: { colour } }),
  antigravity: (answer) => ({
    action: "accept",
    content: answer === "Blue" ? { q1: "2" } : { q1_other: answer },
  }),
};
const replyOf = (agent: AgentKind, answer: string) =>
  replies[agent]?.(answer) ??
  JSON.stringify({
    answers: [{ question: "Which colour do you want?", answer }],
  });
const answered = (entries: Record<string, unknown>[]) =>
  entries.flatMap((entry) => ("answered" in entry ? [entry["answered"]] : []));

test.each(hosts)(
  "%s: its questions are answered from elsewhere, or here",
  async (agent) => {
    const one = await world(agent);
    const { type, screen } = one.start();
    await one.allow();
    type("ask");
    const first = await one.question("question");
    expect(first.request).toMatchObject({
      questions: [
        {
          text: "Which colour do you want?",
          options: [{ label: "Red" }, { label: "Blue" }],
          multiple: false,
        },
      ],
    });
    expect((await one.seen())?.status).toBe("waiting_for_input");
    one.answer(first, { kind: "question", answers: ["Blue"] });
    await wait(() => {
      expect(answered(one.entries())).toEqual([replyOf(agent, "Blue")]);
    });
    await wait(async () => {
      expect((await one.seen())?.status).toBe("idle");
      expect(one.reports).toContainEqual({
        ...{ id: first.id, outcome: "handed_off" },
      });
    });
    // In other words than those offered.
    type("ask");
    one.answer(await one.question("question", 1), {
      ...{ kind: "question", answers: ["Green"] },
    });
    await wait(() => {
      expect(answered(one.entries()).at(-1)).toEqual(replyOf(agent, "Green"));
    });
    // The person at the terminal chooses by number.
    type("ask");
    const third = await one.question("question", 2);
    await wait(() => {
      expect(screen.text.match(/2\. Blue/gu)).toHaveLength(3);
    });
    type("2");
    await wait(() => {
      expect(answered(one.entries())).toHaveLength(3);
      expect(one.reports.map(({ id }) => id)).toContain(third.id);
    });
    expect(answered(one.entries()).at(-1)).toEqual(replyOf(agent, "Blue"));
    // Nobody is asked whether the agent may ask.
    expect(one.asked.some(({ request }) => request.kind === "permission")).toBe(
      false,
    );
  },
);

test.each(hosts)("%s: takes messages from elsewhere", async (agent) => {
  const one = await world(agent);
  const { screen } = one.start({ prompt: "first" });
  await one.allow(true);
  const text = "second, from a phone";
  one.answer(await one.question("prompt"), { kind: "prompt", text });
  await wait(() => {
    expect(one.entries().flatMap(({ prompt }) => prompt ?? [])).toEqual([
      ...["first", text],
    ]);
  });
  await wait(() => {
    expect(screen.text).toContain(`heard ${text}`);
  });
  // What an agent writes never controls the terminal.
  expect(screen.text).not.toContain("\u001b]0;");
  const [begin] = one.entries();
  expect(begin).toEqual({
    args: ["--own", ...(adapters[agent].launch.host?.args([]) ?? [])],
    hosted: "1",
  });
});

test.each(hosts)(
  "%s: a plan stays a plan, or nothing starts",
  async (agent) => {
    const { launch } = adapters[agent];
    const effort = launch.effort?.args("low") ?? [];
    const plan = launch.modes.plan ?? [];
    const [wanted, named] =
      agent === "cursor"
        ? ["cursor-grok-4.6-medium", "grok-4.6[effort=medium,fast=false]"]
        : ["other", "other"];
    const one = await world(agent);
    one.start({
      args: ["--own", launch.model, wanted, ...plan, ...effort],
      prompt: "go",
    });
    await wait(() => {
      expect(one.entries().some(({ prompt }) => prompt)).toBe(true);
    });
    const [begin, ...then] = one.entries();
    expect(begin).toMatchObject({
      args: ["--own", ...(launch.host?.args(effort) ?? [])],
    });
    expect(then).toEqual([
      ...[{ set: "https://acp.example#plan" }, { set: named }],
      { prompt: "go" },
    ]);

    const bare = await world(agent, { ACP_BARE: "1" });
    const planned = bare.start({ args: plan, prompt: "go" });
    expect(await planned.closed).toBe(1);
    expect(planned.screen.text).toContain("It has no plan mode here.");
    const odd = await world(agent);
    const model = odd.start({ args: [launch.model, "gone"], prompt: "go" });
    expect(await model.closed).toBe(1);
    expect(model.screen.text).toContain("does not offer the model gone");
    for (const { entries } of [bare, odd])
      expect(entries().some(({ prompt }) => prompt)).toBe(false);
  },
);

test.each(hosts)("%s: goes on with a conversation", async (agent) => {
  const one = await world(agent, {}, true);
  const { screen } = one.start({ resume: one.session });
  await one.allow();
  await wait(() => {
    expect(screen.text).toContain("heard the past");
  });
  const { load } = one.entries()[1] ?? {};
  expect(load).toBe(one.session);
  expect(await one.seen()).toMatchObject({ managed: { runId: one.run.id } });
});

test("Cursor keeps hosted conversations apart, and they are found", async () => {
  const home = temporaryHome();
  const own = join(home, ".cursor");
  const at = async (id: string, ...folder: string[]) => {
    await mkdir(join(own, ...folder, id), { recursive: true });
    writeFileSync(join(own, ...folder, id, "meta.json"), '{"cwd":"/work/a"}');
  };
  const [hosted, usual] = [randomUUID(), randomUUID()];
  await at(hosted, "acp-sessions");
  await at(usual, "chats", "abc");
  const find = (id: string) => findHistory("cursor", id, { env: {}, home });
  const found = { state: "found", cwd: "/work/a" };
  expect(await find(hosted)).toEqual({ ...found, hostedOnly: true });
  expect(await find(usual)).toEqual(found);
  expect(await find(randomUUID())).toEqual({ state: "missing" });
  const answers = (agent: string) =>
    parseResume([agent, hosted, "--answers"])?.answers;
  expect(answers("cursor")).toBe(true);
  // These two can be answered in any session, so it would mean nothing.
  for (const agent of ["claude", "codex"])
    expect(answers(agent)).toBe(undefined);
});

test("the person at the terminal can always answer, and comes first", async () => {
  const one = await world("copilot");
  const { type, screen } = one.start();
  await one.allow();
  type("run make");
  const asked = await one.question("permission");
  await wait(() => {
    expect(screen.text).toContain("asks for permission");
  });
  type("maybe");
  type("y");
  await wait(() => {
    expect(outcomes(one.entries())).toEqual(["once"]);
    expect(one.reports.map(({ id }) => id)).toContain(asked.id);
  });
  expect(one.reports).not.toContainEqual({
    ...{ id: asked.id, outcome: "handed_off" },
  });
  one.answer(asked, permission("deny"));
  type("run make again");
  await one.question("permission", 1);
  type("n");
  await wait(() => {
    expect(outcomes(one.entries())).toEqual(["once", "no"]);
  });
});

test("without consent nothing is sent, and consent can come later", async () => {
  const one = await world("grok");
  const { type } = one.start();
  type("run make");
  await wait(async () => {
    expect((await one.seen())?.status).toBe("waiting_for_input");
  });
  expect(one.asked).toEqual([]);
  await one.allow();
  // The question that is open already can be answered now.
  one.answer(await one.question("permission"), permission("approve"));
  await wait(() => {
    expect(outcomes(one.entries())).toEqual(["once"]);
  });
});

test("nobody can approve what they are not shown", async () => {
  const one = await world("copilot");
  const { type } = one.start();
  await one.allow();
  type("vague rm -rf /");
  const { request } = await one.question("permission");
  expect(request).toMatchObject({ allowed: ["deny"] });

  const place = { cwd: "/work/app", home: "/home/me" };
  const command = (agent: AgentKind, call: object) => {
    const { host } = adapters[agent].launch;
    if (!host) throw new Error("not hosted");
    const base = { toolCallId: "1", kind: "execute", rawInput: undefined };
    return show({ ...base, ...call }, host, place).request;
  };
  expect(command("antigravity", { title: "ls" })).toMatchObject({
    allowed: ["deny"],
  });
  expect(command("gemini", { title: "ls" })).toMatchObject({
    allowed: ["approve", "deny"],
    detail: "ls\nGemini does not say in which folder of the project.",
  });
  expect(
    command("grok", { rawInput: { command: "ls", cwd: "/etc" } }),
  ).toMatchObject({ detail: "ls\nIn the folder /etc" });
  expect(
    command("copilot", { rawInput: { command: "x".repeat(5_000) } }),
  ).toMatchObject({ allowed: ["deny"] });
  expect(
    command("grok", { rawInput: { command: "curl -H 'token: abcdef123'" } }),
  ).toMatchObject({ hidden: true });
  expect(
    command("cursor", {
      ...{ kind: "delete", locations: [{ path: "/work/app/a.ts" }] },
    }),
  ).toMatchObject({ category: "edit", detail: "delete: ./a.ts" });
  expect(command("cursor", { kind: "other", title: "x" })).toMatchObject({
    ...{ category: "other", allowed: ["deny"] },
  });
});

test("only a hosted session of such an agent can be turned on", async () => {
  const one = await world("cursor");
  const id = randomUUID();
  await one.client.request("observe", {
    observation: {
      ...{ agent: "cursor", sessionId: id },
      occurredAt: new Date().toISOString(),
      event: { type: "session.started", source: "startup" },
    },
  });
  const selector = { agent: "cursor", id } as const;
  const destination = { server, deviceId: DEVICE };
  await one.client.request("track", { selector });
  await one.client.request("share", { selector, destination });
  await expect(
    one.client.request("remote", { selector, destination }),
  ).rejects.toMatchObject({ code: "not_hosted" });
  expect(parseRun(["cursor", "--answers", "--detach", "x"])).toMatchObject({
    ...{ answers: true, detached: true, args: ["x"] },
  });
});

test("the end of the agent and a failed start are noticed", async () => {
  const one = await world("gemini");
  const { child, closed, type } = one.start();
  await one.allow();
  type("hang");
  await wait(async () => {
    expect((await one.seen())?.status).toBe("working");
  });
  child.kill("SIGTERM");
  await closed;
  expect((await one.seen())?.status).toBe("ended");
  expect(one.runs.get(one.run.id)?.state).toBe("ended");

  const locked = await world("gemini", { ACP_LOCKED: "1" });
  const failed = locked.start();
  expect(await failed.closed).toBe(1);
  expect(failed.screen.text).toContain("Sign in first");
  expect(await locked.seen()).toBeUndefined();
});

const tmux = await findBinary("tmux", process.env["PATH"]);
test.skipIf(!tmux)(
  "an agent that is started from elsewhere is hosted if the machine allows answers",
  async () => {
    const token = "matka_dev_" + "x".repeat(43);
    const account = {
      ...{ version: 1 as const, server, webOrigin: server, deviceId: DEVICE },
      ...{ token, expiresAt: "2099-01-01T00:00:00.000Z" },
    };
    const start = async (answers: boolean) => {
      const one = await world("copilot");
      const folder = join(one.home, "work");
      await mkdir(folder);
      const path = realpathSync(folder);
      const projectId = randomUUID();
      const policy = await writePolicy(one.home, {
        account: accountKey(account),
        folders: [{ id: projectId, path }],
        ...{ answers, sessions: false, limit: 2 },
      });
      const environment = {
        ...{ home: one.home, matkaHome: one.home },
        ...{ node: process.execPath, entry: main },
        env: {
          HOME: one.home,
          PATH: [one.home, dirname(tmux ?? ""), "/usr/bin", "/bin"].join(":"),
        },
      };
      const setUp = await matka(one.home, ["setup"], "", {
        ...environment.env,
        MATKA_HOME: one.home,
      }).done;
      expect(setUp, setUp.stderr).toMatchObject({ code: 0 });
      let listener: LinkListener = {};
      const link = {
        ...{ open: true, takesOffers: true },
        listen: (given: LinkListener) => {
          listener = given;
          return () => undefined;
        },
        call: () => Promise.resolve({ status: "recorded" }),
      };
      const launches = new Launches(one.home, {
        ...{ credentials: () => Promise.resolve(account), runs: one.runs },
        link: link as unknown as DeviceLink,
        registry: { list: () => [] } as unknown as SessionRegistry,
        sharing: { share: () => Promise.reject(new Error("unused")) },
        answers: { enable: () => Promise.reject(new Error("unused")) },
        ...{ isExpected: () => false, options: { environment } },
      });
      onTestFinished(async () => {
        await launches.stop();
        for (const run of await liveRuns(environment))
          await stopRun(run, environment);
      });
      const offer = await offerOf("copilot", environment);
      if (offer.state !== "ready") throw new Error(offer.state);
      listener.launch?.({
        ...{ commandId: randomUUID(), deliveryId: randomUUID() },
        ...{ deviceId: DEVICE, validForMs: 30_000 },
        request: {
          ...{ type: "start", projectId, agent: "copilot", prompt: "hello" },
          ...{ policy: policy.id, runtime: offer.runtime, mode: "plan" },
        },
      });
      await wait(() => {
        expect(one.entries().length).toBeGreaterThan(answers ? 2 : 0);
      });
      const stopAll = async () => {
        // The run of the helper itself never had a terminal.
        const live = (await liveRuns(environment)).filter(
          ({ id }) => id !== one.run.id,
        );
        await Promise.all(live.map((run) => stopRun(run, environment)));
        return live.map(({ id }) => one.runs.get(id));
      };
      return { ...one, stopAll };
    };
    const hosted = await start(true);
    expect(hosted.entries()).toEqual([
      { args: ["--acp"], hosted: "1" },
      { set: "https://acp.example#plan" },
      { prompt: "hello" },
    ]);
    await wait(async () => {
      expect((await hosted.seen())?.managed).toBeDefined();
    });
    // Its terminal can go away at any time. It still ends, and in order.
    const ended = await hosted.stopAll();
    expect(ended.length).toBeGreaterThan(0);
    for (const run of ended)
      expect(run).toMatchObject({ state: "ended", exitCode: 0 });
    // Otherwise it is the agent as its people know it.
    const [usual] = (await start(false)).entries();
    expect(usual).toEqual({ args: ["--plan", "-i", " hello"] });
  },
);
