import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import type { Observation } from "@matka/protocol";
import { describe, expect, onTestFinished, test, vi } from "vitest";
import { parseRun } from "../src/commands/runs.ts";
import { ActivityFeed } from "../src/local/activity.ts";
import { createDaemonClient } from "../src/local/client.ts";
import { startDaemon } from "../src/local/daemon.ts";
import { LogStore } from "../src/logs/store.ts";
import { Runs } from "../src/runtime/runs.ts";
import type { InstallOptions } from "../src/runtime/tmux-install.ts";
import { findTmux, obtainTmux } from "../src/runtime/tmux.ts";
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
const C = "00000000-0000-4000-8000-00000000000c";

const seen = (
  sessionId: string,
  managedRun: string | undefined,
  event?: Observation["event"],
  agent: Observation["agent"] = "claude_code",
): Observation => ({
  ...{ agent, sessionId, occurredAt: new Date().toISOString() },
  ...(managedRun ? { managedRun } : {}),
  ...(event ? { event } : {}),
});
const started = { type: "session.started", source: "startup" } as const;
const ended = { type: "session.ended" } as const;

describe("which session a run has", () => {
  const store = () => {
    const runs = new Runs(temporaryHome());
    onTestFinished(() => {
      runs.close();
    });
    const { id } = runs.create("claude_code");
    return { runs, id };
  };

  test("only a start connects one, and a second open session never does", () => {
    const { runs, id } = store();
    expect(runs.bind(seen(A, id, started))).toBe("refused"); // Not launched.
    expect(runs.running(id)).toBe(true);
    expect(runs.bind(seen(A, id, { type: "prompt.submitted" }))).toBe(
      "refused",
    );
    expect(runs.bind(seen(A, undefined, started))).toBe("refused");
    expect(runs.bind(seen(A, id, started, "codex"))).toBe("refused");
    expect(runs.bind(seen(A, B, started))).toBe("refused");
    expect(runs.bind(seen(A, id, started))).toBe("bound");
    expect(runs.bind(seen(A, id, started))).toBe("known");
    // An agent that A starts inherits A's environment.
    expect(runs.bind(seen(B, id, started))).toBe("refused");
    expect(runs.bind(seen(B, id, ended))).toBe("refused");
    expect(runs.of({ agent: "claude_code", sessionId: A })).toMatchObject({
      id,
      generation: 1,
    });
    expect(runs.of({ agent: "claude_code", sessionId: B })).toBeUndefined();
    expect(runs.of({ agent: "codex", sessionId: A })).toBeUndefined();
  });

  test("the next session of a run gets a new generation", () => {
    const { runs, id } = store();
    runs.running(id);
    runs.bind(seen(A, id, started));
    expect(runs.bind(seen(A, id, ended))).toBe("known");
    expect(runs.of({ agent: "claude_code", sessionId: A })).toBeUndefined();
    expect(runs.bind(seen(B, id, started))).toBe("bound");
    expect(runs.of({ agent: "claude_code", sessionId: B })).toMatchObject({
      generation: 2,
    });
    runs.bind(seen(B, id, ended));
    // The same conversation again is still another stretch of it.
    expect(runs.bind(seen(B, id, started))).toBe("bound");
    expect(runs.of({ agent: "claude_code", sessionId: B })).toMatchObject({
      generation: 3,
    });
    expect(runs.takeAbandoned()).toEqual([]);
    const own = runs.get(id);
    if (own) runs.ended(own, 0);
    expect(runs.takeAbandoned()).toEqual([
      { agent: "claude_code", sessionId: B },
    ]);
    expect(runs.takeAbandoned()).toEqual([]);
    expect(runs.of({ agent: "claude_code", sessionId: B })).toBeUndefined();
    expect(runs.bind(seen(C, id, started))).toBe("refused");
    expect(runs.running(id)).toBe(false);
  });

  test("Codex replaces its session without ending it, Claude Code does not", () => {
    const { runs, id } = store();
    const { id: codex } = runs.create("codex");
    for (const run of [id, codex]) runs.running(run);
    runs.bind(seen(A, id, started));
    runs.bind(seen(A, codex, started, "codex"));
    for (const source of ["clear", "resume"] as const) {
      const next = { type: "session.started", source } as const;
      expect(runs.bind(seen(B, id, next))).toBe("refused");
      expect(runs.bind(seen(B, codex, next, "codex"))).toBe("bound");
      expect(runs.bind(seen(A, codex, next, "codex"))).toBe("bound");
    }
    expect(runs.bind(seen(C, codex, started, "codex"))).toBe("refused");
    expect(runs.of({ agent: "codex", sessionId: A })).toMatchObject({
      generation: 5,
    });
  });

  test("several processes can create the file at once", async () => {
    const home = temporaryHome();
    const code = `const { Runs } = await import(${JSON.stringify(join(dirname(main), "runtime/runs.js"))}); const runs = new Runs(${JSON.stringify(home)}); runs.create("codex"); runs.close();`;
    const { spawn } = await import("node:child_process");
    const codes = await Promise.all(
      Array.from(
        { length: 8 },
        () =>
          new Promise((resolve) => {
            spawn(process.execPath, ["--input-type=module", "-e", code], {
              env: isolated(home),
            }).on("close", resolve);
          }),
      ),
    );
    expect(codes).toEqual(Array(8).fill(0));
    const runs = new Runs(home);
    expect(runs.open()).toHaveLength(8);
    runs.close();
    expect(statSync(join(home, "runs.db")).mode & 0o777).toBe(0o600);
  });
});

