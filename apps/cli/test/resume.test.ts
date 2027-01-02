import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import type { AgentKind, Observation } from "@matka/protocol";
import { describe, expect, onTestFinished, test, vi } from "vitest";
import { parseResume, resumeArguments } from "../src/commands/resume.ts";
import { createDaemonClient } from "../src/local/client.ts";
import { LogStore } from "../src/logs/store.ts";
import { parseAllow } from "../src/commands/launch.ts";
import { modelsOf } from "../src/launch/models.ts";
import {
  findHistory,
  listHistory,
  openIn,
  profileOf,
} from "../src/runtime/history.ts";
import { Runs } from "../src/runtime/runs.ts";
import { findBinary } from "../src/setup/programs.ts";
import {
  daemonProcess,
  hook,
  isolated,
  main,
  matka,
  payload,
  temporaryHome,
} from "./helpers.ts";

vi.setConfig({ testTimeout: 40_000 });

const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const PROFILE = "0123456789abcdef";

/** What the real agents leave behind, with nothing in it but the folder. */
function record(
  agent: AgentKind,
  directory: string,
  session: string,
  cwd: string,
) {
  const [folder, name, line] =
    agent === "claude_code"
      ? [
          join("projects", cwd.replace(/[^a-zA-Z0-9]/gu, "-")),
          `${session}.jsonl`,
          { type: "user", cwd, sessionId: session },
        ]
      : [
          join("sessions", "2026", "01", "02"),
          `rollout-2026-01-02T03-04-05-${session}.jsonl`,
          { type: "session_meta", payload: { id: session, cwd } },
        ];
  mkdirSync(join(directory, folder), { recursive: true });
  writeFileSync(
    join(directory, folder, name),
    `{"type":"mode"}\nnot json\n${JSON.stringify(line)}\n`,
  );
}

test("only a full ID and known marks are accepted", () => {
  expect(parseResume(["claude", A.toUpperCase(), "--detach"])).toEqual({
    ...{ agent: "claude_code", sessionId: A, detached: true },
    ...{ manual: false, keepOutput: false, answers: false },
  });
  for (const args of [
    [],
    ["claude"],
    ["antigravity", A],
    ["agy", A.slice(0, 8)],
    ["claude", "0000000a"],
    ["claude", "--last"],
    ["codex", `${A};x`],
    ["codex", A, "--fork"],
    ["codex", A, "--detach", "--detach"],
    ["codex", A, "--manual", "--detach"],
    ["codex", A, "--manual", "--keep-output"],
  ])
    expect([args, parseResume(args)]).toEqual([args, undefined]);
  expect(resumeArguments("claude_code", A)).toEqual(["--resume", A]);
  expect(resumeArguments("codex", A)).toEqual(["resume", A]);
  expect(parseResume(["agy", A])).toMatchObject({ agent: "antigravity" });
  expect(resumeArguments("antigravity", A)).toEqual(["--conversation", A]);
  for (const agent of ["grok", "cursor", "copilot", "gemini"] as const) {
    expect(parseResume([agent, A])).toMatchObject({ agent, sessionId: A });
    expect(resumeArguments(agent, A)).toEqual(["--resume", A]);
    // They would open the latest one, or ask, if it was not a full ID.
    for (const id of ["latest", "1", A.slice(0, 8), ""])
      expect(parseResume([agent, id])).toBeUndefined();
  }
});

