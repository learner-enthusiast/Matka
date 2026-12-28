import { once } from "node:events";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { RunEvent } from "@matka/protocol";
import fc from "fast-check";
import { createDaemonClient } from "../../../../apps/cli/src/local/client.ts";
import { startDaemon } from "../../../../apps/cli/src/local/daemon.ts";
import { endpoint } from "../../../../apps/cli/src/local/transport.ts";
import { Journal } from "../../../../apps/cli/src/remote/journal.ts";
import { Outbox } from "../../../../apps/cli/src/sync/outbox.ts";
import { check, same, type Family, type Json } from "../family.ts";

const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const start = Date.parse("2026-01-01T00:00:00.000Z");
const iso = (n: number) => new Date(start + n).toISOString();
const trackedRun = fc.nat({ max: 1 });

const outboxSteps = fc.array(
  fc.oneof(
    {
      weight: 5,
      arbitrary: fc.record({ do: fc.constant("append"), run: trackedRun }),
    },
    {
      weight: 4,
      arbitrary: fc.record({
        do: fc.constant("send"),
        answer: fc.constantFrom(
          "ok",
          "ok",
          "lost-answer",
          "lost-request",
          "refused",
        ),
      }),
    },
    { weight: 2, arbitrary: fc.record({ do: fc.constant("crash") }) },
    {
      weight: 1,
      arbitrary: fc.record({
        do: fc.constantFrom("finish", "discard", "resume", "resume"),
        run: trackedRun,
      }),
    },
    {
      weight: 1,
      arbitrary: fc.record({
        do: fc.constant("wait"),
        days: fc.constantFrom(0, 1, 8),
      }),
    },
  ),
  { minLength: 4, maxLength: 25 },
);
type Step = { do: string; run?: number; answer?: string; days?: number };

/** The server as the contract describes it, in a few lines. */
class Server {
  readonly runs = new Map<string, { ids: string[]; ended: boolean }>();
  ingest(runId: string, events: readonly RunEvent[]) {
    const run = this.runs.get(runId) ?? { ids: [], ended: false };
    for (const { id, seq, event } of events) {
      const { type } = event;
      const at = Number(seq) - 1;
      if (at < run.ids.length) same(run.ids[at], id, "A sequence was reused");
      else {
        // Only the marker opens a run again.
        if (type === "tracking.resumed") run.ended = false;
        check(!run.ended, "An event after the end");
        same(at, run.ids.length, "A hole in the sequence");
        run.ids.push(id);
      }
    }
    this.runs.set(runId, run);
  }
}