test("arguments after the agent are the agent's own", () => {
  const claude = { agent: "claude_code" };
  expect(parseRun(["claude"])).toMatchObject({ detached: false, args: [] });
  expect(parseRun(["claude", "--detach", "-c"])).toEqual({
    ...{ ...claude, detached: true, args: ["-c"], keepOutput: false },
    answers: false,
  });
  expect(parseRun(["claude", "--", "--detach"])).toEqual({
    ...{ ...claude, detached: false, args: ["--detach"], keepOutput: false },
    answers: false,
  });
  expect(
    parseRun(["claude", "--keep-output", "--detach", "--keep-output", "-c"]),
  ).toEqual({
    agent: "claude_code",
    detached: true,
    keepOutput: true,
    answers: false,
    args: ["-c"],
  });
  expect(parseRun(["codex", "resume", "--detach"])).toMatchObject({
    ...{ detached: false, args: ["resume", "--detach"] },
  });
  for (const wrong of [[], ["bash"], ["constructor"], ["codex", "a\0b"]])
    expect(parseRun(wrong)).toBeUndefined();
});

describe("getting tmux", () => {
  const script = (home: string, says: string) => {
    writeFileSync(join(home, "tmux"), `#!/bin/sh\necho "${says}"\n`);
    chmodSync(join(home, "tmux"), 0o755);
  };
  /** An archive like the real one, whose program only knows its version. */
  const archive = (home: string, content = "#!/bin/sh\necho tmux 3.8a\n") => {
    writeFileSync(join(home, "a"), content);
    const { stdout } = spawnSync(
      "tar",
      ["-cz", "--transform", "s/^a$/tmux/", "-C", home, "a"],
      { maxBuffer: 1 << 20 },
    );
    const sent = vi.fn(() => Promise.resolve(new Response(stdout)));
    const digest = createHash("sha256").update(stdout).digest("hex");
    const options = {
      ...{ platform: "linux", arch: "x64", fetch: sent },
      digests: { "tmux-3.8a-linux-x86_64": digest, LICENSES: digest },
    } satisfies InstallOptions;
    return { options, sent };
  };

  test("a recent one is used and nothing is downloaded", async () => {
    const home = temporaryHome();
    const { options, sent } = archive(home);
    for (const [says, version] of [
      ["tmux 3.2a", "3.2"],
      ["tmux next-3.7", "3.7"],
    ] as const) {
      script(home, says);
      await expect(
        obtainTmux({ PATH: home, HOME: home }, join(home, "own"), options),
      ).resolves.toEqual({ path: join(home, "tmux"), version });
    }
    expect(sent).not.toHaveBeenCalled();
    expect(existsSync(join(home, "own"))).toBe(false);
  });

  test("a missing, old or broken one is replaced by Matka's own", async () => {
    for (const says of [undefined, "tmux 3.1c", "something"]) {
      const home = temporaryHome();
      const own = join(home, "m/tools/tmux-3.8a/tmux");
      const env = { HOME: home, MATKA_HOME: join(home, "m") };
      if (says) script(home, says);
      await expect(findTmux({ ...env, PATH: home })).rejects.toThrow(
        "needs tmux 3.2",
      );
      const { options } = archive(home);
      const starts = Array.from({ length: 4 }, () =>
        obtainTmux({ ...env, PATH: home }, undefined, options),
      );
      for (const one of await Promise.all(starts))
        expect(one).toEqual({ path: own, version: "3.8" });
      expect(statSync(join(home, "m")).mode & 0o777).toBe(0o700);
      expect(readdirSync(join(home, "m/tools"))).toEqual(["tmux-3.8a"]);
      expect(existsSync(join(own, "../licenses"))).toBe(true);
      // Found again without a download.
      expect(await findTmux({ ...env, PATH: home })).toMatchObject({
        path: own,
      });
    }
  });

  test("a changed file, no network or another system leaves nothing", async () => {
    const home = temporaryHome();
    const env = { PATH: home, MATKA_HOME: home };
    const { options } = archive(home);
    const cases = [
      [{ ...options, digests: {} }, "not the expected file"],
      [
        { ...options, fetch: () => Promise.reject(new Error("offline")) },
        "could not be downloaded",
      ],
      [
        {
          ...options,
          fetch: () => Promise.resolve(new Response("", { status: 404 })),
        },
        "could not be downloaded",
      ],
      [{ ...options, platform: "win32" }, "no build for win32"],
      [{ ...options, arch: "ia32" }, "no build for linux ia32"],
    ] satisfies [InstallOptions, string][];
    for (const [option, message] of cases)
      await expect(obtainTmux(env, undefined, option)).rejects.toThrow(message);
    expect(existsSync(join(home, "tools"))).toBe(false);
  });
});

