import { execFile } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { AgentKind, Observation } from "@matka/protocol";
import fc from "fast-check";
import type { Tmux } from "../../../../../apps/cli/src/runtime/tmux.ts";
import { until } from "../../../../../apps/server/test/helpers/device.ts";
import { check, same, type Family } from "../../family.ts";

// The compiled CLI, exactly as it is installed.
const dist = (path: string) =>
  new URL(`../../../../../apps/cli/dist/${path}`, import.meta.url).href;
const { Runs } = (await import(
  dist("runtime/runs.js")
)) as typeof import("../../../../../apps/cli/src/runtime/runs.ts");
const { end, findTmux, host, isAlive, socketFor } = (await import(
  dist("runtime/tmux.js")
)) as typeof import("../../../../../apps/cli/src/runtime/tmux.ts");

type ManagedRun = Parameters<InstanceType<typeof Runs>["ended"]>[0];

const some = <T extends string>(...values: T[]) => fc.constantFrom(...values);
const index = (max: number) => fc.nat({ max });
const agent = some("claude_code", "codex");
const which = { run: index(4), by: index(2) };

const identity = fc.record({
  kind: fc.constant("identity"),
  steps: fc.array(
    fc.oneof(
      {
        weight: 3,
        arbitrary: fc.record({ do: some("create"), agent, by: index(2) }),
      },
      { weight: 3, arbitrary: fc.record({ do: some("running"), ...which }) },
      {
        weight: 9,
        arbitrary: fc.record({
          ...{ do: some("hook"), ...which, session: index(3) },
          /** Mostly the run's own agent. */
          own: fc.oneof(
            { weight: 6, arbitrary: fc.constant(true) },
            { weight: 1, arbitrary: fc.constant(false) },
          ),
          event: some(
            ...["startup", "startup", "resume", "clear", "compact"],
            ...["other", "ended"],
          ),
        }),
      },
      {
        weight: 2,
        arbitrary: fc.record({
          ...{ do: some("end"), ...which },
          code: fc.constantFrom(0, 1, 137, null),
        }),
      },
      {
        weight: 2,
        arbitrary: fc.record({
          do: some("reopen", "abandoned", "abandoned"),
          by: index(2),
        }),
      },
      {
        weight: 4,
        arbitrary: fc.record({
          ...{ do: some("resume"), agent, by: index(2), session: index(3) },
        }),
      },
      {
        weight: 1,
        arbitrary: fc.record({
          do: some("wait"),
          hours: fc.constantFrom(1, 23, 24, 25, 2_159, 2_161),
        }),
      },
      {
        weight: 1,
        arbitrary: fc.record({
          do: some("unknown run", "no run"),
          by: index(2),
        }),
      },
    ),
    { minLength: 5, maxLength: 40 },
  ),
});

/** What a shell, tmux or a careless program would change. */
const awkward = [
  ...["", " ", ";", "a;", "\\;", "$(touch made)", "`touch made`", "$HOME"],
  ...["'", '"', "a b", "--", "-h", "#{pane_id}", "#(touch made)", "%1", "*"],
  ...["größe 日本語 👩‍💻", "a\nb", "\t", "~", "!!", "&& touch made", "\\"],
  ...["{", "}", "C-b", "kill-server", "a=b", "x".repeat(2_000)],
] as const;
const terminals = fc.record({
  kind: fc.constant("terminals"),
  args: fc.array(fc.array(index(awkward.length - 1), { maxLength: 6 }), {
    minLength: 1,
    maxLength: 3,
  }),
  /** The name of the folder that the agent starts in. */
  folder: some("plain", "with space", "#{pane_id}", "$(touch made)", "é;"),
  /** Which is ended first, and how. */
  first: index(2),
  how: some("stop", "stop twice", "a name that is not there"),
  /** As if Matka was started in the person's own tmux. */
  nested: fc.boolean(),
});
type Of<T> = T extends fc.Arbitrary<infer U> ? U : never;

type Model = {
  id: string;
  agent: AgentKind;
  state: "starting" | "running" | "ended";
  startedAt: number;
  endedAt: number;
  exitCode: number | null;
  session: string | null;
  open: boolean;
  /** Started to resume its session, which has not confirmed that yet. */
  expected: boolean;
  generation: number;
};
const HOUR = 3_600_000;

