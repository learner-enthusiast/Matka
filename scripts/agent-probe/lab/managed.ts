import { until, type Bench, type Json } from "./bench.ts";
import type { Matka } from "./matka.ts";

type Options = {
  bench: Bench;
  matka: Matka;
  agent: "claude" | "codex";
  /** Arguments that make the agent take one prompt without its interface. */
  headless: (prompt: string) => string[];
  /** Runs one turn of an agent that Matka did not start. */
  byHand: () => Promise<unknown>;
};

/**
 * Real agents in Matka's private tmux. They use their own headless modes, so
 * nothing is typed and no trust question is skipped.
 */
export async function managedRun(options: Options): Promise<Json> {
  const { matka, agent, headless, byHand } = options;
  const lines = () => matka.run("sessions").text.split("\n");
  const start = (...args: string[]) => {
    const { code, text } = matka.run("run", agent, "--detach", ...args);
    const short = /run ([\da-f]{8})\./u.exec(text)?.[1];
    if (code !== 0 || !short) throw new Error("Not started: " + text);
    return short;
  };
  const rowOf = (short: string) =>
    lines().find((line) => line.includes(`run ${short}`));
  const words = (line: string | undefined) =>
    line?.split("  ").slice(1, 3).join(", ") ?? "not listed";

  const working = start(...headless("LAB:hang"));
  const identified = await until(
    "identified",
    () => {
      const row = rowOf(working);
      return row?.includes(" tracked, ") && row;
    },
    30_000,
  );
  await byHand();
  const others = lines().filter((line) => !line.includes(`run ${working}`));
  const id = identified.split("  ")[0] ?? "";
  const stopped = matka.run("stop", working, "--yes").code;
  const afterStop = await until("end", () => {
    const row = lines().find((line) => line.startsWith(id));
    return row?.includes("ended") && row;
  });

  // The agent starts another agent, which inherits its environment.
  const parent = start(...headless("LAB:nested"));
  await until("nested end", () => !rowOf(parent), 60_000);
  const nested = lines().filter(
    (line) => !others.includes(line) && !line.startsWith(id),
  );

  // The agent's own interface, with nobody there to answer its questions.
  // On its first start, Claude Code gives up when its service is unreachable.
  let withInterface: Json = {
    interface: matka.run("run", agent, "--detach").text,
  };
  const waiting = /run ([\da-f]{8})\./u.exec(
    String(withInterface["interface"]),
  )?.[1];
  if (waiting)
    withInterface = {
      interface: rowOf(waiting)?.split("  ").slice(1).join(", "),
      stoppedInterface: matka.run("stop", waiting, "--yes").code,
    };
  const daemon = matka.run("daemon", "stop", "--yes").code;
  return {
    identified: words(identified),
    byHand: others.map(words),
    ...{ stopped, afterStop: words(afterStop) },
    sessionsOfNested: nested.map(words).sort(),
    ...{ ...withInterface, daemon },
  };
}

/** Two real agents at once, of which only one has its output kept. */
export async function keptOutput(
  options: Omit<Options, "byHand">,
): Promise<Json> {
  const { matka, agent, headless } = options;
  const start = (name: string, ...flags: string[]) => {
    const { code, text } = matka.run(
      ...["run", agent, "--detach", ...flags],
      ...headless(`LAB:say_${name}`),
    );
    const short = /run ([\da-f]{8})\./u.exec(text)?.[1];
    if (code !== 0 || !short) throw new Error("Not started: " + text);
    return short;
  };
  const kept = start("alpha", "--keep-output");
  const other = start("beta");
  const read = (run: string) => matka.run("logs", run);
  const text = await until(
    "output",
    () => {
      const { text } = read(kept);
      return text.includes("The run has ended") && text;
    },
    60_000,
  );
  const sessions = await until("sessions", () => {
    const lines = matka.run("sessions").text.split("\n");
    const ended = lines.filter((line) => line.includes("was tracked"));
    return ended.length === 2 && ended;
  });
  const without = read(other);
  const upload = matka.run("logs", kept, "upload", "--yes");
  const deleted = matka.run("logs", kept, "delete", "--yes").code;
  const result = {
    hasOwnMark: text.includes("MARK-alpha"),
    hasOtherMark: text.includes("beta"),
    hidesToken: text.includes("[hidden]") && !text.includes("abcdef1234567890"),
    lastLine: text
      .split("\n")
      .at(-1)
      ?.replace(/, \d+ bytes/u, ", N bytes"),
    withoutFlag: [without.code, without.text],
    // The hooks of both went to their own sessions as before.
    sessions: sessions.map((line) => line.split("  ").slice(1, 3).join(", ")),
    upload: [upload.code, upload.text],
    ...{ deleted, afterDelete: read(kept).code },
    daemon: matka.run("daemon", "stop", "--yes").code,
  };
  return result;
}