test("a Codex agent that Codex starts claims no run", async () => {
  const home = temporaryHome();
  mkdirSync(join(home, ".matka"), { mode: 0o700 });
  const runs = new Runs(join(home, ".matka"));
  const { id } = runs.create("codex");
  runs.running(id);
  runs.close();
  await daemonProcess(home);
  const start = (session: string, env: NodeJS.ProcessEnv, source = "startup") =>
    matka(
      home,
      ["hook", "codex", "SessionStart"],
      JSON.stringify(payload("codex", "SessionStart", session, { source })),
      { MATKA_RUN: id, ...env },
    ).done;
  await start(B, { CODEX_THREAD_ID: A });
  await start(A, {});
  await start(B, { CODEX_THREAD_ID: A }, "resume");
  // No tmux has this run, and whoever has tmux would see that it is gone.
  const env = { PATH: home };
  const listed = async () =>
    (await matka(home, ["sessions"], undefined, env).done).stdout;
  expect(await listed()).toMatch(/0000000a .* tracked, 0 events .*run /u);
  expect(await listed()).toMatch(/0000000b .*not tracked/u);
  // The person clears the session in Codex, which does not end the old one.
  await start(C, {}, "clear");
  expect(await listed()).toMatch(/0000000c .* tracked, 0 events .*run /u);
  expect(await listed()).toMatch(/0000000a {2}ended {2}was tracked/u);
});

test("the feed is bounded and shows hooks of tracked sessions only", async () => {
  const home = join(temporaryHome(), "m");
  const daemon = await startDaemon({ home });
  onTestFinished(() => daemon.close());
  const client = createDaemonClient(home);
  const observe = (sessionId: string, event: Observation["event"]) =>
    client.request("observe", {
      observation: { ...seen(sessionId, undefined, event), hook: "PreToolUse" },
    });
  const tool = { type: "tool.started", tool: "Bash" } as const;
  await observe(A, tool);
  await observe(A, tool);
  await client.request("track", { selector: { id: A } });
  await observe(A, tool);
  await observe(B, { type: "turn.completed" });
  await client.request("untrack", { selector: { id: A } });
  const { entries } = await client.request("activity", { after: 0 });
  expect(entries.map(({ sessionId, what }) => [sessionId, what.kind])).toEqual([
    [A, "discovered"],
    [A, "tracked"],
    [A, "event"],
    [B, "discovered"],
    [A, "untracked"],
  ]);
  expect(JSON.stringify(entries).match(/PreToolUse/gu)).toHaveLength(1);
  const last = entries.at(-1)?.n ?? 0;
  expect((await client.request("activity", { after: last })).entries).toEqual(
    [],
  );

  const feed = new ActivityFeed();
  const { sessions } = await client.request("sessions", {});
  const [view] = sessions;
  if (!view) throw new Error("no session");
  for (let n = 0; n < 500; n++) feed.tracking(view, true);
  expect(feed.after(0)).toHaveLength(200);
  expect(feed.after(499)).toHaveLength(1);
});