/** Commands, launchers and the daemon all use the store at the same time. */
function identityScenario({ steps }: Of<typeof identity>, home: string) {
  let now = Date.parse("2026-01-01T00:00:00.000Z");
  const store = () => new Runs(home, () => now);
  const users = [store(), store(), store()];
  let runs: Model[] = [];
  const at = (by: number) => {
    const found = users[by];
    if (!found) throw new Error("No such process");
    return found;
  };
  const say = (
    by: number,
    managedRun: string | undefined,
    kind: AgentKind,
    sessionId: string,
    event: object,
  ) =>
    at(by).bind({
      ...{ agent: kind, sessionId, event },
      // Never before the start of a run, whose clock may be a little ahead.
      occurredAt: new Date(now + 60_000).toISOString(),
      ...(managedRun === undefined ? {} : { managedRun }),
    } as unknown as Observation);
  /** The rules of docs/architecture for a claim, in the order of the text. */
  function claim(run: Model, agent: AgentKind, session: string, event: string) {
    // All terminals of Codex share the hooks of the first one's server.
    const own =
      agent === "codex"
        ? runs.find(
            (one) =>
              one.agent === agent &&
              one.state === "running" &&
              (one.open || one.expected) &&
              one.session === session,
          )
        : undefined;
    run = own ?? run;
    if (run.state !== "running" || run.agent !== agent) return "refused";
    const starts = event !== "other" && event !== "ended";
    const isItsOwn = run.session === session;
    if (run.expected) {
      if (event !== "resume" || !isItsOwn) return "refused";
      Object.assign(run, { expected: false, open: true });
      run.generation++;
      return "resumed";
    }
    if (isItsOwn && run.open) {
      if (event === "ended") run.open = false;
      return "known";
    }
    if (!starts) return isItsOwn ? "known" : "refused";
    const mayReplace =
      agent === "codex" && (event === "clear" || event === "resume");
    if (run.open && !mayReplace) return "refused";
    Object.assign(run, { session, open: true });
    run.generation++;
    return "bound";
  }
  try {
    for (const step of steps) {
      const run = "run" in step ? runs[step.run % runs.length] : undefined;
      if (step.do === "create" && "agent" in step) {
        runs = runs.filter(
          ({ state, endedAt, session }) =>
            state !== "ended" ||
            endedAt >= now - (session === null ? 24 : 90 * 24) * HOUR,
        );
        const made = at(step.by).create(step.agent);
        same([made.state, made.agent], ["starting", step.agent], "A new run");
        check(!runs.some(({ id }) => id === made.id), "The same ID again");
        runs.push({
          ...{ id: made.id, agent: step.agent, state: "starting" },
          ...{ startedAt: now, endedAt: 0, exitCode: null },
          ...{ session: null, open: false, expected: false, generation: 0 },
        });
      } else if (step.do === "wait" && "hours" in step)
        now += step.hours * HOUR;
      else if (step.do === "reopen" && "by" in step) {
        at(step.by).close();
        users[step.by] = store();
      } else if (step.do === "abandoned" && "by" in step) {
        const left = runs.filter(
          ({ state, open }) => state === "ended" && open,
        );
        same(
          at(step.by)
            .takeAbandoned()
            .map(({ agent, sessionId }) => agent + sessionId)
            .sort(),
          left.map(({ agent, session }) => agent + (session ?? "")).sort(),
          "Sessions whose agent is gone",
        );
        for (const one of left) one.open = false;
      } else if (step.do === "unknown run" && "by" in step)
        same(
          say(step.by, "gone", "codex", "s0", {
            ...{ type: "session.started", source: "startup" },
          }),
          "refused",
          "A run that is not there",
        );
      else if (step.do === "no run" && "by" in step)
        same(
          say(step.by, undefined, "codex", "s0", {
            ...{ type: "session.started", source: "startup" },
          }),
          "refused",
          "A session that Matka did not start",
        );
      else if (run && step.do === "running" && "by" in step) {
        same(
          at(step.by).running(run.id),
          run.state === "starting",
          "Started once, and never after it was stopped",
        );
        if (run.state === "starting") run.state = "running";
      } else if (step.do === "resume" && "session" in step && "agent" in step) {
        const { agent } = step;
        const session = `s${String(step.session)}`;
        const alike = runs.filter(
          (one) => one.agent === agent && one.session === session,
        );
        const live = alike.filter(
          ({ state, open, expected }) =>
            state !== "ended" && (open || expected),
        );
        const { run: made, isLive } = at(step.by).resume({
          ...{ agent, sessionId: session },
        });
        same(isLive, live.length > 0, "One that is open is not started again");
        if (isLive) {
          check(
            live.some(({ id }) => id === made.id),
            "Another run is open",
          );
          continue;
        }
        const known = alike
          .filter(({ state }) => state === "ended")
          .sort((a, b) => b.startedAt - a.startedAt);
        const newest = known.filter(
          ({ startedAt }) => startedAt === known[0]?.startedAt,
        );
        let mine = newest.find(({ id }) => id === made.id);
        if (known.length) check(mine !== undefined, "It has another run now");
        else {
          // Making a new one also forgets what is very old.
          runs = runs.filter(
            ({ state, endedAt, session: of }) =>
              state !== "ended" ||
              endedAt >= now - (of === null ? 24 : 90 * 24) * HOUR,
          );
          mine = {
            ...{ id: made.id, agent, state: "starting", startedAt: 0 },
            ...{ endedAt: 0, exitCode: null, session, open: false },
            ...{ expected: true, generation: 0 },
          };
          runs.push(mine);
        }
        check(made.startedAt >= now, "A start that looks like the one before");
        if (mine)
          Object.assign(mine, {
            ...{ state: "starting", startedAt: made.startedAt, session },
            ...{ exitCode: null, open: false, expected: true },
          });
      } else if (run && step.do === "end" && "code" in step) {
        // A launcher from before the last start has nothing to say any more.
        const old = { ...at(step.by).get(run.id), id: run.id } as ManagedRun;
        at(step.by).ended({ ...old, startedAt: run.startedAt - 1 }, 99);
        same(at(step.by).get(run.id)?.state, run.state, "An old launcher");
        at(step.by).ended(old, step.code);
        if (run.state !== "ended")
          Object.assign(run, {
            ...{ state: "ended", endedAt: now, exitCode: step.code },
            expected: false,
          });
      } else if (run && step.do === "hook" && "event" in step) {
        const other = run.agent === "codex" ? "claude_code" : "codex";
        const agent = step.own ? run.agent : other;
        const session = `s${String(step.session)}`;
        const expected = claim(run, agent, session, step.event);
        const event =
          step.event === "other"
            ? { type: "turn.completed" }
            : step.event === "ended"
              ? { type: "session.ended" }
              : { type: "session.started", source: step.event };
        same(
          say(step.by, run.id, agent, session, event),
          expected,
          `A claim with ${step.event}`,
        );
      }
      // Every process sees the same, at once.
      for (const user of users) {
        for (const one of runs) {
          const got = user.get(one.id);
          same(
            got && [got.state, got.exitCode, got.session, got.sessionOpen],
            [one.state, one.exitCode, one.session, one.open],
            "A run",
          );
          same(got?.generation, one.generation, "Generation");
        }
        same(
          user.open().map(({ id }) => id),
          runs
            .filter(({ state }) => state !== "ended")
            .sort((a, b) => b.startedAt - a.startedAt || (a.id < b.id ? -1 : 1))
            .map(({ id }) => id),
          "Those that may be alive",
        );
        for (const session of ["s0", "s1", "s2", "s3"])
          for (const agent of ["claude_code", "codex"] as const) {
            const live = runs.filter(
              (one) =>
                one.state === "running" &&
                one.open &&
                one.agent === agent &&
                one.session === session,
            );
            const found = user.of({ agent, sessionId: session })?.id;
            if (live.length)
              check(
                live.some(({ id }) => id === found),
                "The run of a session",
              );
            else same(found, undefined, "A run of nobody");
          }
      }
    }
  } finally {
    for (const user of users) user.close();
  }
}

