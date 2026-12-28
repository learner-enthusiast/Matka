import {
  InterventionBook,
  SessionRegistry,
  TrackingError,
  type RunEnd,
} from "@matka/core/tracking";
import type {
  AgentKind,
  InterventionRequest,
  LifecycleEvent,
  SessionEvent,
} from "@matka/protocol";
import fc from "fast-check";
import { check, same, type Family, type Scenario } from "../family.ts";

/** Two agents share a session ID on purpose. */
const people: { agent: AgentKind; id: string }[] = [
  { agent: "claude_code", id: "session-aaaaaaaa" },
  { agent: "codex", id: "session-aaaaaaaa" },
  { agent: "codex", id: "session-bbbbbbbb" },
];
const events: Record<string, LifecycleEvent> = {
  startup: { type: "session.started", source: "startup" },
  resume: { type: "session.started", source: "resume" },
  compact: { type: "session.started", source: "compact" },
  prompt: { type: "prompt.submitted" },
  tool: { type: "tool.started", tool: "Bash" },
  tooled: { type: "tool.finished", tool: "Bash" },
  permission: { type: "permission.requested", tool: "Bash" },
  answered: { type: "permission.answered" },
  done: { type: "turn.completed" },
  interrupted: { type: "turn.interrupted" },
  end: { type: "session.ended" },
};
const who = fc.nat({ max: people.length - 1 });
const step = fc.oneof(
  {
    weight: 5,
    arbitrary: fc.record({
      do: fc.constant("event"),
      who,
      event: fc.constantFrom(...Object.keys(events)),
      key: fc.nat({ max: 2 }),
    }),
  },
  { weight: 1, arbitrary: fc.record({ do: fc.constant("repeat"), who }) },
  {
    weight: 2,
    arbitrary: fc.record({
      do: fc.constantFrom("track", "untrack", "start", "stop"),
      who,
    }),
  },
  {
    weight: 1,
    arbitrary: fc.record({
      do: fc.constant("wait"),
      minutes: fc.constantFrom(1, 29, 31, 700, 1_500),
    }),
  },
  {
    weight: 3,
    arbitrary: fc.record({
      do: fc.constant("ask"),
      who,
      of: fc.constantFrom("permission", "deny-only", "reply"),
      key: fc.nat({ max: 2 }),
    }),
  },
  {
    weight: 3,
    arbitrary: fc.record({
      do: fc.constant("answer"),
      question: fc.nat({ max: 5 }),
      // Mostly the session that asked, as a real answer would.
      as: fc.constantFrom("right", "right", "right", "right", 0, 1, 2),
      answer: fc.constantFrom("approve", "deny", "reply"),
    }),
  },
  {
    weight: 1,
    arbitrary: fc.record({
      do: fc.constantFrom("finish", "close"),
      question: fc.nat({ max: 5 }),
    }),
  },
);
type Step = Record<string, never> & { do: string };
const requests: Record<string, InterventionRequest> = {
  permission: {
    kind: "permission",
    category: "shell",
    allowed: ["approve", "deny"],
    detail: "x",
  },
  "deny-only": { kind: "permission", category: "mcp", allowed: ["deny"] },
  reply: { kind: "reply" },
};

type ModelSession = {
  open: boolean;
  run: string | undefined;
  /** What it was tracked as before it was resumed. */
  past: string | undefined;
  seen: number;
  last: number;
};
type ModelQuestion = {
  id: string;
  run: string;
  of: string;
  key: string;
  state: "open" | "delivering" | "final";
};