test("a daemon that tracks a session is not stopped by accident", async () => {
  const home = temporaryHome();
  const daemon = await daemonProcess(home);
  await hook(home, "codex", "Stop", payload("codex", "Stop", A));
  await matka(home, ["track", A]).done;
  const refused = await matka(home, ["daemon", "stop"]).done;
  expect(refused.code).toBe(1);
  expect(refused.stderr).toContain("matka-cli daemon stop --yes");
  expect((await matka(home, ["daemon", "status"]).done).stdout).toMatch(
    /running, 1 open session seen, 1 tracked[\s\S]*Agents started by Matka: 0/u,
  );
  expect((await matka(home, ["daemon", "stop", "--yes"]).done).code).toBe(0);
  expect((await daemon.done).code).toBe(0);
  expect((await matka(home, ["daemon", "status"]).done).stdout).toContain(
    "not running",
  );
});

// Real tmux from here on. The agent is a script, so this proves nothing about
// Claude Code or Codex.
const tmux = await findBinary("tmux", process.env["PATH"]);
if (!tmux) console.warn("tmux was not found, so managed runs are NOT tested.");

const AGENT = `#!/bin/sh
# Reports like an agent would, with the environment it was given.
report() { printf '%s' "$1" | "$NODE" "$MAIN" hook claude_code "$2"; }
printf '%s\\n' "$@" > "$HOME/args.$MATKA_RUN"
pwd > "$HOME/cwd.$MATKA_RUN"
[ -f "$HOME/start.json" ] && report "$(cat "$HOME/start.json")" SessionStart
echo "MARKER-$MARK"
trap 'echo closed > "$HOME/closed.$MATKA_RUN"; exit 0' HUP TERM
while [ ! -f "$HOME/finish" ]; do sleep 0.1; done
exit 7
`;