const tell = (tmux: Tmux, socket: string, ...args: string[]) =>
  new Promise<string>((resolve) => {
    execFile(
      tmux.path,
      ["-f", "/dev/null", "-S", socket, ...args],
      (_error, output) => {
        resolve(output.trim());
      },
    );
  });

/** Real tmux. Somebody else's server stands next to those of the runs. */
async function terminalScenario(
  { args, folder, first, how, nested }: Of<typeof terminals>,
  { tmux, home, foreign }: { tmux: Tmux; home: string; foreign: string },
) {
  const cwd = join(home, folder);
  mkdirSync(cwd, { recursive: true });
  const runs = args.map((indexes, n) => ({
    socket: socketFor(home, `r${String(n)}`),
    out: join(home, `out${String(n)}`),
    args: indexes.map((at) => awkward[at] ?? ""),
  }));
  mkdirSync(dirname(socketFor(home, "x")), { recursive: true, mode: 0o700 });
  try {
    const started = await Promise.all(
      runs.map(({ socket, out, args: list }) =>
        host(tmux, {
          ...{ socket, cwd },
          env: {
            ...{ PATH: process.env["PATH"], TERM: "xterm-256color", OUT: out },
            ...(nested
              ? { TMUX: `${foreign},1,0`, TMUX_PANE: "%0", MATKA_RUN: "outer" }
              : {}),
          },
          command: [
            ...["/bin/sh", "-c"],
            'printf "%s\\0" "$PWD" "$TMUX" "${MATKA_RUN-none}" "$@" > "$OUT.part"; mv "$OUT.part" "$OUT"; exec sleep 60',
            ...["sh", ...list],
          ],
        }),
      ),
    );
    same(
      started,
      runs.map(() => true),
      "Starting",
    );
    for (const { socket, out, args: list } of runs) {
      await until(() => existsSync(out), "the program's arguments", 15_000);
      const [where, inside, outer, ...got] = readFileSync(out, "utf8")
        .split("\0")
        .slice(0, -1);
      same(got, list, "Arguments");
      same(where, cwd, "Folder");
      check(
        inside?.startsWith(socket + ","),
        "In another tmux: " + (inside ?? ""),
      );
      same(outer, "none", "The run around it");
    }
    check(!existsSync(join(cwd, "made")), "Something was run by a shell");
    const target = runs[first % runs.length];
    if (!target) return;
    // The same name twice would mix two agents.
    same(
      await host(tmux, {
        ...{ socket: target.socket, cwd, env: process.env },
        command: ["/bin/sh", "-c", "exec sleep 60"],
      }),
      false,
      "A server that already runs",
    );
    if (how === "a name that is not there")
      same(await end(tmux, socketFor(home, "none")), false, "Ending nothing");
    else {
      same(await end(tmux, target.socket), true, "Ending");
      if (how === "stop twice")
        same(await end(tmux, target.socket), false, "Ending again");
    }
    for (const run of runs)
      same(
        await isAlive(tmux, run.socket),
        how === "a name that is not there" || run !== target,
        "Alive",
      );
    same(
      await tell(tmux, foreign, "list-sessions", "-F", "#{session_name}"),
      "somebody",
      "Somebody else's tmux",
    );
  } finally {
    await Promise.all(runs.map(({ socket }) => end(tmux, socket)));
  }
}