describe("the agents' own records", () => {
  test("are found by exact ID in the settings directory in use", async () => {
    const home = temporaryHome();
    const other = join(home, "other");
    const cwd = join(home, "my project");
    for (const agent of ["claude_code", "codex"] as const) {
      const [usual, name] =
        agent === "codex"
          ? [".codex", "CODEX_HOME"]
          : [".claude", "CLAUDE_CONFIG_DIR"];
      const place = { home, env: {} };
      const elsewhere = { home, env: { [name]: other } };
      expect(await findHistory(agent, A, place)).toEqual({ state: "missing" });
      record(agent, join(home, usual), A, cwd);
      expect(await findHistory(agent, A, place)).toEqual({
        ...{ state: "found", cwd },
      });
      for (const [id, where] of [
        [B, place],
        [A, elsewhere],
      ] as const)
        expect(await findHistory(agent, id, where)).toEqual({
          state: "missing",
        });
      expect(profileOf(agent, place)).toBeUndefined();
      expect(
        profileOf(agent, { home, env: { [name]: join(home, usual) } }),
      ).toBeUndefined();
      expect(profileOf(agent, elsewhere)).toMatch(/^[\da-f]{16}$/u);
    }
    // The others, as the real programs keep them.
    const kept = {
      grok: [
        ".grok",
        "GROK_HOME",
        `agent-host/sessions/${A}/meta.json`,
        { sessionId: A, workspacePaths: [cwd] },
      ],
      copilot: [
        ".copilot",
        "COPILOT_HOME",
        `session-state/${A}/events.jsonl`,
        { type: "session.start", data: { context: { cwd } } },
      ],
      cursor: [
        ".cursor",
        "CURSOR_CONFIG_DIR",
        `chats/0123456789abcdef/${A}/meta.json`,
        { cwd, hasConversation: true },
      ],
      gemini: [
        ".gemini",
        "GEMINI_CLI_HOME",
        `tmp/project/chats/session-2026-12-28T10-00-${A.slice(0, 8)}.jsonl`,
        { sessionId: A },
      ],
    } as const;
    for (const [name, [folder, variable, file, content]] of Object.entries(
      kept,
    )) {
      const agent = name as keyof typeof kept;
      const place = { home, env: {} };
      expect(await findHistory(agent, A, place)).toEqual({ state: "missing" });
      const path = join(home, folder, file);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, JSON.stringify(content) + "\n");
      if (agent === "gemini")
        writeFileSync(join(home, folder, "tmp/project/.project_root"), cwd);
      expect(await findHistory(agent, A, place)).toEqual({
        ...{ state: "found", cwd },
      });
      // The first eight of B are those of A, which is all that Gemini's
      // file names tell.
      for (const [id, env] of [
        [B, {}],
        [A, { [variable]: other }],
      ] as const)
        expect(await findHistory(agent, id, { home, env })).toEqual({
          state: "missing",
        });
    }
    // Antigravity names the folder in one file about all of them, which has
    // what the person wrote beside it.
    const root = join(home, ".gemini/antigravity-cli");
    const place = { home, env: {} };
    mkdirSync(join(root, "conversations"), { recursive: true });
    expect(await findHistory("antigravity", A, place)).toEqual({
      state: "missing",
    });
    for (const id of [A, B])
      writeFileSync(join(root, "conversations", `${id}.db`), "SQLite format 3");
    expect(await findHistory("antigravity", A, place)).toEqual({
      ...{ state: "found", cwd: undefined },
    });
    const lines = [
      { display: `like ${A}`, workspace: "/wrong" },
      { display: "x", workspace: "/wrong", conversationId: B },
      { display: "x", workspace: cwd, conversationId: A },
    ];
    writeFileSync(
      join(root, "history.jsonl"),
      // Longer than what is read of other files.
      "{}\n".repeat(500) + lines.map((one) => JSON.stringify(one)).join("\n"),
    );
    expect(await findHistory("antigravity", A, place)).toEqual({
      ...{ state: "found", cwd },
    });
    // An ID of one agent means nothing to the other.
    record("codex", join(home, ".codex"), B, cwd);
    expect(
      await findHistory("claude_code", B, { home, env: {} }),
    ).toMatchObject({ state: "missing" });
  });

  test("are listed by folder and time, without what was said", async () => {
    const home = temporaryHome();
    const cwd = join(home, "app");
    const other = join(home, "other");
    const id = (n: number) => A.slice(0, -2) + String(n).padStart(2, "0");
    const write = (path: string, content: unknown, seconds: number) => {
      const file = join(home, path);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, JSON.stringify(content) + "\n");
      utimesSync(file, seconds, seconds);
    };
    const list = (agent: AgentKind, limit = 20) =>
      listHistory(
        agent,
        { home, env: {} },
        { limit, projectOf: (path) => (path === cwd ? B : undefined) },
      );
    expect(await list("claude_code")).toEqual([]);
    const said = { message: "SECRET WORDS", title: "SECRET TITLE" };
    const claude = (n: number, folder: string, at: number, below = "") => {
      write(
        `.claude/projects/${folder.replace(/[^a-zA-Z0-9]/gu, "-")}/${below}${id(n)}.jsonl`,
        { cwd: folder, ...said },
        at,
      );
    };
    claude(1, cwd, 100);
    claude(2, cwd, 300);
    claude(3, other, 400);
    // A subagent, whose record lies below that of its session.
    claude(4, cwd, 500, `${id(1)}/subagents/`);
    const kept = (n: number, agent: AgentKind, at: number) => ({
      ...{ agent, agentSessionId: id(n), projectId: B },
      at: new Date(at * 1_000).toISOString(),
    });
    expect(await list("claude_code")).toEqual([
      kept(2, "claude_code", 300),
      kept(1, "claude_code", 100),
    ]);
    expect(await list("claude_code", 1)).toHaveLength(1);
    // The time is new each time, although the rest is remembered.
    claude(1, cwd, 900);
    expect((await list("claude_code"))[0]).toEqual(kept(1, "claude_code", 900));

    const codex = (n: number, source: unknown, at: number) => {
      write(
        `.codex/sessions/2026/12/29/rollout-2026-12-29T10-00-00-${id(n)}.jsonl`,
        { type: "session_meta", payload: { cwd, source, ...said } },
        at,
      );
    };
    codex(5, "cli", 100);
    codex(6, { subagent: { thread_spawn: {} } }, 200);
    codex(7, "exec", 300);
    expect(await list("codex")).toEqual([kept(5, "codex", 100)]);

    write(`.cursor/chats/x/${id(8)}/meta.json`, { cwd, ...said }, 100);
    write(
      `.cursor/chats/x/${id(9)}/meta.json`,
      { cwd, hasConversation: false },
      200,
    );
    expect(await list("cursor")).toEqual([kept(8, "cursor", 100)]);
    write(
      `.grok/agent-host/sessions/${id(10)}/meta.json`,
      { workspacePaths: [cwd] },
      100,
    );
    expect(await list("grok")).toEqual([kept(10, "grok", 100)]);
    write(
      `.copilot/session-state/${id(11)}/events.jsonl`,
      { data: { context: { cwd } } },
      100,
    );
    expect(await list("copilot")).toEqual([kept(11, "copilot", 100)]);
    write(
      ".gemini/tmp/app/chats/session-2026-12-29T10-00-00000000.jsonl",
      { sessionId: id(12), kind: "main" },
      100,
    );
    writeFileSync(join(home, ".gemini/tmp/app/.project_root"), cwd);
    expect(await list("gemini")).toEqual([kept(12, "gemini", 100)]);
    write(`.gemini/antigravity-cli/conversations/${id(13)}.db`, {}, 100);
    write(`.gemini/antigravity-cli/conversations/${id(14)}.db`, {}, 200);
    writeFileSync(
      join(home, ".gemini/antigravity-cli/history.jsonl"),
      JSON.stringify({ conversationId: id(13), workspace: cwd, ...said }) +
        "\n{",
    );
    expect(await list("antigravity")).toEqual([kept(13, "antigravity", 100)]);
  });

  test("listing them needs its own consent", () => {
    const folder = ["--folder", "/x"];
    expect(parseAllow(folder)?.sessions).toBe(false);
    expect(parseAllow([...folder, "--sessions"])?.sessions).toBe(true);
    expect(parseAllow([...folder, "--sessions", "--sessions"])).toBeUndefined();
  });

  test("an agent that does not name its models is no obstacle", async () => {
    const home = temporaryHome();
    const place = {
      ...{ home, matkaHome: join(home, "m"), env: { PATH: home } },
      ...{ node: process.execPath, entry: main },
    };
    const program = (name: string, body: string) => {
      writeFileSync(join(home, name), `#!/bin/sh\n${body}\n`, { mode: 0o755 });
    };
    const none = { offered: null, items: [] };
    expect(await modelsOf("cursor", place)).toEqual(none);
    program("cursor-agent", "echo 'grok-9 - Grok 9'; exit 1");
    expect(await modelsOf("cursor", place)).toEqual(none);
    program("cursor-agent", "[ \"$1\" = models ] && echo 'grok-9 - Grok 9'");
    expect((await modelsOf("cursor", place)).offered).toEqual({
      ...{ source: "version", items: [{ id: "grok-9", name: "Grok 9" }] },
    });
    // The names behind the levels stay on this machine.
    program(
      "cursor-agent",
      "echo 'grok-9-low - Grok 9 Low'; echo 'grok-9-high - Grok 9 High'",
    );
    const { offered, items } = await modelsOf("cursor", place);
    expect(items[0]?.byEffort).toBeDefined();
    expect(offered?.items).toEqual([
      {
        ...{ id: "grok-9", name: "Grok 9", needsEffort: true },
        efforts: ["low", "high"],
      },
    ]);
    // It answers and stays, and has to end all the same.
    program(
      "codex",
      `echo $$ > ${home}/pid; read a; read b; read c; echo '{"id":2,"result":{"data":[{"id":"m-1","displayName":"M"}]}}'; while :; do read x || /bin/sleep 1; done`,
    );
    expect((await modelsOf("codex", place)).items).toEqual([
      { id: "m-1", name: "M", efforts: [] },
    ]);
    const pid = Number(readFileSync(join(home, "pid"), "utf8"));
    await vi.waitFor(() => {
      expect(() => process.kill(pid, 0)).toThrow();
    });
  });

  test("tell which living process has a session open", async () => {
    const home = temporaryHome();
    const place = { home, env: {} };
    const directory = join(home, ".claude/sessions");
    mkdirSync(directory, { recursive: true });
    const write = (pid: number, sessionId: string) => {
      writeFileSync(
        join(directory, `${String(pid)}.json`),
        JSON.stringify({ pid, sessionId, cwd: home }),
      );
    };
    // One that was killed leaves its file behind.
    const dead = spawnSync("true").pid;
    write(dead, A);
    writeFileSync(join(directory, "1.json"), "{");
    expect(await openIn("claude_code", A, place)).toBeUndefined();
    write(process.pid, A);
    expect(await openIn("claude_code", A, place)).toBe(process.pid);
    expect(await openIn("claude_code", B, place)).toBeUndefined();
  });
});