describe.skipIf(!tmux)("managed runs in tmux", () => {
  function world() {
    const home = temporaryHome();
    const bin = join(home, "bin");
    mkdirSync(bin);
    for (const name of ["claude", "codex"]) {
      writeFileSync(join(bin, name), AGENT);
      chmodSync(join(bin, name), 0o755);
    }
    const path = [bin, dirname(tmux ?? ""), "/usr/bin", "/bin"].join(":");
    const extra = { PATH: path, NODE: process.execPath, MAIN: main };
    const cli = (args: string[], env: NodeJS.ProcessEnv = {}) =>
      matka(home, args, undefined, { ...extra, ...env }).done;
    const sockets = () => join(home, ".matka/run/t");
    /** A command to one of Matka's own servers, for looking and cleaning. */
    const inside = (name: string, ...args: string[]) =>
      spawnSync(tmux ?? "", ["-S", join(sockets(), name), ...args], {
        encoding: "utf8",
      });
    onTestFinished(() => {
      if (existsSync(sockets()))
        for (const name of readdirSync(sockets())) inside(name, "kill-server");
    });
    const start = async (args: string[], env: NodeJS.ProcessEnv = {}) => {
      const result = await cli(args, env);
      const [, short = ""] = /run ([\da-f]{8})\./u.exec(result.stdout) ?? [];
      return { ...result, short };
    };
    const fileOf = (kind: string, short: string) => {
      const name = readdirSync(home).find(
        (one) => one.startsWith(`${kind}.`) && one.endsWith(short),
      );
      return name && readFileSync(join(home, name), "utf8");
    };
    const begin = (session: string) => {
      writeFileSync(
        join(home, "start.json"),
        JSON.stringify(payload("claude_code", "SessionStart", session)),
      );
    };
    return { ...{ home, cli, inside, start, fileOf, begin, extra }, sockets };
  }

  test("arguments reach the agent unchanged, and nothing is run by a shell", async () => {
    const { cli, start, fileOf, home, sockets, inside } = world();
    const evil = [
      ...["a;", ";", "#(touch pwned)", "$(touch pwned)", "`id`", "#{pid}"],
      ...["", " ", "é🙂", "'\"", "--detach", String.raw`\;`],
    ];
    const { code, short, stderr } = await start([
      ...["run", "claude", "--detach"],
      ...evil,
    ]);
    expect(code, stderr).toBe(0);
    await vi.waitFor(() => {
      expect(fileOf("args", short)).toBe(evil.join("\n") + "\n");
    });
    expect(readdirSync(home).some((name) => name.includes("pwned"))).toBe(
      false,
    );
    expect(statSync(sockets()).mode & 0o777).toBe(0o700);
    // No key opens a shell or a command prompt.
    const keys = inside(short, "list-keys", "-T", "prefix").stdout;
    expect(keys.trim().split("\n")).toHaveLength(3);
    expect(keys).not.toMatch(/new-window|split|command-prompt|respawn/u);
    expect(
      (await cli(["run", "claude", "--detach", "x".repeat(20_000)])).stderr,
    ).toContain("too long");
  });

  test("a folder name is not a tmux format", async () => {
    const { home, extra, fileOf } = world();
    const cwd = mkdtempSync(join(home, "#(touch pwned) ;"));
    const result = spawnSync(
      process.execPath,
      [main, "run", "codex", "--detach"],
      { cwd, env: isolated(home, extra), encoding: "utf8" },
    );
    const [, short = ""] = /run ([\da-f]{8})\./u.exec(result.stdout) ?? [];
    await vi.waitFor(() => {
      expect(fileOf("cwd", short)).toBe(cwd + "\n");
    });
    expect(existsSync(join(cwd, "pwned"))).toBe(false);
  });

  test("starts at the same time share one daemon", async () => {
    const { cli, start, inside } = world();
    const starts = await Promise.all([
      ...["claude", "codex", "claude"].map((agent) =>
        start(["run", agent, "--detach"]),
      ),
      cli(["--detach"]),
    ]);
    expect(starts.map(({ code }) => code)).toEqual([0, 0, 0, 0]);
    const listed = (await cli(["sessions"])).stdout;
    expect(listed.match(/^run [\da-f]{8}/gmu)).toHaveLength(3);
    expect(
      inside("daemon", "list-panes", "-a").stdout.trim().split("\n"),
    ).toHaveLength(1);
    expect((await cli(["--detach"])).stdout).toContain("already runs");
  });

  test("only the session that its own hook proves is tracked", async () => {
    const { cli, start, begin, home } = world();
    begin(A);
    const { short } = await start(["run", "claude", "--detach"]);
    await vi.waitFor(
      async () => {
        expect((await cli(["sessions"])).stdout).toMatch(
          new RegExp(`0000000a .* tracked, 0 events .*run ${short}`, "u"),
        );
      },
      { timeout: 10_000 },
    );
    // Same folder, same agent, but started by hand.
    const sent = matka(
      home,
      ["hook", "claude_code", "SessionStart"],
      JSON.stringify(payload("claude_code", "SessionStart", B)),
    );
    await sent.done;
    // And one that inherited the run, as an agent started by the agent would.
    const [full = ""] = readdirSync(home)
      .filter((name) => name.startsWith("args."))
      .map((name) => name.slice(5));
    await matka(
      home,
      ["hook", "claude_code", "SessionStart"],
      JSON.stringify(payload("claude_code", "SessionStart", C)),
      { MATKA_RUN: full },
    ).done;
    const rows = (await cli(["sessions"])).stdout.split("\n");
    for (const id of ["0000000b", "0000000c"]) {
      const row = rows.find((line) => line.includes(id));
      expect(row).toContain("not tracked");
      expect(row).not.toContain("run ");
    }
    // This agent never reports its own end, but its launcher sees it.
    await cli(["stop", short, "--yes"]);
    await vi.waitFor(async () => {
      expect((await cli(["sessions"])).stdout).toMatch(
        /0000000a .*ended {2}was tracked/u,
      );
    }, 10_000);
  });

  test("stopping one run leaves the others and foreign tmux servers alone", async () => {
    const { cli, start, inside, fileOf, home, sockets } = world();
    const own = join(home, "own.sock");
    const foreign = (...args: string[]) =>
      spawnSync(tmux ?? "", ["-f", "/dev/null", "-S", own, ...args], {
        encoding: "utf8",
      });
    foreign("new-session", "-d", "-s", "matka", "sleep 60");
    onTestFinished(() => void foreign("kill-server"));
    const [one, two] = [
      await start(["run", "claude", "--detach"]),
      await start(["run", "claude", "--detach"]),
    ];
    const ask = await cli(["stop", one.short]);
    expect(ask).toMatchObject({ code: 1, stdout: "" });
    expect(ask.stderr).toContain(`matka-cli stop ${one.short} --yes`);
    expect(inside(one.short, "has-session").status).toBe(0);
    expect((await cli(["stop", one.short, "--yes"])).stdout).toContain(
      "Stopped",
    );
    // The agent was told, not just killed.
    expect(fileOf("closed", one.short)).toBe("closed\n");
    expect(inside(one.short, "has-session").status).not.toBe(0);
    expect(inside(two.short, "has-session").status).toBe(0);
    expect(foreign("has-session").status).toBe(0);
    expect((await cli(["stop", one.short, "--yes"])).stderr).toContain(
      "No such run",
    );
    // Stopping the daemon does not stop agents, which are still listed.
    expect((await cli(["daemon", "stop"])).stdout).toContain("1 agent goes on");
    expect((await cli(["sessions"])).stderr).toContain(`run ${two.short}`);
    const three = await start(["run", "codex", "--detach"]);
    expect(readdirSync(sockets()).sort()).toEqual(
      ["daemon", two.short, three.short].sort(),
    );
  });

  test("a daemon in a terminal gives way only while nothing depends on it", async () => {
    const { cli, home } = world();
    const daemon = await daemonProcess(home);
    await hook(home, "codex", "Stop", payload("codex", "Stop", A));
    await cli(["track", A]);
    for (const args of [["--detach"], ["run", "claude", "--detach"]]) {
      const refused = await cli(args);
      expect(refused).toMatchObject({ code: 1, stdout: "" });
      expect(refused.stderr).toContain("Nothing was changed");
    }
    expect((await cli(["events", A])).code).toBe(0);
    await cli(["untrack", A]);
    expect((await cli(["--detach"])).stdout).toContain("moved");
    expect(await daemon.done).toMatchObject({
      ...{ code: 0, stdout: "The daemon moved to the background.\n" },
    });
    expect((await cli(["status"])).stdout).toContain("in the background");
  });

  test("a daemon starts in the background while the last one still ends", async () => {
    const { cli, home, inside, sockets } = world();
    expect((await cli(["--detach"])).code).toBe(0);
    const socket = join(sockets(), "daemon");
    expect((await cli(["daemon", "stop"])).code).toBe(0);
    await vi.waitFor(
      () => expect(inside("daemon", "has-session").status).not.toBe(0),
      10_000,
    );
    // Takes its place for a while, as one that sends its last events does.
    const last = spawnSync(
      tmux ?? "",
      [
        "-f",
        "/dev/null",
        "-S",
        socket,
        "new-session",
        "-d",
        "-s",
        "matka",
        "sleep 1",
      ],
      { env: isolated(home) },
    );
    expect(last.status).toBe(0);
    expect((await cli(["--detach"])).stdout).toContain("in the background");
    expect((await cli(["status"])).stdout).toContain("in the background");
  });

  test("a run survives its terminal and reports how it ended", async () => {
    const { home, extra, start, inside, sockets, cli } = world();
    const terminal = join(home, "terminal.sock");
    // A tmux of the test plays the person's terminal.
    const outer = (...args: string[]) =>
      spawnSync(tmux ?? "", ["-f", "/dev/null", "-S", terminal, ...args], {
        env: isolated(home, { ...extra, MARK: "one" }),
        cwd: home,
        encoding: "utf8",
      });
    const screen = () => outer("capture-pane", "-p").stdout;
    outer("new-session", "-d", "-x", "90", "-y", "20", "sh");
    onTestFinished(() => void outer("kill-server"));
    const type = (text: string) => outer("send-keys", text, "Enter");
    type(`"$NODE" "$MAIN" run claude`);
    await vi.waitFor(() => expect(screen()).toContain("MARKER-one"), 15_000);
    const [short = ""] = readdirSync(sockets()).filter(
      (name) => name !== "daemon",
    );
    // The first prefix is taken by the outer tmux, as for a person.
    outer("send-keys", "C-b");
    outer("send-keys", "d");
    await vi.waitFor(
      () => expect(screen()).toContain(`matka-cli attach ${short}`),
      10_000,
    );
    type(`"$NODE" "$MAIN" attach ${short}`);
    await vi.waitFor(() => {
      expect(inside(short, "list-clients").stdout).not.toBe("");
    }, 10_000);
    // The whole terminal disappears, as with a closed window or lost SSH.
    outer("kill-server");
    await vi.waitFor(() => {
      expect(inside(short, "list-clients").stdout).toBe("");
    }, 10_000);
    expect(inside(short, "has-session").status).toBe(0);
    expect((await cli(["status"])).stdout).toContain("in the background");

    outer("new-session", "-d", "-x", "90", "-y", "20", "sh");
    type(`"$NODE" "$MAIN" attach ${short}; echo "code $?"`);
    await vi.waitFor(() => expect(screen()).toContain("MARKER-one"), 10_000);
    writeFileSync(join(home, "finish"), "");
    await vi.waitFor(() => {
      expect(screen()).toContain("ended with code 7");
      expect(screen()).toContain("code 7\n");
    }, 10_000);
    expect((await start(["attach", short])).code).toBe(1);
  });

  test("the interface keeps its daemon until it closes, and lends its terminal", async () => {
    const { home, extra, inside, sockets, cli } = world();
    const terminal = join(home, "terminal.sock");
    const outer = (...args: string[]) =>
      spawnSync(tmux ?? "", ["-f", "/dev/null", "-S", terminal, ...args], {
        env: isolated(home, { ...extra, MARK: "two" }),
        cwd: home,
        encoding: "utf8",
      });
    const screen = () => outer("capture-pane", "-p").stdout;
    const shows = (text: string) =>
      vi.waitFor(() => {
        expect(screen()).toContain(text);
      }, 15_000);
    /** The interface hides arguments while they are typed. */
    const type = async (text: string, visible = text) => {
      outer("send-keys", "-l", text);
      await shows(visible);
      outer("send-keys", "Enter");
    };
    onTestFinished(() => void outer("kill-server"));
    outer("new-session", "-d", "-x", "90", "-y", "36", "sh");
    await type(`"$NODE" "$MAIN"; stty -a | grep -o " -*icanon"`);
    await shows("Daemon running until its terminal closes");
    await hook(home, "codex", "Stop", payload("codex", "Stop", A));
    await shows("Codex 0000000a  session seen");
    await type("/exit");
    await shows(" icanon");
    expect((await cli(["status"])).stdout).toContain("not running");

    outer("kill-server");
    outer("new-session", "-d", "-x", "90", "-y", "36", "sh");
    await type(`"$NODE" "$MAIN"`);
    await shows("Daemon running until its terminal closes");
    await type("/run claude", "/run ••••••");
    await shows("MARKER-two");
    expect(screen()).not.toContain("Daemon running");
    outer("send-keys", "C-b");
    outer("send-keys", "d");
    // Back in the interface, now with the daemon in the background.
    await shows("goes on in the background");
    await shows("Daemon running in the background");
    await type("/exit");
    await vi.waitFor(() => {
      expect(
        outer("display-message", "-p", "#{pane_current_command}").stdout +
          screen(),
      ).toMatch(/^sh\n/u);
    }, 10_000);
    expect((await cli(["status"])).stdout).toContain("in the background");
    const [short = ""] = readdirSync(sockets()).filter(
      (name) => name !== "daemon",
    );
    expect(inside(short, "has-session").status).toBe(0);
  });

  test("an agent that ends at once is not reported as started", async () => {
    const { cli, home } = world();
    writeFileSync(join(home, "finish"), "");
    const result = await cli(["run", "claude", "--detach"]);
    expect(result).toMatchObject({ code: 1, stdout: "" });
    expect(result.stderr).toContain("ended at once with code 7");
  });

  test("without a terminal, nothing is started or opened", async () => {
    const { cli, home } = world();
    expect((await cli(["run", "claude"])).stderr).toContain("--detach");
    expect((await cli(["attach", "00000000"])).stderr).toContain("terminal");
    expect(
      (await cli(["run", "claude", "--detach"], { CLAUDECODE: "1" })).code,
    ).toBe(1);
    expect(existsSync(join(home, ".matka/runs.db"))).toBe(false);
  });

  test("a run whose tmux was killed is not shown as running", async () => {
    const { cli, start, inside } = world();
    const { short } = await start(["run", "claude", "--detach"]);
    const pid = Number(
      inside(short, "display-message", "-p", "#{pid}").stdout.trim(),
    );
    process.kill(pid, "SIGKILL");
    await vi.waitFor(async () => {
      expect((await cli(["sessions"])).stdout).not.toContain(short);
    }, 15_000);
  });
});