function outboxScenario(steps: readonly Step[], directory: string) {
  const path = join(directory, "outbox.db");
  let now = start;
  let serial = 0;
  let outbox = new Outbox(path, () => now);
  const server = new Server();
  const stored: string[][] = [[], []];
  const shared: { id: string; open: boolean }[] = [];
  const all = new Map<string, string[]>();
  const refused = new Set<string>();
  /** How much of it the server had when its owner stopped sharing. */
  const withdrawn = new Map<string, number>();
  const every: string[][] = [[], []];
  const share = (index: number) => {
    const id = uuid(++serial);
    const first = uuid(++serial);
    outbox.start({
      run: {
        id,
        agent: "codex",
        agentSessionId: `session-${String(index)}`,
        startedAt: iso(0),
      },
      ...{ tracked: `t${String(index)}`, account: "a" },
      first: {
        id: first,
        occurredAt: iso(serial),
        status: "idle",
        event: { type: "tracking.started" },
      },
    });
    shared[index] = { id, open: true };
    every[index]?.push(id);
    all.set(id, [first]);
    stored[index] = [first];
  };
  try {
    share(0);
    share(1);
    for (const step of steps) {
      now += 1_000;
      const index = step.run ?? 0;
      const run = shared[index];
      if (!run) throw new Error("No run");
      if (step.do === "append") {
        const id = uuid(++serial);
        const result = outbox.append(`t${String(index)}`, {
          id,
          occurredAt: iso(serial),
          status: "working",
          event: { type: "prompt.submitted" },
        });
        same(result, run.open ? "stored" : "ignored", "Storing an event");
        if (run.open) all.get(run.id)?.push(id);
      } else if (step.do === "crash") {
        // Nothing is flushed first. What was accepted must still be there.
        outbox.close();
        outbox = new Outbox(path, () => now);
      } else if (step.do === "finish") {
        same(
          outbox.finish(`t${String(index)}`, "session_ended"),
          run.open,
          "Finishing",
        );
        run.open = false;
      } else if (step.do === "discard") {
        outbox.discard(`t${String(index)}`, "unshared");
        // Also what an earlier sharing of this session had not sent yet.
        for (const id of every[index] ?? [])
          if (!withdrawn.has(id))
            withdrawn.set(id, server.runs.get(id)?.ids.length ?? 0);
        run.open = false;
      } else if (step.do === "resume") {
        const conversation = {
          ...{ agent: "codex", agentSessionId: `session-${String(index)}` },
        };
        let memory = outbox.known(conversation, "a");
        if (!memory) throw new Error("The conversation is forgotten");
        same(memory.run, run.id, "The run of a conversation");
        same(outbox.known(conversation, "b"), undefined, "Another account");
        const isShared = outbox.agreed(conversation) !== undefined;
        check(
          !isShared || !(withdrawn.has(run.id) || refused.has(run.id)),
          "Goes on by itself after it was withdrawn",
        );
        if (!memory.certain) {
          // Only the server knows, and it takes nothing older any more.
          const has = server.runs.get(run.id)?.ids ?? [];
          if (!has.length) {
            share(index);
            continue;
          }
          memory = { ...memory, lastSeq: String(has.length) };
          all.set(run.id, [...has]);
        }
        const id = uuid(++serial);
        const goesOn = outbox.resume({
          ...{ conversation, memory, tracked: `t${String(index)}` },
          event: { id, status: "idle" },
        });
        same(goesOn, !run.open, "Going on");
        if (!goesOn) continue;
        withdrawn.delete(run.id);
        refused.delete(run.id);
        all.get(run.id)?.push(id);
        run.open = true;
      } else if (step.do === "wait") {
        now += Number(step.days) * 24 * 3_600_000;
        outbox.expire();
      } else {
        const job = outbox.next();
        if (!job) continue;
        outbox.attempt(job.run.id);
        if (step.answer === "lost-request") continue;
        if (step.answer === "refused") {
          outbox.block(job.run.id, "rejected");
          refused.add(job.run.id);
          for (const one of shared) if (one.id === job.run.id) one.open = false;
          continue;
        }
        if (job.kind === "events") {
          server.ingest(job.run.id, job.events);
          if (step.answer !== "lost-answer") outbox.acknowledge(job.events);
        } else {
          const known = server.runs.get(job.run.id);
          if (known) known.ended = true;
          if (step.answer !== "lost-answer")
            outbox.ended(job.run.id, known !== undefined);
        }
      }
    }
    // A good connection from now on. Everything must arrive, once.
    for (let guard = 0; guard < 200; guard++) {
      const job = outbox.next();
      if (!job) break;
      outbox.attempt(job.run.id);
      if (job.kind === "events") {
        server.ingest(job.run.id, job.events);
        outbox.acknowledge(job.events);
      } else {
        const known = server.runs.get(job.run.id);
        if (known) known.ended = true;
        outbox.ended(job.run.id, known !== undefined);
      }
    }
    for (const [id, events] of all) {
      const arrived = server.runs.get(id)?.ids ?? [];
      same(arrived, events.slice(0, arrived.length), "Order");
      const before = withdrawn.get(id);
      if (before !== undefined)
        same(arrived.length, before, "Sent after sharing had stopped");
      else if (!refused.has(id))
        same(arrived.length, events.length, "Lost events");
    }
    same(outbox.totals().queued, 0, "Left behind");
  } finally {
    outbox.close();
  }
}