describe("the run of a conversation", () => {
  const seen = (
    sessionId: string,
    event: Observation["event"],
    changes: Partial<Observation> = {},
  ): Observation => ({
    ...{ agent: "claude_code", sessionId, event },
    ...{ occurredAt: new Date().toISOString(), ...changes },
  });
  const began = { type: "session.started", source: "startup" } as const;
  const resumed = { type: "session.started", source: "resume" } as const;
  const over = { type: "session.ended" } as const;
  const store = () => {
    const runs = new Runs(temporaryHome());
    onTestFinished(() => {
      runs.close();
    });
    return runs;
  };
  const own = (runs: Runs, id: string) => {
    const run = runs.get(id);
    if (!run) throw new Error("no run");
    return run;
  };

  test("is the one it had, and only its own hook confirms it", () => {
    const runs = store();
    const { id: managedRun } = runs.create("claude_code");
    runs.running(managedRun);
    runs.bind(seen(A, began, { managedRun }));
    const first = own(runs, managedRun);
    const one = { agent: "claude_code", sessionId: A } as const;
    // Asked again while it is open, it is only pointed out.
    expect(runs.resume(one)).toMatchObject({
      ...{ isLive: true, run: { id: managedRun } },
    });
    runs.ended(first, 0);
    runs.takeAbandoned();

    const again = runs.resume(one);
    expect(again).toMatchObject({
      ...{ isLive: false, run: { id: managedRun, state: "starting" } },
    });
    // Of two commands at the same moment, one starts it.
    expect(runs.resume(one).isLive).toBe(true);
    runs.running(managedRun);
    // The launcher of before cannot end what came after it.
    runs.ended(first, 1);
    expect(own(runs, managedRun).state).toBe("running");
    // Nor can anything but the start of this very session confirm it.
    for (const [session, event] of [
      [A, over],
      [A, { type: "prompt.submitted" }],
      [A, began],
      [B, resumed],
    ] as const)
      expect(runs.bind(seen(session, event, { managedRun }))).toBe("refused");
    expect(runs.bind(seen(A, resumed, { managedRun, profile: PROFILE }))).toBe(
      "refused",
    );
    expect(runs.of(one)).toBeUndefined();
    expect(runs.bind(seen(A, resumed, { managedRun }))).toBe("resumed");
    expect(runs.of(one)).toMatchObject({ id: managedRun, generation: 2 });
    // Repeated hooks do not make another generation.
    expect(runs.bind(seen(A, resumed, { managedRun }))).toBe("known");
    expect(runs.of(one)).toMatchObject({ generation: 2 });
    // The end of the process before it may arrive very late.
    const late = new Date(first.startedAt - 1).toISOString();
    expect(runs.bind(seen(A, over, { managedRun, occurredAt: late }))).toBe(
      "refused",
    );
    expect(runs.of(one)).toBeDefined();
  });

  test("a failed start leaves nothing open and can be repeated", () => {
    const runs = store();
    const one = { agent: "codex", sessionId: A } as const;
    const { run } = runs.resume(one);
    runs.running(run.id);
    runs.ended(run, 1);
    expect(runs.takeAbandoned()).toEqual([]);
    expect(runs.resume(one)).toMatchObject({
      ...{ isLive: false, run: { id: run.id, generation: 0 } },
    });
  });

  test("Codex is recognised by its session, not by a claim of another run", () => {
    const runs = store();
    const { id: first } = runs.create("codex");
    runs.running(first);
    const claim = { agent: "codex", managedRun: first } as const;
    runs.bind(seen(B, began, claim));
    const { run } = runs.resume({ agent: "codex", sessionId: A });
    runs.running(run.id);
    // The server that the first one started runs the hooks of both.
    expect(runs.bind(seen(A, resumed, claim))).toBe("resumed");
    expect(runs.of({ agent: "codex", sessionId: A })?.id).toBe(run.id);
    expect(runs.of({ agent: "codex", sessionId: B })?.id).toBe(first);
    expect(runs.bind(seen(A, over, claim))).toBe("known");
    expect(runs.of({ agent: "codex", sessionId: B })?.id).toBe(first);
  });

  test("the same ID in another settings directory has another run", () => {
    const runs = store();
    const one = { agent: "claude_code", sessionId: A } as const;
    const { run } = runs.resume(one);
    const other = runs.resume({ ...one, profile: PROFILE });
    expect(other.isLive).toBe(false);
    expect(other.run.id).not.toBe(run.id);
    expect(other.run).toMatchObject({ session: A, profile: PROFILE });
  });

  test("its output goes on after what was kept before", () => {
    const home = temporaryHome();
    const logs = new LogStore(home);
    onTestFinished(() => {
      logs.close();
    });
    const size = { columns: 80, rows: 24 };
    const [run, shared] = [A, B];
    logs.keep(run, size);
    logs.claim(run, "first", process.pid);
    const old = { run, generation: 1, shared, account: "a" };
    const print = (
      receiver: string,
      text: string,
      generation: number,
      gap?: { reason: "paused"; bytes: null },
    ) => {
      const piece = { text, generation, received: text.length };
      return logs.append(run, receiver, { ...piece, ...(gap ? { gap } : {}) });
    };
    expect(logs.agree(old)).toBe("agreed");
    expect(print("first", "before", 1)).toEqual({ uploading: true });
    logs.complete(shared);
    logs.finish(run);
    expect(logs.capture(run)?.state).toBe("ended");

    logs.keep(run, size, true);
    expect(logs.capture(run)?.state).toBe("on");
    // Whoever receives the rest says first that something is missing.
    expect(logs.claim(run, "second", process.pid)).toEqual({
      missing: "paused",
    });
    expect(print("first", "too late", 1)).toBeUndefined();
    // Nobody has agreed yet that this is sent as well.
    expect(
      print("second", "after", 2, { reason: "paused", bytes: null }),
    ).toEqual({ uploading: false });
    expect(logs.read(run).map(({ body }) => body)).toMatchObject([
      ...[{ kind: "resize" }, { kind: "output", text: "before" }],
      ...[{ kind: "gap", reason: "paused" }, { kind: "resize" }],
      { kind: "output", text: "after" },
    ]);
    // What waits for the server is never given up for a new stream.
    const next = { ...old, generation: 2 };
    expect(logs.agree(next)).toBe("still_sending");
    logs.form(1);
    const [batch] = logs.open();
    if (!batch) throw new Error("no batch");
    expect(batch.body).toContain("before");
    expect(logs.agree(next)).toBe("still_sending");
    logs.accepted(batch.id, batch.digest);
    logs.persisted(batch.id, batch.digest);
    expect(logs.agree(next)).toBe("agreed");
    expect(print("second", "more", 2)).toEqual({ uploading: true });
  });
});