/** Applies the steps to the product and to a much simpler model of it. */
function run({ steps }: { steps: Step[] }) {
  let now = Date.parse("2026-01-01T00:00:00.000Z");
  let serial = 0;
  const newId = () =>
    `00000000-0000-4000-8000-${String(++serial).padStart(12, "0")}`;
  const heard: { event: SessionEvent; key: string | undefined }[] = [];
  const over: [string, RunEnd][] = [];
  const book = new InterventionBook();
  const questions: ModelQuestion[] = [];
  const delivered = new Set<string>();
  const registry = new SessionRegistry({
    newId,
    now: () => now,
    listener: {
      event: (event, _status, _hook, toolKey) => {
        heard.push({ event, key: toolKey });
        for (const { id } of book.settledBy(event.runId, event.event, toolKey))
          book.close(id);
      },
      ended: (id, reason) => {
        over.push([id, reason]);
        for (const { id: question } of book.of(id)) book.close(question);
      },
    },
  });
  const model = new Map<number, ModelSession>();
  const seqs = new Map<string, bigint>();
  let last:
    | { index: number; id: string; at: string; event: LifecycleEvent }
    | undefined;
  const forget = (
    id: string | undefined,
    matches: (question: ModelQuestion) => boolean = () => true,
  ) => {
    for (const question of questions)
      if (question.run === id && question.state === "open" && matches(question))
        question.state = "final";
  };
  const prune = () => {
    for (const [index, session] of model) {
      const limit = session.run ? 24 * 60 : session.open ? 12 * 60 : 10;
      if (now - session.seen > limit * 60_000) {
        forget(session.run);
        model.delete(index);
      }
    }
  };
  const apply = (
    index: number,
    event: LifecycleEvent | undefined,
    key: string,
  ) => {
    let session = model.get(index);
    const resumed =
      event?.type === "session.started" && event.source === "resume";
    if (!session || resumed || (!session.open && now > session.last)) {
      if (session) forget(session.run);
      const past = session?.run ?? session?.past;
      session = { open: true, run: undefined, past, seen: now, last: now };
      model.set(index, session);
    }
    if (!session.open) return undefined;
    session.seen = now;
    if (!event) return undefined;
    session.last = now;
    if (event.type === "session.ended") session.open = false;
    const { run: active } = session;
    if (!active) return undefined;
    const asked = (question: ModelQuestion) => question.of !== "reply";
    if (event.type === "prompt.submitted" || event.type === "session.ended")
      forget(active);
    else if (
      ["session.started", "turn.completed", "turn.interrupted"].includes(
        event.type,
      )
    )
      forget(active, asked);
    else if (event.type === "tool.finished") {
      const match = questions.find(
        (question) =>
          question.run === active &&
          question.state === "open" &&
          asked(question) &&
          question.key === key,
      );
      if (match) match.state = "final";
    }
    return active;
  };

  for (const action of steps) {
    now += 1_000;
    const index = Number(action["who"] ?? 0);
    const person = people[index];
    if (!person) throw new Error("Nobody");
    const { agent, id: sessionId } = person;
    const occurredAt = new Date(now).toISOString();
    const keyed = `${String(action["key"] ?? 0)}`.repeat(32);
    const before = heard.length;
    const expectFailure = (body: () => void, fails: boolean) => {
      try {
        body();
      } catch (error) {
        check(error instanceof TrackingError, String(error));
        check(fails, `${action.do} was refused: ${error.code}`);
        return;
      }
      check(!fails, `${action.do} was not refused`);
    };
    switch (action.do) {
      case "event": {
        const event = events[String(action["event"])];
        if (!event) break;
        prune();
        const id = newId();
        registry.observe(id, {
          agent,
          sessionId,
          occurredAt,
          event,
          toolKey: keyed,
        });
        last = { index, id, at: occurredAt, event };
        const active = apply(index, event, keyed);
        same(
          heard.length - before,
          active ? 1 : 0,
          "Events of the tracked run",
        );
        const added = heard.at(-1)?.event;
        if (active && added) {
          same([added.runId, added.id], [active, id], "The run of an event");
          const seq = (seqs.get(active) ?? 0n) + 1n;
          seqs.set(active, seq);
          same(added.seq, seq.toString(), "Sequence");
        }
        if (active && event.type === "session.ended") {
          same(over.at(-1), [active, "session_ended"], "The end of a run");
        }
        break;
      }
      case "repeat":
        // The same delivery again, unless its session was replaced since.
        if (!last || last.index !== index || now - Date.parse(last.at) > 1_500)
          break;
        registry.observe(last.id, {
          agent,
          sessionId,
          occurredAt: last.at,
          event: last.event,
        });
        same(heard.length, before, "A repeated delivery");
        break;
      case "track": {
        prune();
        const session = model.get(index);
        const stale = session !== undefined && now - session.seen > 30 * 60_000;
        expectFailure(
          () => registry.track({ agent, id: sessionId }),
          !session ||
            (!(session.run && session.open) && (!session.open || stale)),
        );
        if (session?.open && !session.run && !stale) {
          session.run = registry.get({ agent, id: sessionId }).tracking?.runId;
          if (session.past) same(session.run, session.past, "Going on");
        }
        break;
      }
      case "start": {
        prune();
        apply(index, undefined, "");
        const { session } = registry.control(newId(), "start", {
          agent,
          sessionId,
          occurredAt,
        });
        const mine = model.get(index);
        if (mine) {
          if (mine.run === undefined || !mine.open) {
            mine.run = session.tracking?.runId;
            if (mine.past) same(mine.run, mine.past, "Going on by command");
          } else same(session.tracking?.runId, mine.run, "Starting twice");
        }
        break;
      }
      case "stop":
      case "untrack": {
        prune();
        if (action.do === "stop") apply(index, undefined, "");
        const session = model.get(index);
        expectFailure(
          () =>
            action.do === "stop"
              ? registry.control(newId(), "stop", {
                  agent,
                  sessionId,
                  occurredAt,
                })
              : registry.untrack({ agent, id: sessionId }),
          !session,
        );
        if (session) {
          forget(session.run);
          session.run = undefined;
          session.past = undefined;
        }
        break;
      }
      case "wait":
        now += Number(action["minutes"]) * 60_000;
        prune();
        registry.list();
        break;
      case "ask": {
        const active = model.get(index)?.run;
        const request = requests[String(action["of"])];
        if (!active || !request || !model.get(index)?.open) break;
        const id = newId();
        check(
          book.add({ id, runId: active, request, toolKey: keyed }),
          "A new question was refused",
        );
        check(
          !book.add({ id, runId: active, request, toolKey: keyed }),
          "The same question twice",
        );
        questions.push({
          id,
          run: active,
          of: String(action["of"]),
          key: keyed,
          state: "open",
        });
        break;
      }
      case "answer": {
        const question =
          questions[Number(action["question"]) % (questions.length || 1)];
        const as =
          (action["as"] as unknown) === "right"
            ? (question?.run ?? "none")
            : (model.get(Number(action["as"]))?.run ?? "none");
        if (!question) break;
        const answer = String(action["answer"]);
        const verdict = book.decide(
          question.id,
          as,
          answer === "reply"
            ? { kind: "reply", text: "x" }
            : { kind: "permission", action: answer as "approve" | "deny" },
        );
        const fit =
          question.of === "reply"
            ? answer === "reply"
            : answer === "deny" ||
              (answer === "approve" && question.of === "permission");
        const expected =
          question.state === "final"
            ? "duplicate"
            : question.run !== as
              ? "unknown"
              : question.state === "delivering"
                ? "duplicate"
                : fit
                  ? "deliver"
                  : "unfit";
        same(verdict, expected, "Verdict");
        if (verdict === "deliver") {
          check(!delivered.has(question.id), "Two answers for one question");
          delivered.add(question.id);
          question.state = "delivering";
        }
        break;
      }
      default: {
        const question =
          questions[Number(action["question"]) % (questions.length || 1)];
        if (!question) break;
        const finish = action.do === "finish";
        const expected = question.state === (finish ? "delivering" : "open");
        same(
          finish ? book.finish(question.id) : book.close(question.id),
          expected,
          action.do,
        );
        if (expected) question.state = "final";
      }
    }
    same(
      book.open().sort(),
      questions
        .filter(({ state }) => state === "open")
        .map(({ id }) => id)
        .sort(),
      `Open questions after ${action.do}`,
    );
    const tracked = [...model.values()].filter(
      ({ run: active, open }) => active && open,
    ).length;
    same(registry.counts().tracked, tracked, `Tracked after ${action.do}`);
  }
}

export const state: Family = {
  id: "state",
  title: "Tracking, consent and routing state machines against a model",
  minimum: 2_000,
  environment: "Shipped registry and question book, with a simulated clock.",
  database: false,
  open: () => ({
    scenarios: fc.record({
      kind: fc.constant("steps"),
      steps: fc.array(step, { minLength: 6, maxLength: 40 }),
    }),
    run: (scenario: Scenario) => {
      run(scenario as never);
    },
    close: () => undefined,
  }),
};