export const runs: Family = {
  id: "runs",
  title: "Managed runs: which session belongs to which run, and private tmux",
  minimum: 1_500,
  environment:
    "Real: SQLite opened by three users at once, tmux servers with real programs. Simulated: the clock, the agents and their hooks",
  database: false,
  async open() {
    const root = mkdtempSync(join(tmpdir(), "matka-gate-runs-"));
    const tmux = await findTmux(process.env);
    const foreign = join(root, "foreign");
    await tell(
      tmux,
      foreign,
      "new-session",
      "-d",
      "-s",
      "somebody",
      "sleep 900",
    );
    let serial = 0;
    return {
      scenarios: fc.oneof(
        { weight: 6, arbitrary: identity },
        { weight: 1, arbitrary: terminals },
      ),
      async run(scenario) {
        const home = join(root, String(++serial));
        mkdirSync(home);
        try {
          if (scenario.kind === "identity")
            identityScenario(scenario as unknown as Of<typeof identity>, home);
          else
            await terminalScenario(
              scenario as unknown as Of<typeof terminals>,
              { tmux, home, foreign },
            );
        } finally {
          rmSync(home, { recursive: true, force: true });
        }
      },
      async close() {
        await tell(tmux, foreign, "kill-server");
        rmSync(root, { recursive: true, force: true });
      },
    };
  },
};