const journalSteps = fc.array(
  fc.oneof(
    { weight: 2, arbitrary: fc.record({ do: fc.constant("open") }) },
    {
      weight: 3,
      arbitrary: fc.record({
        do: fc.constantFrom("deliver", "finish", "uncertain", "close"),
        run: fc.nat({ max: 3 }),
      }),
    },
    {
      weight: 2,
      arbitrary: fc.record({ do: fc.constantFrom("crash", "report") }),
    },
  ),
  { minLength: 4, maxLength: 20 },
);
function journalScenario(steps: readonly Step[], directory: string) {
  const path = join(directory, "questions.db");
  let now = start;
  let journal = new Journal(path, () => now);
  const questions: { id: string; state: string; expected: string[] }[] = [];
  const reports: { id: string; outcome: string }[] = [];
  const send = () => {
    const next = journal.nextReport("a");
    if (!next) return false;
    reports.push(next.body);
    journal.reported(next.n);
    return true;
  };
  const conclude = (question: (typeof questions)[number], outcome: string) => {
    question.state = "done";
    question.expected.push(outcome);
  };
  try {
    for (const step of steps) {
      now += 1_000;
      const question = questions[step.run ?? 0];
      if (step.do === "open") {
        const id = uuid(questions.length + 1);
        journal.open(id, "a");
        questions.push({ id, state: "open", expected: [] });
      } else if (step.do === "crash") {
        journal.close();
        journal = new Journal(path, () => now);
        for (const one of questions)
          if (one.state !== "done")
            conclude(one, one.state === "open" ? "closed" : "uncertain");
      } else if (step.do === "report") send();
      else if (question && step.do === "deliver") {
        same(
          journal.startDelivery(question.id),
          question.state === "open",
          "Delivery",
        );
        if (question.state === "open") {
          question.state = "delivering";
          question.expected.push("received");
        }
      } else if (question) {
        const outcome =
          step.do === "finish"
            ? "handed_off"
            : step.do === "uncertain"
              ? "uncertain"
              : "closed";
        journal.finish(
          question.id,
          outcome === "closed" ? { outcome, reason: "timed_out" } : { outcome },
        );
        if (question.state !== "done") conclude(question, outcome);
      }
    }
    while (send());
    for (const { id, expected } of questions)
      same(
        reports
          .filter((report) => report.id === id)
          .map(({ outcome }) => outcome),
        expected,
        "Reports",
      );
  } finally {
    journal.close();
  }
}

const garbage = fc.record({
  kind: fc.constant("local-socket"),
  frames: fc.array(
    fc.oneof(
      fc.string({ unit: "binary", maxLength: 80 }),
      fc.json({ maxDepth: 2 }),
      fc
        .record({
          v: fc.constantFrom(0, 1, 2),
          type: fc.constantFrom(
            "status",
            "sessions",
            "track",
            "ask",
            "await",
            "handed",
            "remote",
            "nothing",
          ),
          selector: fc.option(fc.record({ id: fc.string({ maxLength: 12 }) }), {
            nil: undefined,
          }),
          interventionId: fc.option(fc.uuid(), { nil: undefined }),
        })
        .map((value) => JSON.stringify(value)),
    ),
    { minLength: 1, maxLength: 4 },
  ),
  ending: fc.constantFrom("newline", "none", "abort"),
});

export const storage: Family = {
  id: "storage",
  title:
    "Outbox, question journal and local socket through crashes and outages",
  minimum: 2_000,
  environment:
    "Shipped SQLite stores on disk and a real daemon on a real socket. A crash is reopening without any shutdown step. The server is a model.",
  database: false,
  async open() {
    const root = mkdtempSync(join(tmpdir(), "matka-gate-"));
    const home = join(root, "m");
    const daemon = await startDaemon({ home });
    const client = createDaemonClient(home);
    let n = 0;
    return {
      scenarios: fc.oneof(
        {
          weight: 4,
          arbitrary: fc.record({
            kind: fc.constant("outbox"),
            steps: outboxSteps,
          }),
        },
        {
          weight: 3,
          arbitrary: fc.record({
            kind: fc.constant("journal"),
            steps: journalSteps,
          }),
        },
        { weight: 3, arbitrary: garbage },
      ),
      async run(scenario) {
        if (scenario.kind === "local-socket") {
          const { frames, ending } = scenario as unknown as {
            frames: string[];
            ending: string;
          };
          const socket = connect(endpoint(home).socket);
          socket.on("error", () => undefined);
          await once(socket, "connect");
          let answer = "";
          socket.on("data", (chunk) => (answer += String(chunk)));
          const closed = once(socket, "close");
          socket.write(frames.join("\n") + (ending === "newline" ? "\n" : ""));
          if (ending === "abort") socket.destroy();
          else socket.end();
          await closed;
          for (const line of answer.split("\n").filter(Boolean))
            check(
              typeof (JSON.parse(line) as { ok: Json }).ok === "boolean",
              "A malformed answer",
            );
          const status = await client.request("status", {});
          same(
            [status.sessions, status.remote.waiting],
            [0, 0],
            "Garbage changed something",
          );
          return;
        }
        const directory = join(root, String(++n));

        mkdirSync(directory, { mode: 0o700 });
        try {
          const { steps } = scenario as unknown as { steps: Step[] };
          if (scenario.kind === "outbox") outboxScenario(steps, directory);
          else journalScenario(steps, directory);
        } finally {
          rmSync(directory, { recursive: true, force: true });
        }
      },
      async close() {
        await daemon.close();
        rmSync(root, { recursive: true, force: true });
      },
    };
  },
};
