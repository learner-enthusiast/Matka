import { randomUUID } from "node:crypto";
import {
  chmodSync,
  readdirSync,
  readFileSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import {
  MAX_BATCH_BYTES,
  MAX_BATCH_EVENTS,
  runEventSchema,
  type RunEvent,
} from "@matka/protocol";
import { beforeEach, expect, onTestFinished, test } from "vitest";
import { Outbox, outboxLimits, type Job } from "../src/sync/outbox.ts";
import { temporaryHome } from "./helpers.ts";

let home: string;
let path: string;
let clock: number;
const open = () => {
  const outbox = new Outbox(path, () => clock);
  onTestFinished(() => {
    try {
      outbox.close();
    } catch {
      // Closed by the test.
    }
  });
  return outbox;
};
beforeEach(() => {
  home = temporaryHome();
  path = join(home, "outbox.db");
  clock = Date.UTC(2026, 0, 1);
});
const event = (
  body: RunEvent["event"] = { type: "prompt.submitted" },
): Omit<RunEvent, "seq"> => ({
  id: randomUUID(),
  occurredAt: new Date(clock).toISOString(),
  ...(body.type === "tracking.started" ? {} : { hook: "UserPromptSubmit" }),
  status: "working",
  event: body,
});
function start(outbox: Outbox, tracked = "t1", account = "a1") {
  const id = randomUUID();
  outbox.start({
    run: {
      ...{ id, agent: "codex", agentSessionId: "session-" + tracked },
      startedAt: new Date(clock).toISOString(),
    },
    ...{ tracked, account, first: event({ type: "tracking.started" }) },
  });
  return id;
}
const eventsOf = (job: Job | undefined) => {
  if (job?.kind !== "events") throw new Error("expected events");
  return job.events;
};

test("stores shared runs only, in sequence, across a restart", () => {
  const outbox = open();
  expect(outbox.append("t1", event())).toBe("ignored");
  const id = start(outbox);
  const repeated = event();
  expect(outbox.append("t1", repeated)).toBe("stored");
  expect(outbox.append("t1", repeated)).toBe("ignored");
  expect(outbox.append("t1", event())).toBe("stored");
  expect(outbox.append("t2", event())).toBe("ignored");
  outbox.close();

  const again = open();
  const job = again.next();
  expect(job?.run).toMatchObject({ id, agentSessionId: "session-t1" });
  expect(eventsOf(job).map(({ seq }) => seq)).toEqual(["1", "2", "3"]);
  again.finishAll("daemon_stopped");
  // The restarted daemon cannot vouch for what it missed.
  expect(again.append("t1", event())).toBe("ignored");
});

test("refuses what could never be delivered", () => {
  const outbox = open();
  const startedAt = new Date(clock).toISOString();
  const id = randomUUID();
  const run = {
    id,
    agent: "codex",
    agentSessionId: "short",
    startedAt,
  } as const;
  const first = event({ type: "tracking.started" });
  const start = () => {
    outbox.start({ run, tracked: "t1", account: "a1", first });
  };
  expect(start).toThrow();
  expect(outbox.isEmpty()).toBe(true);
});

test("events leave only once confirmed, then the end follows", () => {
  const outbox = open();
  const id = start(outbox);
  for (let count = 0; count < 150; count++) outbox.append("t1", event());
  const first = eventsOf(outbox.next());
  expect(first).toHaveLength(MAX_BATCH_EVENTS);
  // Without an answer the same events come again.
  outbox.attempt(id);
  expect(eventsOf(outbox.next())).toEqual(first);
  outbox.acknowledge(first);
  const second = eventsOf(outbox.next());
  expect(second.map(({ seq }) => seq)).toEqual(
    Array.from({ length: 51 }, (_, index) => String(index + 101)),
  );
  expect(outbox.finish("t1", "session_ended")).toBe(true);
  outbox.acknowledge(second);
  expect(outbox.next()).toMatchObject({ kind: "end", reason: "session_ended" });
  outbox.ended(id, true);
  expect(outbox.isEmpty()).toBe(true);
  expect(outbox.totals().acknowledged).toBe(new Date(clock).toISOString());
});

test("the largest possible batch fits into a request", () => {
  const largest = runEventSchema.parse({
    ...event({
      type: "tool.finished",
      category: "search",
      subagent: true,
      failed: true,
    }),
    ...{ seq: "9223372036854775807", hook: "UserPromptExpansion" },
    status: "waiting_for_input",
  });
  const events = Array.from({ length: MAX_BATCH_EVENTS }, () => largest);
  expect(JSON.stringify(events).length + 1_000).toBeLessThan(MAX_BATCH_BYTES);
});

test("withdrawing deletes unsent events and keeps other runs", () => {
  const outbox = open();
  const [first] = [start(outbox, "t1"), start(outbox, "t2")];
  outbox.append("t1", event());
  // Never sent, so the server has nothing to end.
  expect(outbox.discard("t1", "unshared")).toEqual([first]);
  expect(outbox.summary("t1")).toBeUndefined();
  expect(outbox.totals()).toMatchObject({ shared: 1, queued: 1 });

  const sent = start(outbox, "t3");
  outbox.append("t3", event());
  outbox.attempt(sent);
  outbox.discard("t3", "untracked");
  expect(outbox.summary("t3")).toEqual({
    ...{ runId: sent, state: "closing", queued: 0 },
  });
  // Again changes nothing and keeps the first reason.
  expect(outbox.discard("t3", "unshared")).toEqual([]);
  outbox.discard("t2", "unshared");
  expect(outbox.next()).toMatchObject({ kind: "end", reason: "untracked" });
});

test("an unknown run is asked about twice, in case a request was late", () => {
  const outbox = open();
  const id = start(outbox);
  outbox.attempt(id);
  outbox.discard("t1", "unshared");
  outbox.ended(id, false);
  expect(outbox.next()).toBeUndefined();
  expect(outbox.nextDue()).toBe(clock + outboxLimits.recheckMs);
  clock += outboxLimits.recheckMs;
  expect(outbox.next()?.kind).toBe("end");
  outbox.ended(id, false);
  expect(outbox.isEmpty()).toBe(true);
});

test("only the current account's data survives, and nothing after logout", () => {
  const outbox = open();
  const other = start(outbox, "t1", "old-account");
  const kept = start(outbox, "t2", "a1");
  expect(outbox.keepOnly("a1")).toBe(1);
  expect(outbox.next()?.run.id).toBe(kept);
  const files = () =>
    readdirSync(home)
      .map((name) => readFileSync(join(home, name), "latin1"))
      .join("");
  expect(files()).not.toContain(other);
  expect(files()).toContain(kept);
  expect(outbox.clear()).toBe(1);
  // Not even in free pages or the write-ahead log.
  expect(files()).not.toContain(kept);
});

test("a full queue ends the run instead of leaving a hole", () => {
  const outbox = open();
  const id = start(outbox);
  // Fills the table directly, because each append is a durable write.
  outbox.close();
  const script = `
    process.emitWarning = () => {};
    const { DatabaseSync } = process.getBuiltinModule("node:sqlite");
    const db = new DatabaseSync(process.argv[1]);
    db.exec("BEGIN");
    const add = db.prepare("INSERT INTO events (run, id, body, queued_at) SELECT run, ?, body, queued_at FROM events LIMIT 1");
    for (let n = 1; n < ${String(outboxLimits.events)}; n++) add.run("x" + n);
    db.exec("COMMIT");`;
  expect(spawnSync(process.execPath, ["-e", script, path]).status).toBe(0);
  const full = open();
  expect(full.append("t1", event())).toBe("full");
  expect(full.append("t1", event())).toBe("ignored");
  expect(full.summary("t1")).toEqual({
    ...{ runId: id, state: "closing", queued: outboxLimits.events },
  });
});

test("events wait for the server for as long as it takes", () => {
  let outbox = open();
  const id = start(outbox);
  outbox.append("t1", event());
  outbox.finish("t1", "session_ended");
  clock += 400 * 24 * 3_600_000;
  outbox.expire();
  outbox.close();
  outbox = open();
  outbox.expire();
  const job = outbox.next();
  expect(job).toMatchObject({ kind: "events", run: { id } });
  expect(job?.kind === "events" && job.events).toHaveLength(2);
});

test("refused events are kept for a week, take no space, and are not sent", () => {
  const outbox = open();
  const id = start(outbox);
  outbox.append("t1", event());
  outbox.block(id, "gap");
  expect(outbox.next()).toBeUndefined();
  expect(outbox.totals()).toMatchObject({ queued: 0, oldest: null });
  clock += outboxLimits.refusedMs;
  outbox.expire();
  expect(outbox.summary("t1")).toMatchObject({ state: "blocked", queued: 2 });
  clock += 1;
  outbox.expire();
  expect(outbox.isEmpty()).toBe(true);
});

test("a refused run stops alone and can be shared anew", () => {
  const outbox = open();
  const id = start(outbox, "t1");
  const other = start(outbox, "t2");
  outbox.block(id, "event_mismatch");
  expect(outbox.append("t1", event())).toBe("ignored");
  expect(outbox.next()?.run.id).toBe(other);
  expect(outbox.totals()).toMatchObject({ blocked: 1, shared: 1, queued: 1 });
  const fresh = start(outbox, "t1");
  expect(outbox.summary("t1")).toMatchObject({ runId: fresh, state: "active" });
  expect(outbox.totals().blocked).toBe(0);
  // Withdrawing consent also deletes what the server refused before.
  outbox.discard("t1", "unshared");
  outbox.ended(fresh, true);
  expect(outbox.summary("t1")).toBeUndefined();
});

test("runs take turns", () => {
  const outbox = open();
  const ids = ["t1", "t2", "t3"].map((tracked) => start(outbox, tracked));
  const order = Array.from({ length: 6 }, () => {
    const job = outbox.next();
    outbox.attempt(job?.run.id ?? "");
    return job?.run.id;
  });
  expect(order).toEqual([...ids, ...ids]);
});

test("files are private, and unusable ones are refused", () => {
  const outbox = open();
  start(outbox);
  for (const name of readdirSync(home))
    expect([name, statSync(join(home, name)).mode & 0o777]).toEqual([
      name,
      0o600,
    ]);
  outbox.close();
  chmodSync(path, 0o644);
  expect(open).toThrow("other users");
  path = join(home, "link.db");
  symlinkSync(join(home, "outbox.db"), path);
  expect(open).toThrow("not a valid");
  path = join(home, "broken.db");
  writeFileSync(path, "SECRET".repeat(500), { mode: 0o600 });
  expect(open).toThrow(/^(?!.*SECRET).*could not be opened/u);
});

test("a killed writer loses nothing that it reported as stored", async () => {
  const outbox = open();
  start(outbox);
  outbox.close();
  // Appends without pause until it is killed, and prints each stored ID.
  const script = `
    import { Outbox } from ${JSON.stringify(join(import.meta.dirname, "../dist/sync/outbox.js"))};
    import { writeSync } from "node:fs";
    const outbox = new Outbox(process.argv[1]);
    for (;;) {
      const id = crypto.randomUUID();
      const event = { type: "prompt.submitted" };
      outbox.append("t1", { id, occurredAt: new Date().toISOString(), hook: "UserPromptSubmit", status: "working", event });
      writeSync(1, id + "\\n");
    }`;
  const writer = spawn(
    process.execPath,
    ["--input-type=module", "-e", script, path],
    { stdio: ["ignore", "pipe", "inherit"] },
  );
  let stdout = "";
  writer.stdout.setEncoding("utf8").on("data", (text: string) => {
    stdout += text;
    // In the middle of its work, however long it took to begin.
    if (stdout.length > 1_000) writer.kill("SIGKILL");
  });
  expect(await once(writer, "close")).toEqual([null, "SIGKILL"]);
  const reported = stdout.trim().split("\n");
  expect(reported.length).toBeGreaterThan(5);
  const again = open();
  const stored: RunEvent[] = [];
  for (let job = again.next(); job?.kind === "events"; job = again.next()) {
    stored.push(...job.events);
    again.acknowledge(job.events);
  }
  const ids = stored.map(({ id }) => id);
  expect(ids.slice(1, reported.length + 1)).toEqual(reported);
  // The kill may have hit between the commit and the report.
  expect(ids.length - 1 - reported.length).toBeLessThanOrEqual(1);
  expect(stored.map(({ seq }) => seq)).toEqual(
    stored.map((_, index) => String(index + 1)),
  );
});