describe.skipIf(!tmux)("keeping the output of a real run", () => {
  const script = (home: string, lines: string[]) => {
    writeFileSync(join(home, "claude"), ["#!/bin/sh", ...lines].join("\n"), {
      mode: 0o755,
    });
    return `${home}:${process.env["PATH"] ?? ""}:/usr/bin:/bin`;
  };
  const output = async (home: string, run: string, PATH: string) =>
    (await matka(home, ["logs", run], undefined, { PATH }).done).stdout;
  async function begin(lines: string[], ...marks: string[]) {
    // Quotes and spaces must reach the receiver unchanged.
    const parent = temporaryHome();
    const home = join(parent, `it's $(touch x) "a" #S %H`);
    mkdirSync(home, { mode: 0o700 });
    const PATH = script(home, lines);
    onTestFinished(async () => {
      await matka(home, ["daemon", "stop", "--yes"], undefined, { PATH }).done;
    });
    const started = await matka(
      home,
      ["run", "claude", "--detach", ...marks],
      ...([undefined, { PATH }] as const),
    ).done;
    const run = /matka-cli attach (\w{8})/u.exec(started.stdout)?.[1] ?? "";
    expect([started.stderr, run]).toEqual([
      "",
      expect.stringMatching(/^\w{8}$/u),
    ]);
    return { home, PATH, run, said: started.stdout, parent };
  }

  test("has the first and the last line, cleaned, and is marked as ended", async () => {
    const { home, PATH, run, said, parent } = await begin(
      [
        `printf 'FIRST-MARK\\n\\033]0;title\\007token=abcdef12345\\n'`,
        `env | grep -c MATKA_CAPTURE`,
        `stty size; sleep 2; printf 'LAST-MARK'`,
      ],
      "--keep-output",
    );
    expect(said).toContain("cannot find every one");
    await vi.waitFor(
      async () => {
        expect(await output(home, run, PATH)).toContain("The run has ended");
      },
      { timeout: 15_000, interval: 300 },
    );
    const text = await output(home, run, PATH);
    expect(text).toMatch(
      /^FIRST-MARK\ntoken=\[hidden\]\n0\n40 120\nLAST-MARK\n/u,
    );
    expect(text).not.toContain("title");
    expect(text).toContain("Nothing is sent.");
    expect(readdirSync(parent)).toHaveLength(1);
    expect(existsSync(join(home, "x"))).toBe(false);
  });

  test("starts later, pauses, survives a killed receiver, and is deleted", async () => {
    const { home, PATH, run } = await begin([
      `n=0; while :; do n=$((n+1)); echo "tick-$n-"; sleep 0.1; done`,
    ]);
    const say = (...args: string[]) =>
      matka(home, ["logs", ...args], undefined, { PATH }).done;
    expect((await say()).stdout).toContain("No terminal output is kept");
    expect((await say(run)).code).toBe(1);
    expect((await say(run, "keep")).stdout).toContain("from now on");
    const ticks = async () =>
      [...(await output(home, run, PATH)).matchAll(/tick-(\d+)-/gu)].map(
        ([, n]) => Number(n),
      );
    await vi.waitFor(async () => {
      expect((await ticks()).length).toBeGreaterThan(3);
    }, 10_000);
    expect((await ticks())[0]).toBeGreaterThan(1);

    const store = new LogStore(join(home, ".matka"));
    onTestFinished(() => {
      store.close();
    });
    const pid = () => store.captures()[0]?.pid ?? 0;
    const first = pid();
    process.kill(first, "SIGKILL");
    await vi.waitFor(
      () => {
        expect(pid()).not.toBe(first);
        expect(store.captures()[0]?.gaps).toBe(1);
      },
      { timeout: 15_000, interval: 100 },
    );
    expect(await output(home, run, PATH)).toContain("was interrupted");

    expect((await say(run, "pause")).stdout).toContain("Paused.");
    await new Promise((resolve) => setTimeout(resolve, 600));
    const before = await ticks();
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(await ticks()).toEqual(before);
    await say(run, "keep");
    await vi.waitFor(async () => {
      expect(await output(home, run, PATH)).toContain("was paused");
      expect((await ticks()).length).toBeGreaterThan(before.length);
    }, 10_000);
    // No line was received twice.
    const all = await ticks();
    expect(new Set(all).size).toBe(all.length);

    // This machine is not paired, so there is nobody to send it to.
    expect((await say(run, "upload")).code).toBe(1);
    expect((await say(run, "delete")).code).toBe(1);
    expect((await say(run, "delete", "--yes")).stdout).toBe("Deleted.\n");
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(store.captures()).toEqual([]);
    expect(
      (await matka(home, ["stop", run, "--yes"], undefined, { PATH }).done)
        .code,
    ).toBe(0);
  });
});