const tmux = await findBinary("tmux", process.env["PATH"]);
if (!tmux) console.warn("tmux was not found, so resuming is NOT tested.");

/** Reports like the agents do. It proves nothing about the real ones. */
const AGENT = (agent: AgentKind) => `#!/bin/sh
report() { printf '%s' "$1" | "$NODE" "$MAIN" hook ${agent} "$2"; }
for last; do :; done
echo "$@" >> "$HOME/starts"
pwd >> "$HOME/folders"
echo "PRINTED-$(($(wc -l < "$HOME/starts")))"
[ -f "$HOME/fails" ] && { echo "No conversation found"; exit 1; }
sed "s/SESSION/$last/" "$HOME/start.json" > "$HOME/start.$$"
report "$(cat "$HOME/start.$$")" SessionStart
trap 'exit 0' HUP TERM
while [ ! -f "$HOME/finish" ]; do sleep 0.1; done
sed "s/SESSION/$last/" "$HOME/end.json" > "$HOME/end.$$"
report "$(cat "$HOME/end.$$")" SessionEnd
exit 7
`;

describe.skipIf(!tmux)("matka-cli resume", () => {
  function world(agent: AgentKind) {
    const home = realpathSync(temporaryHome());
    const name = agent === "codex" ? "codex" : "claude";
    const [bin, project] = [join(home, "bin"), join(home, "project")];
    for (const one of [bin, project]) mkdirSync(one);
    writeFileSync(join(bin, name), AGENT(agent));
    chmodSync(join(bin, name), 0o755);
    record(agent, join(home, `.${name}`), A, project);
    const say = (file: string, event: string, changes = {}) => {
      writeFileSync(
        join(home, file),
        JSON.stringify(payload(agent, event, "SESSION", changes)),
      );
    };
    say("start.json", "SessionStart", { source: "resume" });
    // Codex has the same shape there, and its own fixture has no such event.
    writeFileSync(
      join(home, "end.json"),
      JSON.stringify({
        ...payload("claude_code", "SessionEnd", "SESSION"),
        hook_event_name: "SessionEnd",
      }),
    );
    const extra = {
      PATH: [bin, dirname(tmux ?? ""), "/usr/bin", "/bin"].join(":"),
      ...{ NODE: process.execPath, MAIN: main },
    };
    const cli = (...args: string[]) => matka(home, args, undefined, extra).done;
    const resume = (...args: string[]) => cli("resume", name, ...args);
    const sockets = join(home, ".matka/run/t");
    const outer = (...args: string[]) =>
      spawnSync(tmux ?? "", ["-S", join(home, "outer"), ...args], {
        encoding: "utf8",
      });
    onTestFinished(() => {
      outer("kill-server");
      if (existsSync(sockets))
        for (const one of readdirSync(sockets))
          spawnSync(tmux ?? "", ["-S", join(sockets, one), "kill-server"]);
    });
    /** A person's own terminal, which stays open afterwards. */
    const terminal = (...args: string[]) => {
      const line = [process.execPath, main, "resume", name, ...args].join(" ");
      spawnSync(
        tmux ?? "",
        [
          ...["-S", join(home, "outer"), "-f", "/dev/null", "new-session"],
          ...["-d", "-x", "200", "-y", "30", `${line}; echo CODE=$?; cat`],
        ],
        { cwd: home, env: { ...isolated(home, extra), TERM: "xterm" } },
      );
    };
    /** Of one terminal, counted from 0 in the order they were opened. */
    const screen = (of = 0) =>
      outer("capture-pane", "-p", "-t", `${String(of)}:`).stdout;
    const lines = (file: string) =>
      existsSync(join(home, file))
        ? readFileSync(join(home, file), "utf8").trim().split("\n")
        : [];
    const client = createDaemonClient(join(home, ".matka"));
    const session = async (id = A) =>
      (await client.request("sessions", {})).sessions.find(
        ({ sessionId }) => sessionId === id,
      );
    const finish = () => {
      writeFileSync(join(home, "finish"), "");
    };
    return {
      ...{ home, project, cli, resume, terminal, screen, lines, session },
      ...{ finish, name, extra },
    };
  }

  test.each(["claude_code", "codex"] as const)(
    "%s in the background goes on in its folder and its run",
    async (agent) => {
      const { resume, lines, project, session, cli, finish, home } =
        world(agent);
      // At once, as an impatient person or a script would.
      const both = await Promise.all([
        resume(A, "--detach"),
        resume(A, "--detach"),
      ]);
      expect(both.map(({ code }) => code)).toEqual([0, 0]);
      const said = both.map(({ stdout }) => stdout).join("");
      expect(said).toContain("is tracked again");
      expect(said).toContain("already open in run");
      expect(lines("starts")).toEqual([resumeArguments(agent, A).join(" ")]);
      expect(lines("folders")).toEqual([project]);
      const before = await session();
      expect(before).toMatchObject({
        tracking: { active: true },
        managed: { generation: 1 },
      });
      expect(before).not.toHaveProperty("sharing");

      finish();
      await vi.waitFor(async () => {
        expect((await session())?.status).toBe("ended");
        expect((await cli("sessions")).stdout).not.toMatch(/run [\da-f]{8}/u);
      }, 10_000);
      spawnSync("rm", [join(home, "finish")]);
      expect((await resume(A, "--detach")).stdout).toContain("tracked again");
      const after = await session();
      expect(after?.managed).toEqual({ ...before?.managed, generation: 2 });
      expect(after?.tracking?.runId).toBe(before?.tracking?.runId);
      expect(after?.instanceId).not.toBe(before?.instanceId);
    },
  );

  test("in a terminal it opens the run, also when that is already there", async () => {
    const { terminal, screen, session, resume, lines } = world("claude_code");
    expect((await resume(A, "--detach")).code).toBe(0);
    terminal(A);
    await vi.waitFor(() => {
      expect(screen()).not.toBe("");
      expect(screen()).not.toContain("CODE=");
    }, 10_000);
    await new Promise((resolve) => setTimeout(resolve, 1_000));
    expect(lines("starts")).toHaveLength(1);
    expect((await session())?.managed?.generation).toBe(1);
  });

  test.each([
    ["claude_code", []],
    ["codex", ["--detached"]],
  ] as const)(
    "%s by hand runs here, with a daemon started as %j",
    async (agent, mode) => {
      const { home, terminal, screen, session, lines, finish, resume } =
        world(agent);
      // Without anybody who listens, no agent is started.
      terminal(A, "--manual");
      await vi.waitFor(() => {
        expect(screen()).toContain("CODE=1");
      }, 10_000);
      expect(lines("starts")).toEqual([]);
      spawnSync(tmux ?? "", ["-S", join(home, "outer"), "kill-server"]);

      await daemonProcess(home, [...mode]);
      terminal(A, "--manual");
      await vi.waitFor(async () => {
        expect((await session())?.tracking?.active).toBe(true);
      }, 10_000);
      expect((await session())?.managed).toBeUndefined();
      // Nobody else gets it meanwhile, in a terminal or in the background.
      terminal(A, "--manual");
      await vi.waitFor(() => {
        expect(screen(1)).toContain("CODE=1");
      }, 10_000);
      expect(screen(1)).toContain("already resumed in another terminal");
      expect((await resume(A, "--detach")).code).toBe(1);
      expect(lines("starts")).toEqual([resumeArguments(agent, A).join(" ")]);
      // Another one in the same folder stays its own.
      const started = { source: "resume" };
      await hook(
        ...([home, agent, "SessionStart"] as const),
        payload(agent, "SessionStart", B, started),
      );
      expect((await session(B))?.tracking).toBeNull();
      // No tmux of Matka's was started for any of this.
      const sockets = join(home, ".matka/run/t");
      expect(existsSync(sockets) ? readdirSync(sockets) : []).toEqual([]);
      await new Promise((resolve) => setTimeout(resolve, 1_200));
      finish();
      await vi.waitFor(() => {
        expect(screen()).toContain("CODE=7");
      }, 10_000);
      expect(screen()).toContain("was tracked");
    },
  );

  test("of two terminals at the same moment, one resumes it", async () => {
    const { home, terminal, screen, lines, finish } = world("claude_code");
    await daemonProcess(home, ["--detached"]);
    terminal(A, "--manual");
    terminal(A, "--manual");
    const refused = () =>
      [0, 1].filter((of) => screen(of).includes("already resumed"));
    await vi.waitFor(() => {
      expect(lines("starts")).toHaveLength(1);
      expect(refused()).toHaveLength(1);
    }, 10_000);
    finish();
    await vi.waitFor(() => {
      const codes = [0, 1].map((of) => /CODE=(\d+)/u.exec(screen(of))?.[1]);
      expect(codes.sort()).toEqual(["1", "7"]);
    }, 10_000);
    expect(lines("starts")).toHaveLength(1);
  });

  test("output is kept on only where that is asked for again", async () => {
    const { home, resume, session, cli, finish } = world("claude_code");
    const once = async (...flags: string[]) => {
      const { stdout } = await resume(A, "--detach", ...flags);
      const [, short = ""] = /in run ([\da-f]{8})\./u.exec(stdout) ?? [];
      finish();
      await vi.waitFor(async () => {
        expect((await session())?.status).toBe("ended");
        expect((await cli("sessions")).stdout).not.toMatch(/run [\da-f]{8}/u);
      }, 10_000);
      spawnSync("rm", [join(home, "finish")]);
      return short;
    };
    const first = await once("--keep-output");
    // Nobody asked for this one, although it is the same run.
    expect(await once()).toBe(first);
    expect(await once("--keep-output")).toBe(first);
    await vi.waitFor(async () => {
      const { stdout } = await cli("logs", first);
      expect(stdout).toContain("PRINTED-1");
      expect(stdout).toContain("PRINTED-3");
      expect(stdout).not.toContain("PRINTED-2");
      expect(stdout).toMatch(/PRINTED-1[\s\S]*missing[\s\S]*PRINTED-3/iu);
    }, 10_000);
  });

  test("nothing is started for what does not exist or is open elsewhere", async () => {
    const { home, project, resume, lines, cli } = world("claude_code");
    record("codex", join(home, ".codex"), B, project);
    const refused = async (text: string, ...args: string[]) => {
      const { code, stdout, stderr } = await resume(...args, "--detach");
      expect([code, stdout]).toEqual([1, ""]);
      expect(stderr).toContain(text);
    };
    await refused("has no session", B);
    await refused("Usage", "0000000a");
    expect(
      (
        await matka(home, ["resume", "claude", A, "--detach"], undefined, {
          CLAUDE_CONFIG_DIR: join(home, "work"),
        }).done
      ).stderr,
    ).toContain("has no session");
    expect((await resume(A)).stderr).toContain("needs a terminal");
    mkdirSync(join(home, ".claude/sessions"));
    writeFileSync(
      join(home, `.claude/sessions/${String(process.pid)}.json`),
      JSON.stringify({ pid: process.pid, sessionId: A }),
    );
    await refused("open in another terminal", A);
    spawnSync("rm", ["-r", join(home, ".claude/sessions")]);
    spawnSync("mv", [project, join(home, "gone")]);
    await refused("folder of that session no longer exists", A);
    expect(lines("starts")).toEqual([]);
    expect((await cli("sessions")).stdout).not.toContain("0000000a");
  });

  test("an agent that refuses leaves no live session behind", async () => {
    const { home, resume, session, cli } = world("claude_code");
    writeFileSync(join(home, "fails"), "");
    const { code, stderr } = await resume(A, "--detach");
    expect(code).toBe(1);
    expect(stderr).toMatch(/ended at once.*nothing was resumed/u);
    expect(await session()).toBeUndefined();
    expect((await cli("sessions")).stdout).not.toMatch(/run [\da-f]{8}/u);
    spawnSync("rm", [join(home, "fails")]);
    expect((await resume(A, "--detach")).code).toBe(0);
  });
});
